import { matchesCheckoutIntent, type CheckoutIntent } from '@/lib/commerce/checkout-intent';

const VARIANT_A = '11111111-1111-4111-8111-111111111111';
const VARIANT_B = '22222222-2222-4222-8222-222222222222';
const PRODUCT = '33333333-3333-4333-8333-333333333333';
const BASKET = '44444444-4444-4444-8444-444444444444';
const BVARIANT = '55555555-5555-4555-8555-555555555555';

const baseIntent: CheckoutIntent = {
  customerName: 'Test User',
  customerPhone: '+994501234567',
  customerEmail: null,
  paymentMethod: 'CASH_ON_DELIVERY',
  deliveryMethod: 'delivery',
  items: [{ type: 'product', productId: PRODUCT, variantId: VARIANT_A, qty: 2 }],
};

const existingOrder = (items: unknown[], overrides: Record<string, unknown> = {}) => ({
  userId: 'user-1',
  customerName: 'Test User',
  customerPhone: '+994501234567',
  customerEmail: null,
  customerNotes: null,
  paymentMethod: 'CASH_ON_DELIVERY',
  deliveryAddressText: ' ünvan ',
  deliveryDate: null,
  deliveryTimeSlot: null,
  pickupDate: null,
  pickupTime: null,
  pickupSlotId: null,
  items,
  ...overrides,
});

describe('matchesCheckoutIntent', () => {
  it('matches identical product lines', () => {
    const order = existingOrder([{ productId: PRODUCT, variantId: VARIANT_A, qty: 2 }], { userId: 'user-1' });
    expect(matchesCheckoutIntent(order, { ...baseIntent }, 'user-1', ' ünvan ')).toBe(true);
  });

  it('matches a "default" variant request against the resolved variant', () => {
    const order = existingOrder([{ productId: PRODUCT, variantId: VARIANT_B, qty: 2 }]);
    const intent: CheckoutIntent = { ...baseIntent, items: [{ type: 'product', productId: PRODUCT, variantId: 'default', qty: 2 }] };
    expect(matchesCheckoutIntent(order, intent, 'user-1', ' ünvan ')).toBe(true);
  });

  it('rejects when quantities differ', () => {
    const order = existingOrder([{ productId: PRODUCT, variantId: VARIANT_A, qty: 3 }]);
    expect(matchesCheckoutIntent(order, baseIntent, 'user-1', ' ünvan ')).toBe(false);
  });

  it('rejects extra stored lines', () => {
    const order = existingOrder([
      { productId: PRODUCT, variantId: VARIANT_A, qty: 2 },
      { productId: '66666666-6666-4666-8666-666666666666', variantId: VARIANT_B, qty: 1 },
    ]);
    expect(matchesCheckoutIntent(order, baseIntent, 'user-1', ' ünvan ')).toBe(false);
  });

  it('matches catalog basket lines and wildcard basket variants', () => {
    const order = existingOrder([{ basketId: BASKET, basketVariantId: BVARIANT, qty: 1 }]);
    const intent: CheckoutIntent = {
      ...baseIntent,
      items: [{ type: 'basket', basketId: BASKET, basketVariantId: null, qty: 1 }],
    };
    expect(matchesCheckoutIntent(order, intent, 'user-1', ' ünvan ')).toBe(true);
  });

  it('does not let a wildcard steal another product\'s variant', () => {
    const OTHER = '77777777-7777-4777-8777-777777777777';
    const order = existingOrder([
      { productId: PRODUCT, variantId: VARIANT_A, qty: 2 },
      { productId: OTHER, variantId: VARIANT_B, qty: 5 },
    ]);
    const intent: CheckoutIntent = {
      ...baseIntent,
      items: [
        { type: 'product', productId: PRODUCT, variantId: 'default', qty: 2 },
        { type: 'product', productId: OTHER, variantId: 'default', qty: 5 },
      ],
    };
    expect(matchesCheckoutIntent(order, intent, 'user-1', ' ünvan ')).toBe(true);
  });
});
