/** Rules shared by checkout, order administration and storefront previews. */
export const FREE_DELIVERY_THRESHOLD = 50;
export const STANDARD_DELIVERY_FEE = 3;
// orders/order_items store money in numeric(10,2).
export const MAX_ORDER_MINOR_UNITS = 9_999_999_999;
export const MAX_LINE_QUANTITY = 100;
export const MAX_CART_LINES = 50;

export const ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY_FOR_DELIVERY', 'CANCELLED'],
  READY_FOR_DELIVERY: ['OUT_FOR_DELIVERY', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: ['REFUNDED'], CANCELLED: [], REFUNDED: [],
};
export const ORDER_LABELS: Record<string, string> = {
  PENDING: 'Gözləyir', CONFIRMED: 'Təsdiqləndi', PREPARING: 'Hazırlanır',
  READY_FOR_DELIVERY: 'Təhvilə hazırdır', OUT_FOR_DELIVERY: 'Yoldadır',
  DELIVERED: 'Çatdırıldı', CANCELLED: 'Ləğv edildi', REFUNDED: 'Geri qaytarıldı',
};
export const PICKUP_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING: ['PREPARING', 'CANCELLED'], PREPARING: ['READY', 'CANCELLED'],
  READY: ['COLLECTED', 'EXPIRED', 'CANCELLED'], COLLECTED: [], EXPIRED: [], CANCELLED: [],
};
export const TERMINAL_PICKUP = ['COLLECTED', 'EXPIRED', 'CANCELLED'];

export function moneyCents(value: number): number {
  if (!Number.isFinite(value) || value < 0) throw new Error('Qiymət düzgün deyil');
  return Math.round(value * 100);
}
export function lineTotal(price: number, quantity: number): number {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) {
    throw new Error('Miqdar 1–100 arasında tam ədəd olmalıdır');
  }
  return moneyCents(price) * quantity;
}
export function deliveryFee(subtotal: number): number {
  return subtotal > 0 && moneyCents(subtotal) <= moneyCents(FREE_DELIVERY_THRESHOLD) ? STANDARD_DELIVERY_FEE : 0;
}
export function assertStock(lines: Array<{ key: string; quantity: number; stock: number }>): void {
  const totals = new Map<string, number>();
  for (const line of lines) {
    lineTotal(0, line.quantity);
    const total = (totals.get(line.key) ?? 0) + line.quantity;
    if (!Number.isFinite(line.stock) || total > line.stock) throw new Error('Stok kifayət deyil');
    totals.set(line.key, total);
  }
}
export const CUSTOM_SIZES = {
  small: { basePrice: 5, maxProducts: 8 }, medium: { basePrice: 8, maxProducts: 14 },
  large: { basePrice: 12, maxProducts: 22 }, family: { basePrice: 18, maxProducts: 30 },
} as const;
export const GIFT_PRICES = { card: 0, ribbon: 2, 'honey-dipper': 5, 'tea-set': 12, knife: 8, napkin: 4 } as const;
export const SPEED_PRICES = { standard: 0, express: 7, sameday: 15 } as const;
export function customExtrasPrice(size: string, gifts: string[], speed: string): number {
  if (!Object.hasOwn(CUSTOM_SIZES, size) || !Object.hasOwn(SPEED_PRICES, speed)) throw new Error('Səbət seçimi düzgün deyil');
  if (new Set(gifts).size !== gifts.length || gifts.some(g => !Object.hasOwn(GIFT_PRICES, g))) throw new Error('Hədiyyə seçimi düzgün deyil');
  return CUSTOM_SIZES[size as keyof typeof CUSTOM_SIZES].basePrice
    + gifts.reduce((sum, g) => sum + GIFT_PRICES[g as keyof typeof GIFT_PRICES], 0)
    + SPEED_PRICES[speed as keyof typeof SPEED_PRICES];
}

/**
 * Təxmini sifariş çatdırılma haqqı — `checkoutPrice`-in fixed-policy qolunu
 * storefront preview-ları üçün eyniləşdirir (faiz rejimi admin ayarıdır,
 * client-də bilinmir — son məbləğ checkout-da server tərəfindən hesablanır).
 * `subtotal` məhsullar + səbət əlavələri daxil cəmdir.
 */
export function estimatedDeliveryFee(subtotal: number, threshold = FREE_DELIVERY_THRESHOLD): number {
  if (!Number.isFinite(subtotal) || subtotal <= 0) return 0;
  return moneyCents(subtotal) <= moneyCents(configuredFreeDeliveryThreshold(threshold)) ? STANDARD_DELIVERY_FEE : 0;
}

/** The checkout boundary is strict: 50.00 requires another 0.01. */
export function deliveryProgress(subtotal: number, threshold = FREE_DELIVERY_THRESHOLD) {
  const target = moneyCents(configuredFreeDeliveryThreshold(threshold)) + 1;
  const cents = Number.isFinite(subtotal) && subtotal > 0 ? moneyCents(subtotal) : 0;
  return {
    remaining: Math.max(0, target - cents) / 100,
    percent: Math.min(100, cents / target * 100),
    eligible: cents >= target,
  };
}

export function freeDeliveryRemaining(subtotal: number, threshold = FREE_DELIVERY_THRESHOLD): number {
  return deliveryProgress(subtotal, threshold).remaining;
}

/** A missing admin setting retains the historical checkout boundary. */
export function configuredFreeDeliveryThreshold(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100000
    ? value : FREE_DELIVERY_THRESHOLD;
}

export function configuredMinimumOrder(value: unknown): number {
  if (!value || typeof value !== 'object') return 0;
  const config = value as { enabled?: unknown; amount?: unknown };
  return config.enabled === true && typeof config.amount === 'number'
    && Number.isFinite(config.amount) && config.amount >= 0 && config.amount <= 100000 ? config.amount : 0;
}
