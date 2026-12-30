import { z } from 'zod';
import { calendarDay } from './pickup';
import { FREE_DELIVERY_THRESHOLD, STANDARD_DELIVERY_FEE, MAX_ORDER_MINOR_UNITS, moneyCents, deliveryProgress } from './rules';

export const deliveryPolicySchema = z.object({
  mode: z.enum(['fixed', 'percentage']),
  amount: z.number().min(0).max(10_000),
  campaignStart: z.union([z.literal(''), z.iso.date()]),
}).refine(policy => policy.mode === 'fixed' || policy.amount <= 100, {
  message: 'Çatdırılma faizi 0–100 arasında olmalıdır',
});

export type DeliveryPolicy = z.infer<typeof deliveryPolicySchema>;
export const defaultDeliveryPolicy: DeliveryPolicy = {
  mode: 'fixed', amount: STANDARD_DELIVERY_FEE, campaignStart: '',
};

/** Shared baseline estimate before the customer's address and offer are known. */
export function estimateDelivery(subtotal: number, threshold?: number, policy?: DeliveryPolicy, window?: string) {
  const parsedPolicy = deliveryPolicySchema.safeParse(policy);
  const effectivePolicy = parsedPolicy.success ? parsedPolicy.data : defaultDeliveryPolicy;
  const progress = deliveryProgress(subtotal, threshold);
  const cents = Number.isFinite(subtotal) && subtotal > 0 ? moneyCents(subtotal) : 0;
  const fee = window !== undefined ? deliveryWindowFee(cents, effectivePolicy, window) / 100 : cents === 0 || progress.eligible ? 0 : baseDeliveryFee(cents, effectivePolicy) / 100;
  return { ...progress, ...(window === undefined ? {} : { remaining: 0, eligible: cents > 0 && fee === 0 }), fee, free: cents > 0 && fee === 0 };
}

function baseDeliveryFee(subtotal: number, policy: DeliveryPolicy): number {
  return policy.mode === 'fixed' ? moneyCents(policy.amount) : Math.round(subtotal * policy.amount / 100);
}

export const DELIVERY_TIME_SLOTS = ['10:00-12:00', '12:00-14:00', '14:00-16:00', '16:00-18:00', '18:00-20:00'] as const;
export function isTimedDelivery(window?: string | null) {
  return DELIVERY_TIME_SLOTS.some(slot => slot === window);
}
export function deliveryWindowFee(subtotal: number, policy: DeliveryPolicy, window?: string | null) {
  if (subtotal <= 0 || !isTimedDelivery(window)) return 0;
  return baseDeliveryFee(subtotal, policy) || moneyCents(STANDARD_DELIVERY_FEE);
}

const addressNumber = z.string().trim().min(1).max(30);
/* «Digər ünvan» üçün bina/blok/mənzil detalları istəyə bağlıdır —
   hesab ünvanları bu sahələri saxlamaya bilər. MİDA/Kristal kimi
   tanınmış komplekslərdə isə üçü də kuryer üçün mütləqdir. */
const addressDetail = z.string().trim().max(30).optional();
const addressLocation = {
  location: z.string().trim().min(5).max(500).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  street: z.string().trim().min(3).max(200).optional(),
};
export const deliveryAddressSchema = z.union([
  z.object({
    ...addressLocation,
    kind: z.literal('apartment'),
    complex: z.enum(['mida', 'kristal']),
    building: addressNumber,
    block: addressNumber,
    apartment: addressNumber,
  }),
  z.object({
    ...addressLocation,
    kind: z.literal('apartment'),
    complex: z.literal('other'),
    building: addressDetail,
    block: addressDetail,
    apartment: addressDetail,
  }),
  z.object({ ...addressLocation, kind: z.literal('house'), houseNumber: addressNumber }),
]).refine(address => (address.kind === 'apartment' && address.complex !== 'other')
  || address.location || (address.city && address.district && address.street), {
  path: ['location'], message: 'Küçə və ərazini qeyd edin',
});
export type DeliveryAddress = z.infer<typeof deliveryAddressSchema>;
export const complexLabels = { other: 'Digər ünvan', mida: 'MİDA', kristal: 'Kristal' };

export function formatDeliveryAddress(address: DeliveryAddress) {
  const location = address.location || (address.city && address.district && address.street
    ? `${address.city}, ${address.district}, ${address.street}` : 'Bakı, Yasamal');
  if (address.kind === 'house') return `${location}, ev ${address.houseNumber}`;
  const complex = address.complex === 'other' ? '' : `${complexLabels[address.complex]}, `;
  const units = [
    address.building ? `bina ${address.building}` : '',
    address.block ? `blok/giriş ${address.block}` : '',
    address.apartment ? `mənzil ${address.apartment}` : '',
  ].filter(Boolean).join(', ');
  return `${complex}${location}${units ? `, ${units}` : ''}`;
}

function campaignIsActive(start: string, now: Date) {
  if (!start) return false;
  const today = calendarDay(now);
  const [year, month, day] = start.split('-').map(Number);
  const lastDayNextMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const end = new Date(Date.UTC(year, month, Math.min(day, lastDayNextMonth))).toISOString().slice(0, 10);
  return today >= start && today < end;
}

export const checkoutPriceSchema = z.object({
  subtotal: z.number().int().nonnegative().max(MAX_ORDER_MINOR_UNITS),
  discount: z.number().int().nonnegative().max(MAX_ORDER_MINOR_UNITS),
  delivery: z.number().int().nonnegative().max(MAX_ORDER_MINOR_UNITS),
  /* Sifarişdə istifadə olunan bonus — qəpik. checkoutPrice() həmişə 0
     qaytarır; real dəyər priceOrder()-də balansdan hesablanır. */
  bonus: z.number().int().nonnegative().max(MAX_ORDER_MINOR_UNITS).default(0),
  total: z.number().int().nonnegative().max(MAX_ORDER_MINOR_UNITS),
});
export type CheckoutPrice = z.infer<typeof checkoutPriceSchema>;

export const INTRO_ORDER_LIMIT = 3;
export const INTRO_DISCOUNT_PERCENT = 10;

/* ─── İlk-müştəri kampaniyasının tam konfiqurasiyası ─────────────────
   Admin /admin/settings → "Kampaniyalar" bölməsindən idarə olunur.
   Qaydalar: yalnız giriş etmiş müştərilər; "sifariş" sayı yalnız
   DELIVERED statuslu sifarişlərdir; pulsuz çatdırılma minimum
   sifariş məbləğindən yuxarı səbətlərə şamil olunur. */
export const introOfferSchema = z.object({
  enabled: z.boolean(),
  orderLimit: z.number().int().min(1).max(20),
  discountPercent: z.number().min(0).max(90),
  /* Pulsuz çatdırılma minimumu —(manat). 0 = minimum yoxdur. */
  freeDeliveryMin: z.number().min(0).max(10000),
});
export type IntroOfferSettings = z.infer<typeof introOfferSchema>;
export const defaultIntroOffer: IntroOfferSettings = {
  enabled: true,
  orderLimit: INTRO_ORDER_LIMIT,
  discountPercent: INTRO_DISCOUNT_PERCENT,
  freeDeliveryMin: 10,
};

export function introductoryOffer(orderCount: number, config: IntroOfferSettings = defaultIntroOffer) {
  const remaining = config.enabled ? Math.max(0, config.orderLimit - orderCount) : 0;
  return { remaining, limit: config.orderLimit, percent: config.discountPercent };
}

export function checkoutPrice(
  subtotal: number,
  previousOrders: number,
  policy: DeliveryPolicy,
  address?: DeliveryAddress,
  now = new Date(),
  intro: IntroOfferSettings = defaultIntroOffer,
  freeDeliveryThreshold = FREE_DELIVERY_THRESHOLD,
  deliveryWindow?: string,
): CheckoutPrice {
  const offer = introductoryOffer(previousOrders, intro);
  const discount = offer.remaining > 0 ? Math.round(subtotal * offer.percent / 100) : 0;
  const introDeliveryFree = offer.remaining > 0
    && subtotal >= moneyCents(intro.freeDeliveryMin);
  const free = subtotal === 0 || !address || subtotal > moneyCents(freeDeliveryThreshold)
    || introDeliveryFree
    || (address.kind === 'apartment' && address.complex !== 'other' && campaignIsActive(policy.campaignStart, now));
  const delivery = deliveryWindow !== undefined ? (address ? deliveryWindowFee(subtotal, policy, deliveryWindow) : 0) : free ? 0 : baseDeliveryFee(subtotal, policy);
  const total = subtotal - discount + delivery;
  if (subtotal > MAX_ORDER_MINOR_UNITS || total > MAX_ORDER_MINOR_UNITS) {
    throw new RangeError('Sifariş məbləği icazə verilən həddi aşır');
  }
  return { subtotal, discount, delivery, bonus: 0, total };
}
