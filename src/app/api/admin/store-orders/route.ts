// src/app/api/admin/store-orders/route.ts
// "Sabahkı Mağaza Sifarişi" — plan siyahısı.
// GET  ?date=YYYY-MM-DD        → həmin günün plan sətirləri (məhsul+variant+kateqoriya ilə)
// GET  ?view=catalog           → əlavə etmək üçün məhsul kataloqu (kateqoriya + şəkil + variantlar)
// POST { planDate, productId, variantId, quantity, unitCost?, note? } → plan sətri əlavə et
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import {
  categories,
  productImages,
  products,
  productVariants,
  storeOrderPlans,
} from '@/lib/db/schema';
import { visibleCategories, visibleProducts } from '@/lib/db/product-visibility';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { isBusinessDate } from '@/lib/commerce/reporting';
import { slugify } from '@/lib/utils/slug';
import {
  STORE_ORDER_ROLES,
  assertPlanDate,
  markProductPlanned,
} from '@/lib/services/storeOrderPlan';

const privateHeaders = { 'Cache-Control': 'private, no-store' } as const;

const money = z
  .string()
  .regex(/^\d{1,8}(?:\.\d{1,2})?$/)
  .optional();

const addSchema = z
  .object({
    planDate: z.string(),
    productId: z.string().uuid().optional(),
    variantId: z.string().uuid().optional(),
    quantity: z.number().int().min(1).max(100000),
    unitCost: money,
    note: z.string().trim().max(500).optional(),
    /* Kataloqda olmayan məhsul — məhsul + default variant bir
       transaction-da yaradılır, plan sətri onlara bağlanır */
    createProduct: z
      .object({
        name: z.string().trim().min(2).max(255),
        categoryId: z.string().uuid().nullish(),
        variantName: z.string().trim().max(120).optional(),
        unit: z.string().trim().max(50).optional(),
        price: money,
        costPrice: money,
      })
      .optional(),
    /* Mövcud məhsulun hələ bizdə olmayan variantı — sabah
       coming variant (məs. "5kq qutu" ayrıca ştamplı) */
    createVariant: z
      .object({
        name: z.string().trim().min(1).max(255),
        unit: z.string().trim().max(50).optional(),
        price: money,
        costPrice: money,
      })
      .optional(),
  })
  .superRefine((v, ctx) => {
    const hasCatalogTarget = Boolean(v.productId && v.variantId);
    const hasNewProduct = Boolean(v.createProduct);
    const hasNewVariant = Boolean(v.createVariant && v.productId);
    if (!hasCatalogTarget && !hasNewProduct && !hasNewVariant) {
      ctx.addIssue({
        code: 'custom',
        message: 'Məhsul seçin və ya yeni məhsul/variant yaradın',
      });
    }
    if (hasNewProduct && (v.productId || v.variantId || v.createVariant)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Yeni məhsul üçün mövcud variant seçilməməlidir',
      });
    }
    if (v.createVariant && !v.productId) {
      ctx.addIssue({ code: 'custom', message: 'Yeni variant üçün məhsul seçilməlidir' });
    }
  });

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, [...STORE_ORDER_ROLES]);
    const params = request.nextUrl.searchParams;

    // ── Kataloq görünüşü: plan compositoru üçün məhsullar ──
    if (params.get('view') === 'catalog') {
      const rows = await db.query.products.findMany({
        where: visibleProducts,
        columns: {
          id: true,
          name: true,
          slug: true,
          basePrice: true,
          isNewArrival: true,
          categoryId: true,
        },
        with: {
          category: { columns: { id: true, name: true } },
          images: {
            columns: { url: true },
            orderBy: (img, { asc: a }) => [a(img.displayOrder)],
            limit: 1,
          },
          variants: {
            columns: {
              id: true,
              name: true,
              stock: true,
              unit: true,
              basePrice: true,
              costPrice: true,
              sku: true,
              isDefault: true,
            },
            orderBy: (v, { desc: d, asc: a }) => [d(v.isDefault), a(v.createdAt)],
          },
        },
        orderBy: [asc(products.name)],
      });
      return NextResponse.json(
        rows
          .filter((r) => r.variants.length > 0)
          .map((r) => ({
            productId: r.id,
            productName: r.name,
            slug: r.slug,
            categoryId: r.categoryId,
            categoryName: (Array.isArray(r.category) ? r.category[0]?.name : r.category?.name) ?? 'Digər',
            imageUrl: r.images[0]?.url ?? null,
            basePrice: r.basePrice,
            isNewArrival: r.isNewArrival,
            variants: r.variants,
          })),
        { headers: privateHeaders },
      );
    }

    // ── Kateqoriya siyahısı: yeni məhsul formu üçün ──
    if (params.get('view') === 'categories') {
      const rows = await db
        .select({ id: categories.id, name: categories.name })
        .from(categories)
        .where(visibleCategories)
        .orderBy(asc(categories.name));
      return NextResponse.json(rows, { headers: privateHeaders });
    }

    // ── Plan siyahısı ──
    const date = params.get('date');
    if (!date || !isBusinessDate(date)) {
      return NextResponse.json(
        { error: 'Tarix düzgün deyil (YYYY-MM-DD)' },
        { status: 400 },
      );
    }

    const items = await db
      .select({
        id: storeOrderPlans.id,
        planDate: storeOrderPlans.planDate,
        productId: storeOrderPlans.productId,
        variantId: storeOrderPlans.variantId,
        quantity: storeOrderPlans.quantity,
        unitCost: storeOrderPlans.unitCost,
        note: storeOrderPlans.note,
        status: storeOrderPlans.status,
        receivedAt: storeOrderPlans.receivedAt,
        createdAt: storeOrderPlans.createdAt,
        productName: products.name,
        productSlug: products.slug,
        productImage: productImages.url,
        productIsFresh: products.isNewArrival,
        categoryId: categories.id,
        categoryName: categories.name,
        variantName: productVariants.name,
        variantStock: productVariants.stock,
        variantUnit: productVariants.unit,
        variantPrice: productVariants.basePrice,
        variantCost: productVariants.costPrice,
      })
      .from(storeOrderPlans)
      .innerJoin(products, eq(products.id, storeOrderPlans.productId))
      .leftJoin(categories, eq(categories.id, products.categoryId))
      .innerJoin(productVariants, eq(productVariants.id, storeOrderPlans.variantId))
      .leftJoin(
        productImages,
        and(
          eq(productImages.productId, products.id),
          eq(productImages.displayOrder, 0),
        ),
      )
      .where(eq(storeOrderPlans.planDate, date))
      .orderBy(asc(categories.name), asc(products.name), asc(productVariants.name));

    // displayOrder=0 olmayan məhsullar üçün fallback: ilk şəkli ayrıca al
    const missingImageIds = items
      .filter((i) => !i.productImage)
      .map((i) => i.productId);
    const fallbackImages = missingImageIds.length
      ? await db
          .select({ productId: productImages.productId, url: productImages.url })
          .from(productImages)
          .where(inArray(productImages.productId, missingImageIds))
          .orderBy(asc(productImages.displayOrder))
      : [];
    const imageByProduct = new Map<string, string>();
    for (const img of fallbackImages) {
      if (!imageByProduct.has(img.productId)) imageByProduct.set(img.productId, img.url);
    }

    return NextResponse.json(
      items.map((i) => ({
        ...i,
        productImage: i.productImage ?? imageByProduct.get(i.productId) ?? null,
      })),
      { headers: privateHeaders },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[store-orders] GET error:', error);
    return NextResponse.json({ error: 'Sifariş planı yüklənmədi.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, [...STORE_ORDER_ROLES]);
    await requireCsrf(request);

    const input = addSchema.parse(await request.json());
    const planDate = assertPlanDate(input.planDate);

    const result = await db.transaction(async (tx) => {
      let productId: string;
      let variantId: string;

      if (input.createProduct) {
        /* ── Kataloqda olmayan məhsul: product + default variant
           bir transaction-da yaradılır ── */
        const cp = input.createProduct;
        const baseSlug = slugify(cp.name) || 'mehsul';
        let slug = baseSlug;
        for (let n = 2; ; n++) {
          const [clash] = await tx
            .select({ id: products.id })
            .from(products)
            .where(eq(products.slug, slug))
            .limit(1);
          if (!clash) break;
          slug = `${baseSlug}-${n}`;
        }
        const [product] = await tx
          .insert(products)
          .values({
            name: cp.name,
            slug,
            categoryId: cp.categoryId ?? null,
            basePrice: cp.price ?? '0',
            costPrice: cp.costPrice ?? input.unitCost ?? '0',
            unit: cp.unit?.trim() || 'ədəd',
            isNewArrival: false,
          })
          .returning({ id: products.id });
        const [variant] = await tx
          .insert(productVariants)
          .values({
            productId: product.id,
            name: cp.variantName?.trim() || 'Standart',
            basePrice: cp.price ?? '0',
            costPrice: cp.costPrice ?? input.unitCost ?? '0',
            stock: 0,
            unit: cp.unit?.trim() || 'ədəd',
            isDefault: true,
          })
          .returning({ id: productVariants.id });
        productId = product.id;
        variantId = variant.id;
      } else if (input.createVariant) {
        /* ── Mövcud məhsulun yeni variantı ── */
        const cv = input.createVariant;
        const [product] = await tx
          .select({
            id: products.id,
            archived: products.archived,
            basePrice: products.basePrice,
          })
          .from(products)
          .where(eq(products.id, input.productId!))
          .limit(1);
        if (!product || product.archived) {
          throw new Error('Məhsul tapılmadı və ya arxivdədir.');
        }
        const [variant] = await tx
          .insert(productVariants)
          .values({
            productId: product.id,
            name: cv.name,
            basePrice: cv.price ?? product.basePrice,
            costPrice: cv.costPrice ?? input.unitCost ?? '0',
            stock: 0,
            unit: cv.unit?.trim() || 'ədəd',
            isDefault: false,
          })
          .returning({ id: productVariants.id });
        productId = product.id;
        variantId = variant.id;
      } else {
        /* ── Mövcud məhsul + variant ── */
        const [variant] = await tx
          .select({ id: productVariants.id, productId: productVariants.productId })
          .from(productVariants)
          .where(
            and(
              eq(productVariants.id, input.variantId!),
              eq(productVariants.productId, input.productId!),
            ),
          )
          .limit(1);
        if (!variant) throw new Error('Variant tapılmadı.');
        const [product] = await tx
          .select({ id: products.id, archived: products.archived })
          .from(products)
          .where(eq(products.id, input.productId!))
          .limit(1);
        if (!product || product.archived) {
          throw new Error('Məhsul tapılmadı və ya arxivdədir.');
        }
        productId = product.id;
        variantId = variant.id;
      }

      // Eyni məhsul+variant+gün üçün açıq plan varsa miqdarı birləşdir
      const [existing] = await tx
        .select({ id: storeOrderPlans.id, quantity: storeOrderPlans.quantity })
        .from(storeOrderPlans)
        .where(
          and(
            eq(storeOrderPlans.planDate, planDate),
            eq(storeOrderPlans.productId, productId),
            eq(storeOrderPlans.variantId, variantId),
            eq(storeOrderPlans.status, 'PLANNED'),
          ),
        )
        .limit(1);

      let row;
      if (existing) {
        const merged = existing.quantity + input.quantity;
        if (merged > 100000) throw new Error('PLAN_LIMIT');
        [row] = await tx
          .update(storeOrderPlans)
          .set({
            quantity: merged,
            unitCost: input.unitCost ?? undefined,
            note: input.note ?? undefined,
            updatedAt: new Date(),
          })
          .where(eq(storeOrderPlans.id, existing.id))
          .returning();
      } else {
        [row] = await tx
          .insert(storeOrderPlans)
          .values({
            planDate,
            productId,
            variantId,
            quantity: input.quantity,
            unitCost: input.unitCost ?? null,
            note: input.note?.trim() || null,
            status: 'PLANNED',
            createdBy: user.id,
          })
          .returning();
      }
      // Məhsul "gələcək məhsullar"da görünsün (fresh-today upcoming tab)
      await markProductPlanned(tx, productId);
      return row;
    });

    // 'upcoming'/'newarrival' teqləri storefront-da göstərilir — cache təmizlə
    revalidateTag('home-catalog', { expire: 0 });
    revalidateTag('catalog', { expire: 0 });
    return NextResponse.json({ item: result }, { status: 201, headers: privateHeaders });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || 'Validasiya xətası' },
        { status: 400 },
      );
    }
    if (error instanceof Error && error.message === 'Tarix düzgün deyil (YYYY-MM-DD)') {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof Error && error.message === 'PLAN_LIMIT') {
      return NextResponse.json({ error: 'Plan miqdarı limiti aşıldı.' }, { status: 400 });
    }
    if (
      error instanceof Error &&
      ['Məhsul tapılmadı və ya arxivdədir.', 'Variant tapılmadı.'].includes(error.message)
    ) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    logger.error('[store-orders] POST error:', error);
    return NextResponse.json({ error: 'Sifariş əlavə olunmadı.' }, { status: 500 });
  }
}
