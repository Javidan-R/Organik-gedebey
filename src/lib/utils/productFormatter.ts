// src/lib/utils/productFormatter.ts
import type { Product, Variant, ProductImage, ProductGrade, ProductStatus, UnitType } from '@/types/products';

export function toNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const num = typeof val === 'string' ? Number(val.trim().replace(',', '.')) : typeof val === 'number' ? val : NaN;
  return Number.isFinite(num) ? num : fallback;
}

export function toStringSafe(val: unknown, fallback = ''): string {
  if (val === null || val === undefined) return fallback;
  return String(val).trim();
}

export function toBooleanSafe(val: unknown): boolean {
  return val === true || val === 'true' || val === 1 || val === '1';
}

export function toIsoDateSafe(val: unknown): string | null {
  if (typeof val !== 'string' && typeof val !== 'number' && !(val instanceof Date)) return null;
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

const knownUnits = new Set<UnitType>(['ədəd', 'kq', 'qram', 'litr', 'ml', 'qutu', 'paket', 'balon', 'meşov']);
const statuses: ProductStatus[] = [
  'featured', 'newArrival', 'seasonal', 'organic', 'bestValue', 'limitedEdition',
  'mustTry', 'ecoFriendly', 'locallySourced', 'upcoming', 'bestSeller', 'flashDeal', 'fresh',
];
const statusByTag = new Map(statuses.map(status => [status.toLowerCase(), status]));
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const records = (value: unknown) => Array.isArray(value) ? value.filter(isRecord) : [];

function productUnit(value: unknown, fallback: UnitType = 'ədəd'): UnitType {
  return typeof value === 'string' && knownUnits.has(value as UnitType) ? value as UnitType : fallback;
}

function productGrade(value: unknown): ProductGrade {
  const grade = toStringSafe(value).toUpperCase();
  if (grade === 'B' || grade === 'C') return grade;
  return grade === 'UNSORTED' ? 'Unsorted' : 'A';
}

export function formatProductWithRelations(product: unknown): Product | null {
  if (!isRecord(product)) return null;

  // 1. Variantlar (Drizzle: productVariants cədvəlindən basePrice oxunur)
  const rawVariants = records(product.variants);
  const unit = productUnit(product.unit);
  const grade = productGrade(product.grade);
  const category = isRecord(product.category) ? product.category : null;
  const dateFallback = toIsoDateSafe(product.createdAt) ?? new Date(0).toISOString();
  const variants: Variant[] = rawVariants.map((v, idx) => {
    const price = toNumber(v.basePrice ?? v.price, 0);
    const costPrice = toNumber(v.costPrice, 0);
    const arrivalCost = toNumber(v.arrivalCost, 0);
    const varStock = Math.max(0, parseInt(String(v.stock ?? 0), 10) || 0);
    const varMinStock = Math.max(0, toNumber(v.minStock ?? product.minStock, 10));

    return {
      id: toStringSafe(v.id, `var-${product.id}-${idx}`),
      productId: toStringSafe(v.productId || product.id),
      name: toStringSafe(v.name, `Çeşid ${idx + 1}`),
      label: toStringSafe(v.label, toStringSafe(v.name, 'Standart')),
      sku: v.sku ? String(v.sku).trim() : undefined,
      price,
      costPrice,
      arrivalCost,
      stock: varStock,
      minStock: varMinStock,
      weight: toNumber(v.weight),
      length: toNumber(v.length),
      dimensions: v.dimensions ? String(v.dimensions).trim() : undefined,
      batchNumber: v.batchNumber ? String(v.batchNumber).trim() : undefined,
      batchDate: toIsoDateSafe(v.batchDate) || dateFallback,
      expiryDate: toIsoDateSafe(v.expiryDate) || undefined,
      shelfLifeDays: toNumber(v.shelfLifeDays ?? product.shelfLifeDays),
      unit: productUnit(v.unit, unit),
      grade: v.grade ? productGrade(v.grade) : grade,
      isDefault: Boolean(v.isDefault ?? idx === 0),
      createdAt: toIsoDateSafe(v.createdAt) || dateFallback,
      updatedAt: toIsoDateSafe(v.updatedAt) || dateFallback,
    };
  });

  // 2. Ümumi stok hesabı (products cədvəlində stock sütunu OLMADIĞI ÜÇÜN variantlardan cəmlənir)
  const calculatedTotalStock = variants.length > 0
    ? variants.reduce((sum, v) => sum + (v.stock || 0), 0)
    : Math.max(0, parseInt(String(product.stock ?? product.totalStock ?? 0), 10) || 0);

  // 3. Əsas variant və qiymətlər
  const defaultVariant = variants.find((v) => v.isDefault) || variants[0];
  const resolvedBasePrice = defaultVariant
    ? defaultVariant.price
    : toNumber(product.basePrice ?? product.price, 0);
  const resolvedCostPrice = defaultVariant?.costPrice ?? toNumber(product.costPrice, 0);

  // 4. Şəkillər
  const rawImages = Array.isArray(product.images) ? product.images : [];
  const images: ProductImage[] = rawImages
    .map((value: unknown, idx: number): ProductImage | null => {
      const img = isRecord(value) ? value : undefined;
      const url = typeof value === 'string' ? value.trim() : toStringSafe(img?.url || img?.src);
      if (!url || url === 'null' || url === 'undefined') return null;
      return {
        id: toStringSafe(img?.id, `img-${product.id}-${idx}`),
        url,
        src: url,
        alt: toStringSafe(img?.altText || img?.alt, toStringSafe(product.name, 'Məhsul şəkli')),
        displayOrder: toNumber(img?.displayOrder, idx),
        source: img?.source === 'url' ? 'url' : 'upload',
      };
    })
    .filter((img: ProductImage | null): img is ProductImage => img !== null)
    .sort((a: ProductImage, b: ProductImage) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

  const primaryImageUrl = images[0]?.url || (typeof product.image === 'string' ? product.image : undefined);

  // 5. Teqlər
  const rawTags = Array.isArray(product.tags) ? product.tags : [];
  const tags: string[] = Array.from(
    new Set(
      rawTags
        .map((t: unknown) => {
          if (typeof t === 'string') return t.trim().toLowerCase();
          if (isRecord(t) && t.tag) return String(t.tag).trim().toLowerCase();
          if (isRecord(t) && t.name) return String(t.name).trim().toLowerCase();
          return '';
        })
        .filter((t: string) => t.length > 0)
    )
  );

  // 6. Rəylər
  const rawReviews = records(product.reviews);
  const reviews = rawReviews
    .map((r) => ({
      id: toStringSafe(r.id),
      productId: toStringSafe(r.productId || product.id),
      name: toStringSafe(
        isRecord(r.user) ? [r.user.firstName, r.user.lastName].filter(Boolean).join(' ') : r.name,
        'Müştəri'
      ),
      rating: Math.max(1, Math.min(5, toNumber(r.rating, 5))),
      text: toStringSafe(r.comment || r.text || ''),
      approved: toBooleanSafe(r.isApproved ?? r.approved ?? true),
      createdAt: toIsoDateSafe(r.createdAt) || dateFallback,
    }))
    .filter((r: { approved: boolean }) => r.approved);

  const safeArray = (arr: unknown): string[] => (Array.isArray(arr) ? arr.map(String).filter(Boolean) : []);

  return {
    id: toStringSafe(product.id),
    name: toStringSafe(product.name),
    slug: toStringSafe(product.slug),
    description: toStringSafe(product.description),
    shortDescription: product.shortDescription ? String(product.shortDescription).trim() : null,
    categoryId: toStringSafe(product.categoryId),
    category: category
      ? {
          id: toStringSafe(category.id),
          name: toStringSafe(category.name),
          slug: toStringSafe(category.slug),
          description: category.description ? String(category.description) : undefined,
          image: category.image ? String(category.image) : undefined,
          archived: toBooleanSafe(category.archived),
        }
      : null,

    basePrice: resolvedBasePrice,
    price: resolvedBasePrice,
    costPrice: resolvedCostPrice,
    unit,
    grade,

    stock: calculatedTotalStock,
    minStock: toNumber(product.minStock, 10),
    quantityStep: Math.max(1, toNumber(product.quantityStep, 1)),
    shelfLifeDays: toNumber(product.shelfLifeDays),

    discountType: product.discountType === 'percentage' || product.discountType === 'fixed' ||
      product.discountType === 'PERCENTAGE' || product.discountType === 'FIXED' ? product.discountType : null,
    discountValue: toNumber(product.discountValue),
    discountStart: toIsoDateSafe(product.discountStart),
    discountEnd: toIsoDateSafe(product.discountEnd),

    images,
    image: primaryImageUrl,
    video: product.video ? String(product.video).trim() : undefined,

    tags,
    statusTags: tags.flatMap(tag => {
      const status = statusByTag.get(tag);
      return status ? [status] : [];
    }),
    archived: toBooleanSafe(product.archived),
    isOrganic: toBooleanSafe(product.isOrganic),
    isGlutenFree: toBooleanSafe(product.isGlutenFree),
    isVegan: toBooleanSafe(product.isVegan),
    isFeatured: toBooleanSafe(product.isFeatured ?? product.featured),
    isNewArrival: toBooleanSafe(product.isNewArrival),
    isSeasonal: toBooleanSafe(product.isSeasonal ?? product.seasonal),
    arrivedAt: toIsoDateSafe(product.arrivedAt),
    freshLabel: product.freshLabel ? String(product.freshLabel).trim() : null,
    isHot: toBooleanSafe(product.isHot),
    upcomingTime: product.upcomingTime ? String(product.upcomingTime).trim() : null,
    flashDealStart: toIsoDateSafe(product.flashDealStart) ?? undefined,
    flashDealEnd: toIsoDateSafe(product.flashDealEnd) ?? undefined,

    origin: product.origin ? String(product.origin).trim() : 'Azərbaycanda istehsal olunub',
    originRegion: product.originRegion ? String(product.originRegion).trim() : undefined,
    supplier: product.supplier ? String(product.supplier).trim() : undefined,
    storageConditions: typeof product.storageConditions === 'string' && product.storageConditions.trim()
      ? [product.storageConditions.trim()] : safeArray(product.storageConditions),
    allergens: safeArray(product.allergens),
    storageNotes: safeArray(product.storageNotes),
    benefits: safeArray(product.benefits),
    usageTips: safeArray(product.usageTips),
    certificates: safeArray(product.certificates),

    variants,
    reviews,
    soldCount: toNumber(product.soldCount, 0),

    metaTitle: product.metaTitle ? String(product.metaTitle) : null,
    metaDescription: product.metaDescription ? String(product.metaDescription) : null,
    metaKeywords: safeArray(product.metaKeywords),

    nutritionalFacts: [
      { key: 'calories', value: String(toNumber(product.caloriesPer100g, 0)), unit: 'kkal' },
      { key: 'protein', value: String(toNumber(product.proteinPer100g, 0)), unit: 'q' },
      { key: 'carbs', value: String(toNumber(product.carbsPer100g, 0)), unit: 'q' },
      { key: 'fat', value: String(toNumber(product.fatPer100g, 0)), unit: 'q' },
    ],

    createdAt: dateFallback,
    updatedAt: toIsoDateSafe(product.updatedAt) || dateFallback,
  };
}

export function formatProducts(products: readonly unknown[]): Product[] {
  if (!Array.isArray(products)) return [];
  return products.map(formatProductWithRelations).filter((p): p is Product => p !== null);
}

export function getProductStockStatus(product: unknown): 'in_stock' | 'low_stock' | 'out_of_stock' {
  if (!isRecord(product)) return 'out_of_stock';
  const totalStock = typeof product.totalStock === 'number'
    ? product.totalStock
    : typeof product.stock === 'number'
    ? product.stock
    : records(product.variants).reduce((sum, variant) => sum + toNumber(variant.stock), 0);

  const minStock = typeof product.minStock === 'number' ? product.minStock : 5;

  if (totalStock <= 0) return 'out_of_stock';
  if (totalStock <= minStock) return 'low_stock';
  return 'in_stock';
}
/** Public DTO boundary shared by SSR and API; no accounting fields cross it. */
export function formatPublicProduct(product: unknown): Product | null {
  const formatted = formatProductWithRelations(product);
  if (!formatted) return null;
  delete formatted.costPrice;
  delete formatted.supplier;
  for (const variant of formatted.variants ?? []) {
    delete variant.costPrice;
    delete variant.arrivalCost;
    delete variant.sku;
  }
  return formatted;
}
export function formatPublicProducts(products: unknown[]): Product[] {
  return products.map(formatPublicProduct).filter((product): product is Product => product !== null);
}
