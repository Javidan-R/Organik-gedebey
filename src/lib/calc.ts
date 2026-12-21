import { deliveryFee } from './commerce/rules';
// src/lib/calc.ts – tam qəpik əsaslı hesablama ilə (float xətasızlığı)
import type { ProductGrade, Variant, Product } from "@/types/products";
import type { KPI } from "./types";
import type { Order } from "@/types/orders";

// ─── Köməkçi: qəpik çeviriciləri ─────────────────────────────────────────
const toCents = (amount: number): number => Math.round(amount * 100);
const fromCents = (cents: number): number => +(cents / 100).toFixed(2);
 
// ============================================================
// 1. BASKET PROFİT HESABLAMA (qəpik əsaslı)
// ============================================================
type BasketProfitInput = {
  products?: Array<{
    productId: string;
    productVariantId?: string | null;
    quantity?: number | string | null;
  }>;
  variants?: Array<{
    price?: number | string | null;
    costPrice?: number | string | null;
    arrivalCost?: number | string | null;
  }>;
};

type ProfitProduct = {
  id: string;
  price?: number | null;
  costPrice?: number | null;
  arrivalCost?: number | null;
  variants?: Array<{
    id: string;
    price?: number | null;
    costPrice?: number | null;
    arrivalCost?: number | null;
  }>;
};

const toMoney = (v: number | string | null | undefined): number => {
  const n = typeof v === 'string' ? parseFloat(v) : (v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

// ============================================================
// 1. BASKET PROFİT HESABLAMA (qəpik əsaslı)
// ============================================================
export function calculateBasketProfit(basket: BasketProfitInput, products: ProfitProduct[]) {
  let totalRevenueCents = 0;
  let totalCostCents = 0;
  let costComplete = true;

  if (basket.products && basket.products.length > 0) {
    for (const bp of basket.products) {
      const product = products.find(p => p.id === bp.productId);
      if (!product) continue;
      const variant = product.variants?.find(v => v.id === bp.productVariantId) ?? product.variants?.[0];
      const price = toMoney(variant?.price ?? product.price);
      const unitCost = toMoney(variant?.costPrice ?? product.costPrice) + toMoney(variant?.arrivalCost ?? product.arrivalCost);
      const qty = Math.max(0, toMoney(bp.quantity) || 1);
      totalRevenueCents += Math.round(toCents(price) * qty);
      if (unitCost <= 0) costComplete = false;
      totalCostCents += Math.round(toCents(unitCost) * qty);
    }
  } else {
    const primaryVariant = basket.variants?.[0];
    const price = toMoney(primaryVariant?.price);
    const unitCost = toMoney(primaryVariant?.costPrice) + toMoney(primaryVariant?.arrivalCost);
    totalRevenueCents = toCents(price);
    if (unitCost <= 0) costComplete = false;
    totalCostCents = toCents(unitCost);
  }

  const profitCents = totalRevenueCents - totalCostCents;
  const margin = totalRevenueCents > 0 ? (profitCents / totalRevenueCents) * 100 : 0;

  return {
    totalRevenue: fromCents(totalRevenueCents),
    totalCost: fromCents(totalCostCents),
    profit: fromCents(profitCents),
    margin: +margin.toFixed(2),
    costComplete,
  };
}

// ============================================================
// 2. ABC ANALİZİ
// ============================================================
export function abcSplit(items: { id: string; name: string; revenue: number }[]) {
  if (!items.length) return { A: [], B: [], C: [] };
  const total = items.reduce((sum, i) => sum + i.revenue, 0);
  let cumulative = 0;
  const A: typeof items = [];
  const B: typeof items = [];
  const C: typeof items = [];
  for (const item of [...items].sort((a, b) => b.revenue - a.revenue)) {
    cumulative += item.revenue;
    // total <= 0 (məs. hamısı 0 gəlirli) → pct=1, hamısı "C" kovasına düşür
    const pct = total > 0 ? cumulative / total : 1;
    if (pct <= 0.8) A.push(item);
    else if (pct <= 0.95) B.push(item);
    else C.push(item);
  }
  return { A, B, C };
}

// ============================================================
// 3. YAŞ VƏ TƏZƏLİK HESABLAMA
// ============================================================
export function ageInDays(from: Date | string | null | undefined, to: Date | string = new Date()): number {
  if (!from) return 0;
  const f = new Date(from).getTime();
  const t = new Date(to).getTime();
  return Number.isFinite(f) && Number.isFinite(t) ? Math.max(0, Math.floor((t - f) / 86400000)) : 0;
}
export function batchAgeInDays(batchDate: string, to: Date | string = new Date()): number {
  return ageInDays(batchDate, to);
}
export function isExpiringSoon(v: Variant, productShelfLifeDays?: number): boolean {
  const shelfLife = productShelfLifeDays ?? 0;
  if (shelfLife <= 0 || !v.batchDate) return false;
  const age = batchAgeInDays(v.batchDate);
  return age >= (shelfLife * 0.75);
}

// ============================================================
// 4. ENDİRİM & QİYMƏT LOGİKASI (qəpik əsaslı, discountType normalizasiyası)
// ============================================================
function normalizeDiscountType(type: string | null | undefined): "percentage" | "fixed" | undefined {
  if (!type) return undefined;
  const normalized = type.toLowerCase();
  if (normalized === "percentage") return "percentage";
  if (normalized === "fixed") return "fixed";
  return undefined;
}

export function isDiscountActive(p: {
  discountType?: string | null; discountValue?: number | string | null;
  discountStart?: string | Date | null; discountEnd?: string | Date | null;
}, at: Date = new Date()): boolean {
  if (!p.discountType || !Number.isFinite(Number(p.discountValue)) || Number(p.discountValue) <= 0) return false;
  const type = normalizeDiscountType(p.discountType as string);
  if (!type) return false;
  if (p.discountStart && !(at >= new Date(p.discountStart))) return false;
  if (p.discountEnd && !(at <= new Date(p.discountEnd))) return false;
  return true;
}

/**
 * Tək qiymət üzərindən yekun qiyməti **qəpik əsasında** hesablayır,
 * nəticəni number olaraq (dəqiq onluq) qaytarır.
 */
export function finalPrice(
  base: number,
  type?: string | null,
  value?: number | null
): number {
  const normalizedType = normalizeDiscountType(type);
  if (!Number.isFinite(base) || base < 0) return 0;
  if (!normalizedType || !value || !Number.isFinite(value) || value < 0) return +base.toFixed(2);
  const baseCents = toCents(base);
  let resultCents: number;
  if (normalizedType === "percentage") {
    resultCents = Math.round(baseCents * (1 - Math.min(value, 100) / 100));
  } else {
    resultCents = Math.max(baseCents - toCents(value), 0);
  }
  return fromCents(resultCents);
}

/** Variantın endirimli qiyməti (qəpik əsaslı) */
export function variantFinalPrice(p: Product, v: Variant, at: Date = new Date()): number {
  const base = v.price ?? 0;
  if (!isDiscountActive(p, at)) return +base.toFixed(2);
  const val = p.discountValue ?? 0;
  return finalPrice(base, p.discountType as string, val);
}

/** Məhsulun ümumi qiymət diapazonu (BASE Price) */
export function priceRange(p: Product): { min: number; max: number } {
  const prices = (p.variants || []).map((v) => v.price);
  if (!prices.length) return { min: p.price ?? 0, max: p.price ?? 0 };
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return { min, max };
}

/** Məhsulun mağaza vitrinində göstəriləcək qiyməti (Ən aşağı endirimli qiymət) */
export function productDisplayPrice(p: Product, at: Date = new Date()): number {
  if (!p.variants || p.variants.length === 0) {
    return isDiscountActive(p, at)
      ? finalPrice(p.price ?? 0, p.discountType as string, p.discountValue)
      : +(p.price ?? 0).toFixed(2);
  }
  const prices = p.variants.map(v => variantFinalPrice(p, v, at));
  return Math.min(...prices);
}

/** Məhsulun ən aşağı BAŞLANĞIC (endirimdən əvvəlki) qiyməti */
export function minPrice(p: Product): number {
  if (!p.variants || p.variants.length === 0) {
    return p.price ?? 0;
  }
  const prices = p.variants.map(v => v.price ?? 0);
  return Math.min(...prices);
}

// ============================================================
// 5. STOK & INVENTORY FUNKSİYALARI
// ============================================================
export function productTotalStock(p: Product): number {
  return (p.variants || []).reduce((sum, v) => sum + (v.stock ?? 0), 0);
}
export function lowStockProducts(products: Product[], threshold = 10): Product[] {
  return products.filter((p) => productTotalStock(p) < (p.minStock ?? threshold));
}
export function getStockStatusColor(stock: number, minStock: number): 'green' | 'orange' | 'red' {
  if (stock <= 0) return 'red';
  if (stock <= minStock) return 'orange';
  if (stock < minStock * 2) return 'orange';
  return 'green';
}
export function getFreshnessColor(p: Product, v: Variant): 'green' | 'yellow' | 'red' {
  const shelfLife = p.shelfLifeDays ?? 0;
  if (shelfLife <= 0 || !v.batchDate) return 'green';
  const age = batchAgeInDays(v.batchDate);
  const remainingDays = shelfLife - age;
  if (remainingDays <= 0) return 'red';
  if (remainingDays <= shelfLife * 0.25) return 'yellow';
  return 'green';
}

// ============================================================
// 6. RƏY VƏ REYTİNQ HESABLAMASI
// ============================================================
export function avgRating(p: Product): number {
  const reviews = (p.reviews || []).filter((r) => r.approved);
  return reviews.length
    ? reviews.reduce((sum, r) => sum + (r.rating ?? 0), 0) / reviews.length
    : 0;
}
export function topRatedProducts(products: Product[], count = 5): Product[] {
  return [...products].sort((a, b) => avgRating(b) - avgRating(a)).slice(0, count);
}

// ============================================================
// 7. SİFARİŞLƏRİ GÜNƏ GÖRƏ QRUPLA
// ============================================================
export function bucketByDay(orders: Order[]): Record<string, Order[]> {
  const map = new Map<string, Order[]>();
  for (const o of orders) {
    const ts = new Date(o.createdAt).getTime();
    if (!Number.isFinite(ts)) continue;
    const day = new Date(ts).toISOString().split("T")[0];
    if (!day) continue;
    if (!map.has(day)) map.set(day, []);
    map.get(day)!.push(o);
  }
  return Object.fromEntries(map);
}

// ============================================================
// 8. ORQANİK FAİZİ
// ============================================================
export function organicRatio(products: Product[]): number {
  if (!products.length) return 0;
  const organicCount = products.filter((p) => p.statusTags?.includes('organic')).length;
  return +(organicCount / products.length * 100).toFixed(1);
}

// ============================================================
// 9. KPI-lar (qəpik əsaslı)
// ============================================================
export function kpis(orders: Order[], products: Product[]): KPI {
  const revenueCents = orders.reduce((sum, o) => sum + toCents(Number(o.total ?? 0)), 0);
  // Real COGS: order_items.cost_at_order snapshot-ı (satış anındakı maya)
  let costCents = 0;
  let costCoverage = 0;
  let costLines = 0;
  for (const o of orders) {
    for (const item of o.items ?? []) {
      costLines++;
      const c = toMoney(item.costAtOrder);
      if (c > 0) {
        costCents += Math.round(toCents(c) * (item.qty || 1));
        costCoverage++;
      }
    }
  }
  const profitCents = revenueCents - costCents;
  void costCoverage; // maya örtüyü gələcəkdə göstərmək üçün saxlanılır

  let totalStockCostCents = 0;
  let potentialRevenueCents = 0;
  let expiredSoon = 0;
  let lowStockCount = 0;

  for (const p of products) {
    const variants = p.variants?.length ? p.variants : [{
      id: p.id, name: p.name, price: p.price ?? 0, costPrice: p.costPrice ?? 0,
      stock: p.variants?.[0]?.stock ?? 0, minStock: p.variants?.[0]?.minStock ?? 0,
      batchDate: p.variants?.[0]?.batchDate ?? p.createdAt, grade: 'Unsorted' as ProductGrade,
    } as Variant];

    for (const v of variants) {
      const itemCost = v.costPrice ?? p.costPrice ?? 0;
      const itemPrice = v.price ?? p.price ?? 0;
      const stockQty = v.stock ?? 0;
      const minStockQty = v.minStock ?? 0;

      totalStockCostCents += toCents(itemCost) * stockQty;
      potentialRevenueCents += toCents(itemPrice) * stockQty;

      if (stockQty > 0 && stockQty <= minStockQty) lowStockCount++;
      if (p.shelfLifeDays && v.batchDate && isExpiringSoon(v, p.shelfLifeDays)) expiredSoon++;
    }
  }

  const potentialProfitCents = potentialRevenueCents - totalStockCostCents;
  const totalProducts = products.length;
  const totalOrders = orders.length;
  const pending = orders.filter(o => o.status === "PENDING").length;
  const delivered = orders.filter(o => o.status === "DELIVERED").length;
  const cancelled = orders.filter(o => o.status === "CANCELLED").length;

  const avgRatingAll = products.length
    ? products.reduce((sum, p) => sum + avgRating(p), 0) / products.length
    : 0;

  const activeDiscounts = products.filter(p => isDiscountActive(p)).length;
  const topRated = topRatedProducts(products, 5);

  return {
    totalProducts,
    totalOrders,
    ordersByStatus: { pending, delivered, cancelled },
    totals: {
      revenue: fromCents(revenueCents),
      cost: fromCents(costCents),
      profit: fromCents(profitCents),
    },
    avgRating: +avgRatingAll.toFixed(2),
    lowStock: lowStockCount,
    activeDiscounts,
    topRated,
    totalStockCost: fromCents(totalStockCostCents),
    potentialRevenue: fromCents(potentialRevenueCents),
    potentialProfit: fromCents(potentialProfitCents),
    expiredSoon,
  };
}

// ============================================================
// 10. ƏLAVƏ ANALİTİK FUNKSİYALAR
// ============================================================
export const DELIVERY_RATES = [
  { min: 0, max: 10, pct: 25 },
  { min: 10, max: 30, pct: 20 },
  { min: 30, max: 50, pct: 15 },
  { min: 50, max: 100, pct: 10 },
  { min: 100, max: Infinity, pct: 5 },
];

export function calculateDeliveryFee(total: number): number {
  return Number.isFinite(total) && total >= 0 ? deliveryFee(total) : 0;
}

export function getDeliveryPercentage(total: number) {
  return total > 0 ? calculateDeliveryFee(total) / total * 100 : 0;
}

export function priceTrend(p: Product): "increasing" | "decreasing" | "stable" {
  if (!p.variants || p.variants.length < 2) return "stable";
  const diffs = p.variants.map((v, i, arr) => i === 0 ? 0 : (v.price ?? 0) - ((arr[i - 1]?.price) ?? 0));
  const avgDiff = diffs.reduce((s, d) => s + d, 0) / (diffs.length || 1);
  if (avgDiff > 0.5) return "increasing";
  if (avgDiff < -0.5) return "decreasing";
  return "stable";
}

export function avgDiscount(products: Product[]): number {
  const active = products.filter((p) => isDiscountActive(p));
  if (!active.length) return 0;
  const total = active.reduce(
    (sum, p) => sum + (normalizeDiscountType(p.discountType as string) === 'percentage' ? (p.discountValue ?? 0) : 0),
    0
  );
  return +(total / active.length).toFixed(1);
}

export function salesByRegion(products: Product[], orders: Order[]) {
  const regionByProduct = new Map<string, string>();
  for (const p of products) {
    const region = (p.originRegion ?? p.origin ?? 'Naməlum').trim() || 'Naməlum';
    regionByProduct.set(p.id, region);
  }
  const map = new Map<string, { region: string; revenue: number; orders: number; units: number }>();
  for (const o of orders) {
    for (const item of o.items ?? []) {
      const region = regionByProduct.get(item.productId) ?? 'Naməlum';
      const revenue = toMoney(item.priceAtOrder) * (item.qty || 1);
      const entry = map.get(region) ?? { region, revenue: 0, orders: 0, units: 0 };
      entry.revenue += revenue;
      entry.units += item.qty || 1;
      map.set(region, entry);
    }
    // Sifariş sayı: hər sifarişin ən azı bir sətri varsa 1 dəfə say
    const seen = new Set<string>();
    for (const item of o.items ?? []) {
      const region = regionByProduct.get(item.productId) ?? 'Naməlum';
      if (!seen.has(region)) { seen.add(region); map.get(region)!.orders += 1; }
    }
  }
  return [...map.values()]
    .map(e => ({ ...e, revenue: fromCents(toCents(e.revenue)) }))
    .sort((a, b) => b.revenue - a.revenue);
}

export function monthlyRevenue(orders: Order[]) {
  const map = new Map<string, number>();
  for (const o of orders) {
    const key = new Date(o.createdAt).toISOString().slice(0, 7);
    const amount = Number(o.total ?? 0);
    map.set(key, (map.get(key) ?? 0) + amount);
  }
  return Array.from(map.entries()).map(([month, revenue]) => ({ month, revenue }));
}

export function topSellingProducts(products: Product[], orders: Order[], limit = 10) {
  const nameById = new Map(products.map(p => [p.id, p.name]));
  const totals = new Map<string, { productId: string; name: string; units: number; revenue: number }>();
  for (const o of orders) {
    for (const item of o.items ?? []) {
      const entry = totals.get(item.productId) ?? {
        productId: item.productId,
        name: item.productName || nameById.get(item.productId) || 'Naməlum məhsul',
        units: 0,
        revenue: 0,
      };
      entry.units += item.qty || 1;
      entry.revenue += toMoney(item.priceAtOrder) * (item.qty || 1);
      totals.set(item.productId, entry);
    }
  }
  return [...totals.values()]
    .map(e => ({ ...e, revenue: fromCents(toCents(e.revenue)) }))
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
    .slice(0, limit);
}

export function advancedMetrics(products: Product[], orders: Order[]) {
  const base = kpis(orders, products);
  const organic = organicRatio(products);
  const avgDisc = avgDiscount(products);
  const monthly = monthlyRevenue(orders);
  const regions = salesByRegion(products, orders);
  const topSelling = topSellingProducts(products, orders);
  return {
    ...base.ordersByStatus, ...base.totals,
    totalProducts: base.totalProducts,
    totalOrders: base.totalOrders,
    totalStockCost: base.totalStockCost,
    potentialRevenue: base.potentialRevenue,
    potentialProfit: base.potentialProfit,
    avgRating: base.avgRating,
    lowStock: base.lowStock,
    expiredSoon: base.expiredSoon,
    activeDiscounts: base.activeDiscounts,
    organicRatio: organic,
    avgDiscount: avgDisc,
    monthlyRevenue: monthly,
    salesByRegion: regions,
    topSelling: topSelling,
  };
}