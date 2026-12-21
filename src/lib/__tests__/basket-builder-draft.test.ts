import { basketComposition } from '@/lib/commerce/basket-composition';
import { prepareCatalogBuilderDraft } from '@/lib/commerce/basket-builder-draft';
import type { Basket } from '@/types/basket';
import type { Product } from '@/types/products';

const product = {
  id: 'honey',
  name: 'Dağ balı',
  discountType: 'percentage',
  discountValue: 10,
  variants: [
    { id: 'small', name: '250 q', price: 10, stock: 8, isDefault: true },
    { id: 'large', name: '500 q', price: 20, stock: 4 },
  ],
} as Product;

const baseRow = { productId: 'honey', productVariantId: 'large', quantity: '1' };
const basket = {
  id: 'sovqat',
  name: 'Kənd sovqatı',
  variants: [
    { id: 'standard', variant: 'standard', price: 35, stock: 6 },
    { id: 'premium', variant: 'premium', price: 65, stock: 2 },
  ],
  products: [
    { ...baseRow, id: 'common' },
    { ...baseRow, id: 'standard-only', basketVariantId: 'standard', productVariantId: 'small' },
    { ...baseRow, id: 'premium-only', basketVariantId: 'premium', quantity: '3' },
  ],
} as unknown as Basket;

test('preserves the chosen basket and product variants and combines matching packs', () => {
  expect(prepareCatalogBuilderDraft(basket, [product], 'premium')).toMatchObject({
    baseBasketId: basket.id,
    items: [{ productId: 'honey', variantId: 'large', quantity: 4, stock: 4, unitPrice: 18 }],
  });
  expect(prepareCatalogBuilderDraft(basket, [product]).items.map(item => item.variantId))
    .toEqual(['large', 'small']);
});

test('rejects the whole draft when combined quantity exceeds stock', () => {
  const lowStock = { ...product, variants: product.variants?.map(pack => ({ ...pack, stock: 3 })) };
  expect(() => prepareCatalogBuilderDraft(basket, [lowStock], 'premium')).toThrow('miqdar stokda yoxdur');
});

test('rejects invalid basket variants, missing products and unavailable exact packs', () => {
  expect(() => prepareCatalogBuilderDraft(basket, [product], 'deleted')).toThrow('variantı tapılmadı');
  expect(() => prepareCatalogBuilderDraft(basket, [], 'standard')).toThrow('kataloqda əlçatan deyil');
  const missingLarge = { ...product, variants: product.variants?.filter(pack => pack.id === 'small') };
  expect(() => prepareCatalogBuilderDraft(basket, [missingLarge], 'standard')).toThrow('seçilən variant stokda yoxdur');
});

test('rejects invalid quantity and does not display unknown amounts as free', () => {
  const invalid = { ...basket, products: [{ ...basket.products![0], quantity: '0' }] };
  expect(() => prepareCatalogBuilderDraft(invalid, [product])).toThrow('miqdar düzgün təyin edilməyib');
  expect(basketComposition(invalid, 'standard', [product])).toEqual([]);

  expect(basketComposition(basket, 'premium', []).map(row => row.lineTotal)).toEqual([null, null]);
  expect(basketComposition(basket, 'premium', [product]).map(row => row.lineTotal)).toEqual([18, 54]);
});
