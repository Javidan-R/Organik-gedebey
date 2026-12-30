import {
  checkoutPrice,
  estimateDelivery,
  introductoryOffer,
  defaultDeliveryPolicy,
  defaultIntroOffer,
  INTRO_DISCOUNT_PERCENT,
  INTRO_ORDER_LIMIT,
} from '@/lib/commerce/delivery';
import { STANDARD_DELIVERY_FEE, moneyCents } from '@/lib/commerce/rules';
import type { DeliveryAddress } from '@/lib/commerce/delivery';

const policy = { ...defaultDeliveryPolicy };
const house: DeliveryAddress = { kind: 'house', houseNumber: '12', location: 'Bakı, Yasamal' };
const NOW = new Date('2026-06-15T12:00:00+04:00');
const intro = { ...defaultIntroOffer, freeDeliveryMin: 10 };

describe('introductoryOffer', () => {
  it('ilk N sifariş üçün endirim göstərir', () => {
    expect(introductoryOffer(0)).toEqual({ remaining: INTRO_ORDER_LIMIT, limit: INTRO_ORDER_LIMIT, percent: INTRO_DISCOUNT_PERCENT });
    expect(introductoryOffer(2).remaining).toBe(1);
    expect(introductoryOffer(INTRO_ORDER_LIMIT).remaining).toBe(0);
    expect(introductoryOffer(99).remaining).toBe(0);
  });
});

describe('checkoutPrice — endirim', () => {
  it('ilk sifarişlərə faiz endirim tətbiq edir', () => {
    const price = checkoutPrice(moneyCents(100), 0, policy, house, NOW, intro);
    expect(price.discount).toBe(moneyCents(10));
    expect(price.subtotal).toBe(moneyCents(100));
  });
  it('limit dolduqda endirim yoxdur', () => {
    const price = checkoutPrice(moneyCents(100), INTRO_ORDER_LIMIT, policy, house, NOW, intro);
    expect(price.discount).toBe(0);
  });
});

describe('checkoutPrice — pulsuz çatdırılma', () => {
  it('50 ₼-dən yuxarı hər kəsə pulsuzdur', () => {
    const price = checkoutPrice(moneyCents(60), 99, policy, house, NOW, intro);
    expect(price.delivery).toBe(0);
  });
  it('50 ₼-dən aşağı normal müştəriyə 3 ₼ haqq', () => {
    const price = checkoutPrice(moneyCents(30), 99, policy, house, NOW, intro);
    expect(price.delivery).toBe(moneyCents(STANDARD_DELIVERY_FEE));
  });
  it('ilk sifariş: minimum məbləğ (10 ₼) üzərində pulsuz çatdırılma', () => {
    const price = checkoutPrice(moneyCents(30), 0, policy, house, NOW, intro);
    expect(price.delivery).toBe(0);
  });
  it('ilk sifariş: minimumdan aşağıda pulsuz çatdırılma YOXDUR', () => {
    const price = checkoutPrice(moneyCents(5), 0, policy, house, NOW, intro);
    expect(price.delivery).toBe(moneyCents(STANDARD_DELIVERY_FEE));
  });
  it('kampaniya söndürülsə endirim və pulsuz çatdırılma yoxdur', () => {
    const off = { ...defaultIntroOffer, enabled: false };
    const price = checkoutPrice(moneyCents(30), 0, policy, house, NOW, off);
    expect(price.discount).toBe(0);
    expect(price.delivery).toBe(moneyCents(STANDARD_DELIVERY_FEE));
  });
  it('ünvan verilməyibsə delivery 0-dır (səbət xülasəsi)', () => {
    const price = checkoutPrice(moneyCents(30), 0, policy, undefined, NOW, intro);
    expect(price.delivery).toBe(0);
  });
});

describe('checkoutPrice — ümumi', () => {
  it('total = subtotal − discount + delivery', () => {
    const price = checkoutPrice(moneyCents(30), 0, policy, house, NOW, intro);
    expect(price.total).toBe(price.subtotal - price.discount + price.delivery);
    expect(price.total).toBe(moneyCents(27));
  });
  it('sıfır səbət pulsuz və 0-dır', () => {
    const price = checkoutPrice(0, 0, policy, house, NOW, intro);
    expect(price).toEqual({ subtotal: 0, discount: 0, delivery: 0, bonus: 0, total: 0 });
  });
});

describe('Admin delivery policy parity', () => {
  const percentage = { ...defaultDeliveryPolicy, mode: 'percentage' as const, amount: 7.5 };
  it.each([0.01, 10, 24.99, 25, 25.01, 100])('matches checkout at %s AZN', subtotal => {
    const estimate = estimateDelivery(subtotal, 25, percentage);
    const order = checkoutPrice(moneyCents(subtotal), 99, percentage, house, NOW, intro, 25);
    expect(moneyCents(estimate.fee)).toBe(order.delivery);
  });
  it('preserves the strict cent boundary and supports zero threshold', () => {
    expect(estimateDelivery(25, 25).remaining).toBe(0.01);
    expect(estimateDelivery(25.01, 25).free).toBe(true);
    expect(estimateDelivery(0.01, 0).free).toBe(true);
  });
  it('does not charge an empty basket', () => {
    expect(estimateDelivery(0, 25).fee).toBe(0);
    expect(estimateDelivery(0, 25).free).toBe(false);
  });
});

describe('Standard delivery and selected time slots', () => {
  it('ordinary delivery is free even for small baskets and after campaign limits', () => {
    expect(checkoutPrice(800, 99, policy, house, NOW, intro, 50, 'Gün ərzində').delivery).toBe(0);
    expect(estimateDelivery(8, 50, policy, 'Gün ərzində').fee).toBe(0);
  });
  it('selected time slots use the configured tariff even above the old threshold', () => {
    expect(checkoutPrice(8000, 0, policy, house, NOW, intro, 50, '12:00-14:00').delivery).toBe(300);
    expect(estimateDelivery(80, 50, policy, '12:00-14:00').fee).toBe(3);
  });
});
