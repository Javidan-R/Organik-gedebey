// src/utils/product.ts
import { formatAzeriMoney } from '@/lib/format-money';
import { Product, ProductImage } from '@/types/products';
import { finalPrice, isDiscountActive } from '@/lib/calc';
import { DEFAULT_CURRENCY } from '@/const';

// ═══════════════════════════════════════════════════════════════════
// CONSTANTS & FALLBACKS
// ═══════════════════════════════════════════════════════════════════
export const PLACEHOLDER_SVG =
  'data:image/svg+xml;charset=utf-8,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"%3E%3Crect width="400" height="400" fill="%23f1f5f9"/%3E%3Cpath d="M160 170a30 30 0 1 0 0-60 30 30 0 0 0 0 60zm-70 130h220l-65-85-45 60-35-45-75 70z" fill="%2394a3b8"/%3E%3Ctext x="50%25" y="85%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="18" font-weight="600" fill="%2364748b"%3E%C5%9E%C9%99kil Yoxdur%3C/text%3E%3C/svg%3E';

// ═══════════════════════════════════════════════════════════════════
// 🖼️ IMAGE RESOLUTION — ƏN VACİB HELPER
// Bu funksiya next/image xətasını həll edir
// ═══════════════════════════════════════════════════════════════════

/** Medianın qəbul edə biləcəyi hər hansı forma: string, {url|src|href|image} obyekti və ya massiv */
export type MediaLike =
  | string
  | { url?: unknown; src?: unknown; href?: unknown; image?: unknown }
  | MediaLike[]
  | null
  | undefined;

/**
 * Hər cür media formatını təhlükəsiz string URL-ə çevirir.
 * - String → olduğu kimi qaytarır
 * - Obyekt {url, src, alt} → url və ya src
 * - Array → ilk element
 * - null/undefined → fallback
 */
export function resolveImageUrl(
  media: MediaLike,
  fallback: string = PLACEHOLDER_SVG
): string {
  if (!media) return fallback;

  // String
  if (typeof media === 'string') {
    const trimmed = media.trim();
    if (
      !trimmed ||
      trimmed === 'null' ||
      trimmed === 'undefined' ||
      trimmed === '/placeholder.jpg'
    ) {
      return fallback;
    }
    return trimmed;
  }

  // Array
  if (Array.isArray(media)) {
    if (media.length === 0) return fallback;
    return resolveImageUrl(media[0], fallback);
  }

  // Obyekt
  if (typeof media === 'object' && media !== null) {
    const candidate =
      (typeof media.url === 'string' && media.url) ||
      (typeof media.src === 'string' && media.src) ||
      (typeof media.href === 'string' && media.href) ||
      (typeof media.image === 'string' && media.image);

    if (candidate) {
      const trimmed = candidate.trim();
      if (trimmed && trimmed !== 'null' && trimmed !== 'undefined') {
        return trimmed;
      }
    }
  }

  return fallback;
}

/**
 * Media array-ini string URL array-inə çevirir.
 */
export function resolveImageUrls(
  media: MediaLike[] | null | undefined,
  fallback: string = PLACEHOLDER_SVG
): string[] {
  if (!Array.isArray(media) || media.length === 0) return [fallback];
  const urls = media.map((m) => resolveImageUrl(m, '')).filter((u) => u.length > 0);
  return urls.length > 0 ? urls : [fallback];
}

// ═══════════════════════════════════════════════════════════════════
// PRICE CALCULATIONS
// ═══════════════════════════════════════════════════════════════════

export function getProductBasePrice(product: Product): number {
  if (!product) return 0;
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    const defaultVar = product.variants.find((v) => v.isDefault) || product.variants[0];
    if (typeof defaultVar?.price === 'number' && !isNaN(defaultVar.price)) {
      return defaultVar.price;
    }
  }
  const directPrice = Number(product.basePrice ?? product.price);
  return isNaN(directPrice) ? 0 : directPrice;
}

export function getProductFinalPrice(product: Product): number {
  if (!product) return 0;
  const base = getProductBasePrice(product);
  const normalizedDiscountType = product.discountType
    ? String(product.discountType).toLowerCase()
    : undefined;
  const safeDiscountType =
    normalizedDiscountType === 'percentage' || normalizedDiscountType === 'fixed'
      ? (normalizedDiscountType as 'percentage' | 'fixed')
      : undefined;

  return isDiscountActive(product) ? finalPrice(base, safeDiscountType, product.discountValue) : base;
}

export function calculateDiscountPercentage(product: Product): number {
  const base = getProductBasePrice(product);
  if (base <= 0) return 0;
  const final = getProductFinalPrice(product);
  if (final >= base) return 0;
  return Math.max(0, Math.round(((base - final) / base) * 100));
}

/**
 * Valyuta formatı — vahid kanonik implementasiya: az-AZ locale + Intl.
 * Köhnə "12.00 AZN" əvəzinə "12,00 ₼" (minlik ayırıcılı) qaytarır.
 */
export function formatCurrency(
  value: number,
  currencyCode: string = DEFAULT_CURRENCY
): string {
  return formatAzeriMoney(Number(value), currencyCode);
}

export function formatPriceRange(
  product: Product,
  currency: string = DEFAULT_CURRENCY
): string {
  if (!product?.variants || product.variants.length === 0) {
    return formatCurrency(getProductBasePrice(product), currency);
  }
  const prices = product.variants
    .map((v) => Number(v.price))
    .filter((p) => !isNaN(p) && p >= 0);
  if (prices.length === 0) {
    return formatCurrency(getProductBasePrice(product), currency);
  }
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return formatCurrency(min, currency);
  return `${formatCurrency(min, currency)} - ${formatCurrency(max, currency)}`;
}

// ═══════════════════════════════════════════════════════════════════
// IMAGE HANDLING (legacy wrappers)
// ═══════════════════════════════════════════════════════════════════

export function safeImageUrl(
  img: ProductImage | string | null | undefined,
  fallback: string = PLACEHOLDER_SVG
): string {
  return resolveImageUrl(img, fallback);
}

export function getFirstImageUrl(
  product: Product,
  fallback: string = PLACEHOLDER_SVG
): string {
  if (!product) return fallback;
  if (Array.isArray(product.images) && product.images.length > 0) {
    return resolveImageUrl(product.images[0], fallback);
  }
  if (product.image) {
    return resolveImageUrl(product.image, fallback);
  }
  return fallback;
}

export function getAllImageUrls(
  product: Product,
  fallback: string = PLACEHOLDER_SVG
): string[] {
  if (!product?.images || !Array.isArray(product.images) || product.images.length === 0) {
    return [resolveImageUrl(product?.image, fallback)];
  }
  const urls = product.images.map((img) => resolveImageUrl(img, '')).filter((u) => u.length > 0);
  return urls.length > 0 ? urls : [fallback];
}

// ═══════════════════════════════════════════════════════════════════
// STOCK CALCULATIONS
// ═══════════════════════════════════════════════════════════════════

export function getTotalStock(product: Product): number {
  if (!product) return 0;
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    return product.variants.reduce(
      (sum, v) => sum + (Math.max(0, Number(v.stock)) || 0),
      0
    );
  }
  return Math.max(0, Number(product.stock)) || 0;
}

export function isInStock(product: Product): boolean {
  return getTotalStock(product) > 0;
}

export function isLowStock(product: Product, threshold: number = 5): boolean {
  const currentStock = getTotalStock(product);
  const minThreshold = typeof product.minStock === 'number' ? product.minStock : threshold;
  return currentStock > 0 && currentStock <= minThreshold;
}

export function isOutOfStock(product: Product): boolean {
  return getTotalStock(product) === 0;
}

export function getStockStatus(
  product: Product,
  threshold: number = 5
): 'in_stock' | 'low_stock' | 'out_of_stock' {
  const currentStock = getTotalStock(product);
  const minThreshold = typeof product.minStock === 'number' ? product.minStock : threshold;
  if (currentStock === 0) return 'out_of_stock';
  if (currentStock <= minThreshold) return 'low_stock';
  return 'in_stock';
}

// ═══════════════════════════════════════════════════════════════════
// RATING & REVIEWS
// ═══════════════════════════════════════════════════════════════════

export function calculateProductRating(product: Product): number {
  if (!product?.reviews || !Array.isArray(product.reviews) || product.reviews.length === 0) {
    return 0;
  }
  const approved = product.reviews.filter((r) => r.approved !== false);
  if (approved.length === 0) return 0;
  const total = approved.reduce((acc, curr) => acc + (Number(curr.rating) || 0), 0);
  return Number((total / approved.length).toFixed(1));
}

export function getReviewCount(product: Product): number {
  if (!product?.reviews || !Array.isArray(product.reviews)) return 0;
  return product.reviews.filter((r) => r.approved !== false).length;
}

export function formatRating(product: Product): string {
  const rating = calculateProductRating(product);
  const count = getReviewCount(product);
  return `${rating.toFixed(1)} (${count} rəy)`;
}

// ═══════════════════════════════════════════════════════════════════
// PRODUCT STATUS & BADGES
// ═══════════════════════════════════════════════════════════════════

export function isNewProduct(product: Product, daysThreshold: number = 7): boolean {
  if (!product?.createdAt) return false;
  try {
    const thresholdMs = daysThreshold * 24 * 60 * 60 * 1000;
    return Date.now() - new Date(product.createdAt).getTime() < thresholdMs;
  } catch {
    return false;
  }
}

export function hasActiveDiscount(product: Product): boolean {
  if (!product?.discountType || !product.discountValue || product.discountValue <= 0) {
    return false;
  }
  const startDate = product.discountStart || product.discountStartDate;
  const endDate = product.discountEnd || product.discountEndDate;
  const now = Date.now();
  
  // If both dates are set, check if within range
  if (startDate && endDate) {
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    return now >= start && now <= end;
  }
  
  // If only start date is set, check if after start
  if (startDate) {
    const start = new Date(startDate).getTime();
    return now >= start;
  }
  
  // If only end date is set, check if before end
  if (endDate) {
    const end = new Date(endDate).getTime();
    return now <= end;
  }
  
  // If no dates set, discount is active
  return true;
}

export function getProductBadges(
  product: Product
): Array<{ label: string; tone: string }> {
  const badges: Array<{ label: string; tone: string }> = [];
  if (!product) return badges;
  if (product.isOrganic || product.organic || product.statusTags?.includes('organic')) {
    badges.push({ label: '100% Organik', tone: 'green' });
  }
  if (product.isNewArrival || isNewProduct(product) || product.statusTags?.includes('newArrival')) {
    badges.push({ label: 'Yeni Məhsul', tone: 'amber' });
  }
  if (product.statusTags?.includes('bestValue')) {
    badges.push({ label: 'Ən Sərfəli', tone: 'blue' });
  }
  if (hasActiveDiscount(product)) {
    const pct = calculateDiscountPercentage(product);
    if (pct > 0) badges.push({ label: `-${pct}% Endirim`, tone: 'red' });
  }
  if (product.isSeasonal || product.seasonal) {
    badges.push({ label: 'Mövsümi', tone: 'orange' });
  }
  return badges.slice(0, 3);
}

// ═══════════════════════════════════════════════════════════════════
// SCORING
// ═══════════════════════════════════════════════════════════════════

export function scoreProduct(
  product: Product,
  userViews: string[] = [],
  userWishlist: string[] = [],
  weights = {
    discount: 2.0,
    rating: 3.0,
    organic: 1.5,
    mustTry: 2.5,
    newProduct: 1.8,
    viewCount: 0.8,
    wishlistCount: 2.0,
  }
): number {
  if (!product || product.archived) return -1;
  let score = 0;
  score += calculateDiscountPercentage(product) * weights.discount;
  score += calculateProductRating(product) * weights.rating;
  if (product.isOrganic || product.organic) score += weights.organic * 10;
  if (product.statusTags?.includes('mustTry')) score += weights.mustTry * 10;
  if (isNewProduct(product)) score += weights.newProduct * 8;
  if (userViews.includes(product.id)) score += weights.viewCount * 5;
  if (userWishlist.includes(product.id)) score += weights.wishlistCount * 12;
  return score;
}

// ═══════════════════════════════════════════════════════════════════
// FILTERING
// ═══════════════════════════════════════════════════════════════════

export function filterProductsByRegion(
  products: Product[],
  regionKeywords: readonly string[]
): Product[] {
  if (!Array.isArray(products)) return [];
  const lowerKeywords = regionKeywords.map((k) => k.toLowerCase());
  return products.filter((p) => {
    if (p.archived) return false;
    const region = (p.originRegion || '').toLowerCase();
    const origin = (p.origin || '').toLowerCase();
    return lowerKeywords.some((kw) => region.includes(kw) || origin.includes(kw));
  });
}

export function filterBreakfastProducts(
  products: Product[],
  breakfastTags: string[] = [
    'səhər yeməyi',
    'breakfast',
    'bal',
    'süd',
    'pendir',
    'qaymaq',
    'kərə yağı',
  ]
): Product[] {
  if (!Array.isArray(products)) return [];
  const lowerTags = breakfastTags.map((t) => t.toLowerCase());
  return products.filter((p) => {
    if (p.archived) return false;
    const name = p.name.toLowerCase();
    const pTags = (p.tags || []).map((t) => t.toLowerCase());
    return lowerTags.some((tag) => name.includes(tag) || pTags.includes(tag));
  });
}

export function getShortBenefit(product: Product): string | null {
  if (!product) return null;
  if (Array.isArray(product.benefits) && product.benefits.length > 0) {
    return product.benefits[0];
  }
  if (Array.isArray(product.usageTips) && product.usageTips.length > 0) {
    return product.usageTips[0];
  }
  if (product.originRegion) {
    return `${product.originRegion} yaylaqlarından 100% təbii kənd neməti`;
  }
  return null;
}

export function isValidProduct(product: Product): boolean {
  return Boolean(
    product &&
      typeof product.id === 'string' &&
      product.id.trim().length > 0 &&
      typeof product.name === 'string' &&
      product.name.trim().length > 0
  );
}