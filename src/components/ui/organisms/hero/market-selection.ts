import type { HomeSceneId } from '@/data/home-scenes';
import { matchesRegion, type ProductRegion } from '@/lib/commerce/regions';
import { productOffer } from '@/lib/commerce/product-offer';
import { approvedRating } from '@/lib/commerce/catalog-filters';
import type { Product } from '@/types/products';

export type MarketSortMode = 'recommended' | 'discount' | 'price_asc';

export type MarketStats = {
  count: number;
  maxDiscountPct: number;
  discountedCount: number;
  minPrice: number | null;
  lowStockCount: number;
  avgRating: number | null;
};

const themedQueries: Partial<Record<HomeSceneId, RegExp>> = {
  breakfast: /pendir|qaymaq|qatıq|yumurta|şor|kərə/i,
  honey: /(?:^|[\s-])bal(?:ı|i)?(?:$|[\s-])|honey|arıçılıq/i,
  gift: /sovqat|səbət|mürəbbə|çərəz|çay|bəhməz/i,
};

function getNumericPrice(product: Product): number {
  if (product.variants?.length) return productOffer(product).price;
  const p = product as Product & {
    price?: number;
    salePrice?: number;
    discountPrice?: number;
  };
  const candidate = p.discountPrice ?? p.salePrice ?? p.price ?? 0;
  return Number.isFinite(Number(candidate)) ? Number(candidate) : 0;
}

function getOriginalPrice(product: Product): number {
  const p = product as Product & {
    originalPrice?: number;
    compareAtPrice?: number;
    oldPrice?: number;
    price?: number;
  };
  const candidate = p.originalPrice ?? p.compareAtPrice ?? p.oldPrice ?? p.price ?? 0;
  return Number.isFinite(Number(candidate)) ? Number(candidate) : 0;
}

export function getDiscountPct(product: Product): number {
  if (product.variants?.length) return productOffer(product).discountPercent;
  const current = getNumericPrice(product);
  const original = getOriginalPrice(product);
  if (original <= 0 || current <= 0 || current >= original) return 0;
  return Math.round(((original - current) / original) * 100);
}

function getStockCount(product: Product): number | null {
  if (product.variants?.length) return productOffer(product).stock;
  const p = product as Product & { stock?: number; stockQuantity?: number; quantity?: number };
  const raw = p.stock ?? p.stockQuantity ?? p.quantity;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

function getRating(product: Product): number | null {
  if (product.reviews?.length) return approvedRating(product) || null;
  const p = product as Product & { rating?: number; avgRating?: number };
  const raw = p.rating ?? p.avgRating;
  return typeof raw === 'number' && raw > 0 ? raw : null;
}

export function scoreProductForScene(
  product: Product,
  {
    sceneId,
    regionId,
    regions,
    featuredIds,
    pin,
  }: {
    sceneId: HomeSceneId;
    regionId?: string;
    regions: readonly ProductRegion[];
    featuredIds: ReadonlySet<string>;
    pin?: string;
  },
): number {
  let score = 0;

  // 1. Admin tərəfindən sabitləmiş məhsul həmişə zirvədədir
  if (pin && product.id === pin) score += 1000;

  // 2. Bölgə və ya mövzu uyğunluğu
  if (regionId && matchesRegion(product.originRegion, regionId, regions)) {
    score += 180;
  } else if (!regionId) {
    const query = themedQueries[sceneId];
    if (query && query.test(`${product.name} ${product.category?.name ?? ''}`)) {
      score += 120;
    }
  }

  // 3. Vitrin seçimi
  if (featuredIds.has(product.id)) score += 60;

  // 4. Endirim gücü (maks. +45 bal)
  const discount = getDiscountPct(product);
  if (discount > 0) score += Math.min(45, Math.round(discount * 1.4));

  // 5. Reytinq təsiri (maks. +25 bal)
  const rating = getRating(product);
  if (rating) score += Math.round((rating / 5) * 25);

  // 6. Stok sağlamlığı: bitmiş məhsulu aşağı sal, az qalan məhsulu hafif önə çıxar
  const stock = getStockCount(product);
  if (stock !== null) {
    if (stock <= 0) score -= 500;
    else if (stock <= 5) score += 18;
    else score += 10;
  }

  return score;
}

export function marketSpotlight({
  eligible,
  featured,
  sceneId,
  regionId,
  regions,
  pin,
  limit = 3,
}: {
  eligible: readonly Product[];
  featured: readonly Product[];
  sceneId: HomeSceneId;
  regionId?: string;
  regions: readonly ProductRegion[];
  pin?: string;
  limit?: number;
}): Product[] {
  const local = regionId
    ? eligible.filter(product => matchesRegion(product.originRegion, regionId, regions))
    : eligible;

  const featuredIds = new Set(featured.map(item => item.id));
  const pool = regionId ? local : eligible;
  const featuredRank = new Map(featured.map((item, index) => [item.id, index]));

  const ranked = [...pool]
    .map(product => ({
      product,
      score: scoreProductForScene(product, { sceneId, regionId, regions, featuredIds, pin }),
    }))
    .sort((a, b) => b.score - a.score || (featuredRank.get(a.product.id) ?? Infinity) - (featuredRank.get(b.product.id) ?? Infinity));

  const distinct = new Map<string, Product>();
  for (const { product } of ranked) {
    if (!distinct.has(product.id)) distinct.set(product.id, product);
    if (distinct.size >= limit) break;
  }

  return [...distinct.values()];
}

export function sortMarketProducts(products: readonly Product[], mode: MarketSortMode): Product[] {
  if (mode === 'recommended') return [...products];
  if (mode === 'discount') {
    return [...products].sort((a, b) => getDiscountPct(b) - getDiscountPct(a));
  }
  return [...products].sort((a, b) => {
    const pa = getNumericPrice(a) || Number.MAX_SAFE_INTEGER;
    const pb = getNumericPrice(b) || Number.MAX_SAFE_INTEGER;
    return pa - pb;
  });
}

export function computeMarketStats(products: readonly Product[]): MarketStats {
  if (!products.length) {
    return {
      count: 0,
      maxDiscountPct: 0,
      discountedCount: 0,
      minPrice: null,
      lowStockCount: 0,
      avgRating: null,
    };
  }

  let maxDiscountPct = 0;
  let discountedCount = 0;
  let minPrice = Number.POSITIVE_INFINITY;
  let lowStockCount = 0;
  let ratingSum = 0;
  let ratingCount = 0;

  for (const product of products) {
    const discount = getDiscountPct(product);
    if (discount > 0) {
      discountedCount += 1;
      if (discount > maxDiscountPct) maxDiscountPct = discount;
    }

    const price = getNumericPrice(product);
    if (price > 0 && price < minPrice) minPrice = price;

    const stock = getStockCount(product);
    if (stock !== null && stock > 0 && stock <= 5) lowStockCount += 1;

    const rating = getRating(product);
    if (rating !== null) {
      ratingSum += rating;
      ratingCount += 1;
    }
  }

  return {
    count: products.length,
    maxDiscountPct,
    discountedCount,
    minPrice: Number.isFinite(minPrice) ? minPrice : null,
    lowStockCount,
    avgRating: ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(1)) : null,
  };
}