import { ACCOUNT_OFFER_LIMIT, buildAccountOffers } from '@/lib/commerce/account-offers';
import type { Product, Variant } from '@/types/products';

const at = new Date('2026-12-18T12:00:00+04:00');
const createdAt = at.toISOString();
const pack = (id: string, price: number, stock = 10): Variant => ({
  id, name: id, price, stock, grade: 'A', batchDate: createdAt, createdAt,
});
const product = (id: string, fields: Partial<Product> = {}): Product => ({
  id, slug: id, name: id, description: '', categoryId: 'category', basePrice: 10, stock: 10,
  quantityStep: 1, tags: [], soldCount: 0, archived: false, isOrganic: false, isFeatured: false,
  isNewArrival: false, isSeasonal: false, createdAt, images: [], variants: [pack('small', 10)], ...fields,
});

test('uses the saved variant price and keeps expired and unavailable campaigns out', () => {
  const discount = { discountType: 'percentage', discountValue: 15 } as const;
  const result = buildAccountOffers([
    product('saved', { ...discount, variants: [pack('small', 10), pack('large', 24)] }),
    product('history'),
    product('expired', { ...discount, discountEnd: '2026-12-17T12:00:00+04:00' }),
    product('future', { ...discount, discountStart: '2026-12-19T12:00:00+04:00' }),
    product('unavailable', { ...discount, variants: [pack('small', 10, 0)] }),
    product('hidden', { ...discount, archived: true }),
    product('ordinary'),
  ], new Map([['saved', 'large']]), new Set(['history']), at);
  expect(result.map(offer => offer.id)).toEqual(['saved', 'history']);
  expect(result[0]).toMatchObject({ price: 20.4, regularPrice: 24, href: '/products/saved?variant=large', saved: true, discounted: true });
  expect(result[1]).toMatchObject({ purchased: true, discounted: false });
});

test('preserves room for discounts and repeat purchases in a long wishlist', () => {
  const favorites = Array.from({ length: 20 }, (_, index) => product(`favorite-${index}`));
  const result = buildAccountOffers([
    ...favorites,
    product('discount', { discountType: 'fixed', discountValue: 1 }),
    product('repeat'),
  ], new Map(favorites.map(({ id }) => [id, null])), new Set(['repeat']), at);
  expect(result).toHaveLength(ACCOUNT_OFFER_LIMIT);
  expect(result).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'discount', discounted: true }),
    expect.objectContaining({ id: 'repeat', purchased: true }),
  ]));
});

test('a new customer can discover featured products without displaying an invented discount', () => {
  const featured = product('featured', { isFeatured: true, discountType: 'fixed', discountValue: 2, discountEnd: '2026-12-17' });
  const [offer] = buildAccountOffers([featured], new Map(), new Set(), at);
  expect(offer).toMatchObject({ featured: true, discounted: false, price: 10, regularPrice: 10 });
});
