import { z } from 'zod';
import { calendarDay } from './pickup';
import { FREE_DELIVERY_THRESHOLD, STANDARD_DELIVERY_FEE, MAX_ORDER_MINOR_UNITS, moneyCents } from './rules';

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

const addressNumber = z.string().trim().min(1).max(30);
const addressLocation = {
  location: z.string().trim().min(5).max(350).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  street: z.string().trim().min(3).max(200).optional(),
};
export const deliveryAddressSchema = z.discriminatedUnion('kind', [
  z.object({
    ...addressLocation,
    kind: z.literal('apartment'),
    complex: z.enum(['other', 'mida', 'kristal']),
    building: addressNumber,
    block: addressNumber,
    apartment: addressNumber,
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
  return `${complex}${location}, bina ${address.building}, blok/giriş ${address.block}, mənzil ${address.apartment}`;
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
): CheckoutPrice {
  const offer = introductoryOffer(previousOrders, intro);
  const discount = offer.remaining > 0 ? Math.round(subtotal * offer.percent / 100) : 0;
  const introDeliveryFree = offer.remaining > 0
    && subtotal >= moneyCents(intro.freeDeliveryMin);
  const free = subtotal === 0 || !address || subtotal > moneyCents(FREE_DELIVERY_THRESHOLD)
    || introDeliveryFree
    || (address.kind === 'apartment' && address.complex !== 'other' && campaignIsActive(policy.campaignStart, now));
  const delivery = free ? 0 : policy.mode === 'fixed'
    ? moneyCents(policy.amount)
    : Math.round(subtotal * policy.amount / 100);
  const total = subtotal - discount + delivery;
  if (subtotal > MAX_ORDER_MINOR_UNITS || total > MAX_ORDER_MINOR_UNITS) {
    throw new RangeError('Sifariş məbləği icazə verilən həddi aşır');
  }
  return { subtotal, discount, delivery, total };
}
