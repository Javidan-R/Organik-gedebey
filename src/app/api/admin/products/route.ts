import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { productDetailsSchema } from '@/lib/validations/productDetails';
import { catalogStockChange, writeCatalogStockChanges } from '@/lib/services/catalogStockJournal';
// src/app/api/admin/products/route.ts
import { cleanProductOrigin } from '@/lib/commerce/regions';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { withDbRetry, isTransientDbError } from '@/lib/db/retry';
import { logger } from '@/lib/logger';
import {
  products,
  productVariants,
  productImages,
  productTags,
  orderItems,
  orders,
} from '@/lib/db/schema';
import { eq, desc, asc, and, or, ilike, inArray, sql, type SQL } from 'drizzle-orm';
import { visibleProducts } from '@/lib/db/product-visibility';
import { z } from 'zod';
import { formatProducts, formatProductWithRelations } from '@/lib/utils/productFormatter';
import { requireCsrf } from '@/lib/csrf';
import { checkRateLimitByTier, getRateLimitTier, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { logAudit } from '@/lib/audit';
import { sanitizeString, sanitizeUrl, containsSqlInjection, containsXss } from '@/lib/validation/inputSanitizer';

import { productUpdateError } from '@/lib/commerce/product-validation';

// ─── Coercion helpers ─────────────────────────────────────────
const coerceBoolean = z.preprocess(
  (val: unknown) => (val === null || val === undefined ? undefined : val === 'true' || val === true),
  z.boolean().optional()
);

const coerceString = z.preprocess(
  (val: unknown) => (val === null || val === undefined ? undefined : String(val)),
  z.string().optional()
);

const optionalUuid = z.preprocess(
  (val: unknown) => (val === '' || val === null || val === undefined ? undefined : val),
  z.string().uuid().optional()
);

// Deprecated coercion helpers - keeping for backward compatibility if needed
const coerceStringDeprecated = coerceString;

// ✅ discountType üçün null və kiçik hərfləri idarə et
const discountTypeSchema = z.preprocess(
  (val: unknown) => {
    if (val === null || val === undefined || val === '') return undefined;
    const upper = String(val).toUpperCase();
    if (upper === 'PERCENTAGE' || upper === 'FIXED') return upper;
    return undefined;
  },
  z.enum(['PERCENTAGE', 'FIXED']).optional()
);

// ─── Variant Schema ──────────────────────────────────────────
const variantSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string()
    .min(1, 'Variant adı tələb olunur')
    .max(100, 'Variant adı 100 simvoldan çox ola bilməz'),
  price: z.preprocess(
    (v: unknown) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0).max(100000, 'Qiymət çox yüksəkdir')
  ),
  stock: z.preprocess(
    (v: unknown) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().int().min(0).max(10000, 'Stok çox yüksəkdir')
  ),
  costPrice: z.preprocess(
    (v: unknown) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0).max(100000, 'Xərc qiyməti çox yüksəkdir')
  ).optional(),
  arrivalCost: z.preprocess(
    (v: unknown) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0).max(100000, 'Gəliş qiyməti çox yüksəkdir')
  ).optional(),
  minStock: z.preprocess(
    (v: unknown) => (v === '' || v === null || v === undefined ? 10 : Number(v)),
    z.number().int().min(0).max(10000, 'Minimum stok çox yüksəkdir')
  ).optional(),
  unit: z.string()
    .max(20, 'Vahid 20 simvoldan çox ola bilməz')
    .optional(),
  grade: z.string()
    .max(10, 'Sinif 10 simvoldan çox ola bilməz')
    .optional(),
  sku: z.preprocess(
    (val: unknown) => (val === null || val === undefined || val === '' ? undefined : String(val).trim()),
    z.string().max(100).optional()
  ),
  batchNumber: z.preprocess(
    (val: unknown) => (val === null || val === undefined || val === '' ? undefined : String(val)),
    z.string().max(100).optional()
  ),
  expiryDate: z.preprocess(
    (val: unknown) => (val === null || val === undefined || val === '' ? undefined : String(val)),
    z.string().optional()
  ),
  weight: z.preprocess(
    (val: unknown) => (val === null || val === undefined || val === '' ? undefined : Number(val)),
    z.number().min(0).optional()
  ),
  dimensions: z.preprocess(
    (val: unknown) => (val === null || val === undefined || val === '' ? undefined : String(val)),
    z.string().max(100).optional()
  ),
  batchDate: z.string().optional(),
  isDefault: z.boolean().optional(),
}).refine((data) => {
  // Ensure default variant price matches or is lower than base price logic
  if (data.isDefault && data.price > 0) {
    return true; // Allow price validation at product level
  }
  return true;
}, {
  message: 'Variant validasiyası uğursuz oldu',
});

const imageSchema = z.object({
  id: z.string().optional(),
  url: z.string()
    .min(1, 'Şəkil URL-i tələb olunur')
    .max(500, 'URL 500 simvoldan çox ola bilməz')
    // Mütləq absolute URL şərt deyil — relative path (/uploads/...) və data-URI də qəbul olunur
    .refine(
      (v) => v.startsWith('/') || /^https?:\/\//i.test(v) || v.startsWith('data:image'),
      'Düzgün URL formatı (mütləq /, http(s):// və ya data:image)'
    ),
  alt: z.string()
    .max(200, 'Alt mətni 200 simvoldan çox ola bilməz')
    .optional(),
  displayOrder: z.number()
    .min(0, 'Display order müsbət olmalıdır')
    .max(100, 'Display order çox yüksəkdir')
    .optional(),
});

// ─── Create Schema ────────────────────────────────────────────
const createProductSchema = z.object({
  name: z.string()
    .min(2, 'Ad ən az 2 simvol olmalıdır')
    .max(200, 'Ad 200 simvoldan çox ola bilməz'),
  slug: z.string()
    .min(2, 'Slug ən az 2 simvol olmalıdır')
    .max(100, 'Slug 100 simvoldan çox ola bilməz')
    .regex(/^[a-z0-9-şəğüçıö]+$/, 'Slug yalnız kiçik hərflər, rəqəmlər və tire ehtiva edə bilər'),
  description: coerceStringDeprecated,
  shortDescription: coerceStringDeprecated,
  video: z.string().url().max(2048).refine(value => /^https:\/\//i.test(value)).nullable().optional(),
  categoryId: optionalUuid,
  basePrice: z.preprocess(
    (val: unknown) => (val === null || val === undefined ? undefined : Number(val)),
    z.number().min(0, 'Müsbət rəqəm olmalıdır').max(100000, 'Qiymət çox yüksəkdir')
  ),
  costPrice: z.preprocess(
    (val: unknown) => (val === null || val === undefined ? undefined : Number(val)),
    z.number().min(0).max(100000).optional()
  ),
  discountType: discountTypeSchema,
  discountValue: z.preprocess(
    (val: unknown) => (val === null || val === undefined ? undefined : Number(val)),
    z.number().min(0).max(100).optional()
  ),
  discountStart: z.preprocess(
    (val: unknown) => (val === null || val === undefined || val === '' ? undefined : String(val)),
    z.string().optional()
  ),
  discountEnd: z.preprocess(
    (val: unknown) => (val === null || val === undefined || val === '' ? undefined : String(val)),
    z.string().optional()
  ),
  unit: z.string()
    .max(20, 'Vahid 20 simvoldan çox ola bilməz')
    .default('ədəd'),
  grade: z.preprocess(
    (val: unknown) => (val === null || val === undefined || val === '' ? undefined : String(val).toUpperCase()),
    z.enum(['A', 'B', 'C', 'UNSORTED']).default('A')
  ),
  minStock: z.preprocess(
    (val: unknown) => (val === null || val === undefined ? 10 : Number(val)),
    z.number().min(0).max(10000).default(10)
  ),
  originRegion: z.string()
    .max(100, 'Region 100 simvoldan çox ola bilməz')
    .optional(),
  supplier: z.string()
    .max(100, 'Təchizatçı 100 simvoldan çox ola bilməz')
    .optional(),
  shelfLifeDays: z.preprocess(
    (val: unknown) => (val === null || val === undefined ? undefined : Number(val)),
    z.number().min(0).max(3650).optional() // Max 10 years
  ),
  storageConditions: z.string()
    .max(200, 'Saxlama şəraiti 200 simvoldan çox ola bilməz')
    .optional(),
  isOrganic: coerceBoolean,
  isGlutenFree: coerceBoolean,
  isVegan: coerceBoolean,
  caloriesPer100g: z.preprocess(
    (val: unknown) => (val === null || val === undefined ? undefined : Number(val)),
    z.number().min(0).max(10000).optional()
  ),
  proteinPer100g: z.string()
    .max(10, 'Protein dəyəri format düzgün deyil')
    .optional(),
  carbsPer100g: z.string()
    .max(10, 'Karbohidrat dəyəri format düzgün deyil')
    .optional(),
  fatPer100g: z.string()
    .max(10, 'Yağ dəyəri format düzgün deyil')
    .optional(),
  isFeatured: coerceBoolean,
  isNewArrival: coerceBoolean,
  metaTitle: z.string()
    .max(60, 'Meta başlıq 60 simvoldan çox ola bilməz')
    .optional(),
  metaDescription: z.string()
    .max(160, 'Meta təsvir 160 simvoldan çox ola bilməz')
    .optional(),
  metaKeywords: z.array(z.string().max(50, 'Etiket 50 simvoldan çox ola bilməz'))
    .max(20, '20-dən çox etiket ola bilməz')
    .optional(),
  variants: z.array(variantSchema)
    .min(1, 'Ən azı 1 variant olmalıdır')
    .max(20, '20-dən çox variant ola bilməz'),
  images: z.array(imageSchema)
    .max(10, '10-dən çox şəkil ola bilməz')
    .optional(),
  tags: z.array(z.string().max(50, 'Etiket 50 simvoldan çox ola bilməz'))
    .max(20, '20-dən çox etiket ola bilməz')
    .optional(),
  // Allow additional fields but ignore them
  ...productDetailsSchema.shape,
  reviews: z.array(z.any()).optional(),
  origin: z.string().optional(),
  price: z.number().optional(),
  stock: z.number().optional(),
}).passthrough().transform((data) => {
  // Filter out known fields and keep only valid ones
  const { reviews, origin, price, stock, ...validData } = data;
  return validData;
}).refine((data) => {
  // Business validation: Ensure at least one default variant
  const defaultCount = data.variants.filter((v) => v.isDefault).length;
  if (defaultCount !== 1) {
    return false;
  }

  // Business validation: Discount value must match discount type
  if (data.discountType && data.discountValue) {
    if (data.discountType === 'PERCENTAGE' && data.discountValue > 100) {
      return false;
    }
    if (data.discountType === 'FIXED' && data.discountValue > Number(data.variants.find(variant => variant.isDefault)?.price ?? data.basePrice)) {
      return false;
    }
  }

  // Business validation: Discount dates
  if (data.discountStart && data.discountEnd) {
    const startDate = new Date(data.discountStart);
    const endDate = new Date(data.discountEnd);
    if (endDate <= startDate) {
      return false;
    }
  }

  // Business validation: Cost price should not exceed base price
  if (data.costPrice && data.basePrice && data.costPrice > data.basePrice) {
    return false;
  }

  return true;
}, {
  message: 'Məhsul validasiyası uğursuz oldu. Zəhmət olmasa biznes qaydalarını yoxlayın.',
});

// ─── GET ──────────────────────────────────────────────────────
export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const ipAddress = getClientIp(request);
    const tier = getRateLimitTier(session.user.role);
    const rateLimitResult = checkRateLimitByTier('admin:products:get', `${session.user.id}:${ipAddress}`, tier);

    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec);
      return NextResponse.json(body, { status, headers });
    }

    const { searchParams } = new URL(request.url);

    const paging = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(100).default(100), category: z.union([z.literal('all'), z.string().uuid()]).optional() }).safeParse(Object.fromEntries(searchParams));
    if (!paging.success) return NextResponse.json({ error: 'Sorğu parametrləri düzgün deyil' }, { status: 400 });
    const { limit, page } = paging.data;
    const stock = searchParams.get('stock');
    const category = searchParams.get('category');
    const status = searchParams.get('status');
    const search = sanitizeString(searchParams.get('search') || '').trim().slice(0, 160);

    // Validate search for injection attacks
    if (search && (containsSqlInjection(search) || containsXss(search))) {
      return NextResponse.json({ error: 'Invalid search input' }, { status: 400 });
    }

    const conditions: (SQL | undefined)[] = [];
    if (category && category !== 'all') conditions.push(eq(products.categoryId, category));
    if (status === 'active') conditions.push(visibleProducts);
    else if (status === 'archived') conditions.push(eq(products.archived, true));
    if (search) {
      const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(or(
        ilike(products.name, pattern),
        ilike(products.slug, pattern),
        ilike(products.originRegion, pattern),
        sql`exists (select 1 from product_variants v where v.product_id = ${products.id} and (v.name ilike ${pattern} or v.sku ilike ${pattern}))`,
        sql`exists (select 1 from product_tags t where t.product_id = ${products.id} and t.tag ilike ${pattern})`,
      ));
    }
    const totalStockSql = sql`coalesce((select sum(pv.stock) from product_variants pv where pv.product_id = ${products.id}), 0)`;
    if (stock === 'in_stock') conditions.push(sql`${totalStockSql} > 0`);
    if (stock === 'low_stock') conditions.push(sql`${totalStockSql} > 0 AND ${totalStockSql} <= coalesce(${products.minStock}, 10)`);
    if (stock === 'out_of_stock') conditions.push(sql`${totalStockSql} = 0`);


    const offset = (page - 1) * limit;

    const [productsData, countResult] = await withDbRetry(() => Promise.all([db.query.products.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      orderBy: [desc(products.createdAt), asc(products.id)],
      limit,
      offset,
      with: {
        variants: { orderBy: (variant, { desc, asc }) => [desc(variant.isDefault), asc(variant.createdAt)] },
        images: {
          columns: { id: true, url: true, altText: true, displayOrder: true },
          orderBy: (image, { asc }) => [asc(image.displayOrder), asc(image.id)],
        },
        tags: {
          columns: { id: true, tag: true },
        },
        category: {
          columns: { id: true, name: true, slug: true },
        },
      },
    }), db
      .select({ count: sql<number>`count(*)` })
      .from(products)
      .where(conditions.length > 0 ? and(...conditions) : undefined)]), { retries: 1, baseDelayMs: 200 });

    const total = Number(countResult[0]?.count ?? 0);

    const formatted = formatProducts(productsData);

    // Səhifədəki məhsullar üçün satılan adetləri bir sorğuda hesabla —
    // "populyar" sıralaması və admin kartları real data ilə işləyir.
    const pageIds = formatted.map(product => product.id);
    const soldRows = pageIds.length ? await db
      .select({ productId: orderItems.productId, sold: sql<number>`coalesce(sum(${orderItems.qty}), 0)::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(inArray(orderItems.productId, pageIds), sql`${orders.status} not in ('CANCELLED', 'REFUNDED')`))
      .groupBy(orderItems.productId) : [];
    const soldMap = new Map(soldRows.map(row => [row.productId, Number(row.sold)]));
    for (const product of formatted) product.soldCount = soldMap.get(product.id) ?? 0;

    let statistics;
    if (searchParams.get('statistics') !== 'false') {
      // Aggregate in PostgreSQL instead of loading the entire catalogue into Node.
      const result = await db.execute(sql`
        WITH stock AS (
          SELECT p.id, p.archived, p.min_stock,
            coalesce(sum(v.stock), 0) AS quantity,
            coalesce(sum(v.base_price * v.stock), 0) AS value
          FROM products p LEFT JOIN product_variants v ON v.product_id = p.id
          GROUP BY p.id
        )
        SELECT count(*)::int AS total,
          count(*) FILTER (WHERE archived IS NOT TRUE)::int AS active,
          count(*) FILTER (WHERE archived)::int AS archived,
          count(*) FILTER (WHERE quantity > 0 AND quantity <= coalesce(min_stock, 10))::int AS "lowStock",
          count(*) FILTER (WHERE quantity = 0)::int AS "outOfStock",
          coalesce(sum(value), 0)::text AS "totalValue"
        FROM stock`);
      statistics = result[0];
    }

    return NextResponse.json({
      products: formatted,
      statistics,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const cause = error instanceof Error ? error.cause : undefined;
    logger.error('Products GET error:', { code: cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined, error: cause instanceof Error ? cause.message : error instanceof Error ? error.name : String(error) });
    if (isTransientDbError(error)) return NextResponse.json({ error: 'Verilənlər bazası müvəqqəti əlçatmazdır' }, { status: 503, headers: { 'Retry-After': '2' } });
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}
export async function POST(request: NextRequest) {
  try {
    await requireCsrf(request);

    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await assertManagedPermission(session.user.role, 'products:write');
    const ipAddress = getClientIp(request);
    const tier = getRateLimitTier(session.user.role);
    const rateLimitResult = checkRateLimitByTier('admin:products:create', `${session.user.id}:${ipAddress}`, tier);

    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec);
      return NextResponse.json(body, { status, headers });
    }

    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Validasiya xətası',
          details: parsed.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const variantError = productUpdateError(data);
    if (variantError) return NextResponse.json({ error: variantError }, { status: 400 });

    // Sanitize string inputs
    const sanitizedData = {
      ...data,
      name: sanitizeString(data.name),
      slug: sanitizeString(data.slug),
      description: data.description ? sanitizeString(data.description) : null,
      shortDescription: data.shortDescription ? sanitizeString(data.shortDescription) : null,
      originRegion: cleanProductOrigin(data.originRegion ? sanitizeString(data.originRegion) : null),
      supplier: data.supplier ? sanitizeString(data.supplier) : null,
      storageConditions: data.storageConditions ? sanitizeString(data.storageConditions) : null,
      metaTitle: data.metaTitle ? sanitizeString(data.metaTitle) : null,
      metaDescription: data.metaDescription ? sanitizeString(data.metaDescription) : null,
      images: data.images?.map((img: { url: string; alt?: string }) => ({
        ...img,
        url: sanitizeUrl(img.url),
        alt: img.alt ? sanitizeString(img.alt) : null,
      })),
      tags: data.tags?.map((tag: string) => sanitizeString(tag)),
      variants: data.variants.map((v) => ({
        ...v,
        name: sanitizeString(v.name),
      })),
    };

    const primary = sanitizedData.variants.find(variant => variant.isDefault);
    if (!primary) return NextResponse.json({ error: 'Əsas variant tələb olunur' }, { status: 400 });
    const primaryCost = primary.costPrice ?? sanitizedData.costPrice;
    const newProduct = await db.transaction(async (tx) => {
      const [insertedProduct] = await tx
        .insert(products)
        .values({
          name: sanitizedData.name as string,
          slug: sanitizedData.slug as string,
          description: sanitizedData.description ?? null,
          shortDescription: sanitizedData.shortDescription ?? null,
          video: data.video ?? null,
          benefits: data.benefits ?? [],
          usageTips: data.usageTips ?? [],
          certificates: data.certificates ?? [],
          allergens: data.allergens ?? [],
          storageNotes: data.storageNotes ?? [],
          categoryId: sanitizedData.categoryId ?? null,
          basePrice: String(primary.price),
          costPrice: primaryCost != null ? String(primaryCost) : null,
          discountType: sanitizedData.discountType ?? null,
          discountValue: sanitizedData.discountValue != null ? String(sanitizedData.discountValue) : null,
          discountStart: sanitizedData.discountStart ? new Date(sanitizedData.discountStart) : null,
          discountEnd: sanitizedData.discountEnd ? new Date(sanitizedData.discountEnd) : null,
          unit: sanitizedData.unit || 'ədəd',
          grade: sanitizedData.grade as 'A' | 'B' | 'C' | 'UNSORTED',
          minStock: sanitizedData.minStock ?? 10,
          originRegion: sanitizedData.originRegion ?? null,
          supplier: sanitizedData.supplier ?? null,
          shelfLifeDays: sanitizedData.shelfLifeDays ?? null,
          storageConditions: sanitizedData.storageConditions ?? null,
          isOrganic: sanitizedData.isOrganic ?? false,
          isGlutenFree: sanitizedData.isGlutenFree ?? false,
          isVegan: sanitizedData.isVegan ?? false,
          caloriesPer100g: sanitizedData.caloriesPer100g ?? null,
          proteinPer100g: sanitizedData.proteinPer100g ?? null,
          carbsPer100g: sanitizedData.carbsPer100g ?? null,
          fatPer100g: sanitizedData.fatPer100g ?? null,
          isFeatured: sanitizedData.isFeatured ?? false,
          isNewArrival: sanitizedData.isNewArrival ?? false,
          metaTitle: sanitizedData.metaTitle ?? null,
          metaDescription: sanitizedData.metaDescription ?? null,
          metaKeywords: sanitizedData.metaKeywords ?? null,
          archived: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      if (!insertedProduct) throw new Error('Məhsul yaradılmadı');

      const insertedVariants = await tx.insert(productVariants).values(
        sanitizedData.variants.map(v => ({
          productId: insertedProduct.id,
          name: v.name,
          sku: v.sku || null, batchNumber: v.batchNumber || null,
          expiryDate: v.expiryDate ? new Date(v.expiryDate) : null,
          weight: v.weight != null ? String(v.weight) : null, dimensions: v.dimensions || null,
          basePrice: String(v.price),
          costPrice: v.costPrice != null ? String(v.costPrice) : v.isDefault && primaryCost != null ? String(primaryCost) : null,
          arrivalCost: v.arrivalCost != null ? String(v.arrivalCost) : null,
          stock: v.stock ?? 0,
          minStock: v.minStock ?? 10,
          unit: v.unit ?? 'ədəd',
          grade: String(v.grade ?? 'A').toUpperCase() as 'A' | 'B' | 'C' | 'UNSORTED',
          batchDate: v.batchDate ? new Date(v.batchDate) : null,
          isDefault: Boolean(v.isDefault),
        }))
      ).returning({ id: productVariants.id, stock: productVariants.stock, unit: productVariants.unit });
      await writeCatalogStockChanges(tx, insertedVariants.map(variant =>
        catalogStockChange(insertedProduct.id, 0, variant, session.user.id),
      ));

      // 3. Images
      if (sanitizedData.images && sanitizedData.images.length > 0) {
        await tx.insert(productImages).values(
          sanitizedData.images.map((img, idx) => ({
            productId: insertedProduct.id,
            url: img.url,
            altText: img.alt ?? null,
            displayOrder: idx,
          }))
        );
      }

      // 4. Tags
      if (sanitizedData.tags && sanitizedData.tags.length > 0) {
        const uniqueTags = [...new Set(sanitizedData.tags.map((t: string) => t.toLowerCase().trim()))] as string[];
        await tx.insert(productTags).values(
          uniqueTags.map((tag: string) => ({
            productId: insertedProduct.id,
            tag,
          }))
        );
      }

      return insertedProduct;
    });

    const fullProduct = await db.query.products.findFirst({
      where: eq(products.id, newProduct.id),
      with: {
        variants: true,
        images: true,
        tags: true,
      },
    });

    if (!fullProduct) {
      return NextResponse.json({ error: 'Məhsul tapılmadı' }, { status: 404 });
    }

    // Log audit event
    await logAudit({
      user: session.user,
      action: 'PRODUCT_CREATE',
      resource: 'PRODUCT',
      resourceId: newProduct.id,
      details: {
        productName: sanitizedData.name,
        slug: sanitizedData.slug,
        categoryId: sanitizedData.categoryId
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    });

    revalidateTag('home-catalog', { expire: 0 });
    revalidateTag('catalog', { expire: 0 });
    return NextResponse.json(
      { product: formatProductWithRelations(fullProduct) },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const cause = error instanceof Error && error.cause ? error.cause : error;
    const code = cause && typeof cause === 'object' && 'code' in cause ? String(cause.code) : '';
    if (code === '23505') return NextResponse.json({ error: 'Bu məhsulun URL adı və ya variant SKU kodu artıq mövcuddur. Unikal dəyər seçin.' }, { status: 409 });
    if (code === '23503') return NextResponse.json({ error: 'Seçilmiş kateqoriya və ya əlaqəli məlumat mövcud deyil.' }, { status: 400 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'Məhsul məlumatlarının formatı düzgün deyil.' }, { status: 400 });
    logger.error('Products POST error:', { code, error: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: 'Məhsul saxlanmadı. Yenidən cəhd etməzdən əvvəl kataloqda yoxlayın.' }, { status: 500 });
  }
}
