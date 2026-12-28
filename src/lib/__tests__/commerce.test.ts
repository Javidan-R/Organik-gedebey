import { homeSceneIds } from '@/data/home-scenes';
import { settingsPatchSchema } from '@/lib/settings/contracts';
import { matchesRegion, productRegions, regionById } from '../commerce/regions';
import { applyCatalogFilters, catalogCategoryHref, catalogFiltersFromUrl, filterCatalog } from '../commerce/catalog-filters';
import { suggestBasketProducts } from '../commerce/basket-suggestions';
import { collectCatalogPages, progressiveCatalogStaleTime } from '../data/catalog-client';
import { finalPrice, isDiscountActive, productDisplayPrice, calculateDeliveryFee } from '../calc';
import { applyProductFilter } from '../filter';
import { useBasketStore } from '@/stores/basketStore';
import type { Product } from '@/types/products';

const at = new Date('2026-11-04T12:00:00Z');
const product = (fields: object) => ({ id: 'p', name: 'Bal', price: 10, discountType: 'PERCENTAGE', discountValue: 20, ...fields } as Product);

test('discount boundaries work independently and invalid dates fail closed', () => {
  expect(isDiscountActive(product({ discountStart: '2027-01-01' }), at)).toBe(false);
  expect(isDiscountActive(product({ discountEnd: '2026-01-01' }), at)).toBe(false);
  expect(isDiscountActive(product({ discountEnd: 'invalid' }), at)).toBe(false);
  expect(isDiscountActive(product({ discountStart: '2026-01-01' }), at)).toBe(true);
  expect(productDisplayPrice(product({ discountEnd: '2026-01-01' }), at)).toBe(10);
});
test('discounts cannot create negative prices or expired promotions', () => {
  expect(finalPrice(10, 'PERCENTAGE', 150)).toBe(0);
  expect(finalPrice(10, 'FIXED', -5)).toBe(10);
  expect(applyProductFilter([product({ discountEnd: '2020-01-01' })], { onlyDiscounted: true })).toEqual([]);
});
test('delivery matches checkout boundary in cents', () => {
  expect(calculateDeliveryFee(0)).toBe(0);
  expect(calculateDeliveryFee(50)).toBe(3);
  expect(calculateDeliveryFee(50.01)).toBe(0);
});
test('basket quantities stay integral and within stock across repeated additions', () => {
  useBasketStore.getState().clearAll();
  const item = { basketId: 'b', variantId: 'v', basketName: 'Səbət', variantName: 'Kiçik', price: 10, stock: 2, contents: [], extras: [], image: '/placeholder.jpg' };
  const store = useBasketStore.getState();
  store.addItem(item); store.addItem(item); store.addItem(item);
  expect(useBasketStore.getState().items[0].quantity).toBe(2);
  store.updateQuantity('b', 'v', NaN);
  store.updateQuantity('b', 'v', 1.5);
  expect(useBasketStore.getState().items[0].quantity).toBe(2);
  store.clearAll(); store.addItem({ ...item, stock: 0 });
  expect(useBasketStore.getState().items).toEqual([]);
});


test('atlas category links find products beyond the home preview', async () => {
  const categoryId = 'category & selection';
  const href = new URL(catalogCategoryHref(categoryId), 'https://example.test');
  const filters = catalogFiltersFromUrl(href.searchParams);
  const earlier = Array.from({ length: 100 }, (_, index) => product({ id: String(index), categoryId: 'other' }));
  const match = product({ id: 'next-page', categoryId });
  const catalog = await collectCatalogPages(async page => ({
    products: page === 1 ? earlier : [match],
    categories: [],
    pagination: { page, hasMore: page === 1 },
  }), true);
  expect(filterCatalog(earlier.slice(0, 24), filters)).toEqual([]);
  expect(filterCatalog(catalog.products, filters)).toEqual([match]);
});


test('the regional guide resolves catalogue origins written as local landmarks', () => {
  expect(matchesRegion('Xınalıq', 'quba-qusar')).toBe(true);
  expect(matchesRegion('Oğuz, Salavat', 'qebele-oguz')).toBe(true);
  expect(matchesRegion('Şahbuz', 'qebele-oguz')).toBe(false);
});

test('managed regions match multi-word origin aliases without mixing other regions', () => {
  const registry = productRegions([
    { id: 'region-sample', name: 'Aşağı Çaykənd', note: '', match: ['Yuxarı Çaykənd'] },
  ]);
  expect(regionById('region-sample', registry)?.name).toBe('Aşağı Çaykənd');
  expect(matchesRegion('Daşkəsən, Yuxarı Çaykənd', 'region-sample', registry)).toBe(true);
  expect(matchesRegion('Aşağı Çaykənd', 'region-sample', registry)).toBe(true);
  expect(matchesRegion('Çaykənd', 'region-sample', registry)).toBe(false);
  expect(matchesRegion('Şamaxı, Mədrəsə', 'shamakhi', registry)).toBe(true);
});

test('all fourteen hero scenes accept independent admin overrides', () => {
  const heroSlides = homeSceneIds.map(id => ({ id, label: id, regionId: 'region-sample' }));
  expect(heroSlides).toHaveLength(14);
  expect(settingsPatchSchema.safeParse({
    heroSlides,
    productRegions: [{ id: 'region-sample', name: 'Çaykənd', note: '', match: ['Yuxarı Çaykənd'] }],
  }).success).toBe(true);
  expect(settingsPatchSchema.safeParse({ heroSlides: [...heroSlides, { id: 'too-many' }] }).success).toBe(false);
});

test('catalog URL edits preserve the selected region and unrelated parameters', () => {
  const query = new URLSearchParams('region=sheki&utm_source=home&q=bal');
  applyCatalogFilters(query, { ...catalogFiltersFromUrl(query), searchTerm: 'dağ balı ', sortKey: 'price_asc' });
  expect(catalogFiltersFromUrl(query).searchTerm).toBe('dağ balı ');
  expect(query.get('region')).toBe('sheki');
  expect(query.get('utm_source')).toBe('home');
  expect(query.get('sort')).toBe('price_asc');
});

test('a malformed follow-up page fails instead of marking a partial catalog complete', async () => {
  const preview = { products: [{ id: 'first' }], categories: [], pagination: { page: 1, hasMore: true } };
  const publish = jest.fn();
  await expect(collectCatalogPages(
    async page => page === 1 ? preview : { products: [], categories: [] },
    true,
    publish,
  )).rejects.toThrow('səhifələnməsi');
  expect(publish).toHaveBeenCalledWith(preview);
});

test('budget suggestions use available packs and fill within exact cents', () => {
  const item = (id: string, price: number) => product({
    id, discountType: null,
    variants: [{ id: id + '-default', price, stock: 0, isDefault: true }, { id: id + '-live', price, stock: 2 }],
  });
  const result = suggestBasketProducts([item('existing', 0.1), item('a', 0.2), item('b', 0.1), item('c', 1)], new Set(['existing']), 30, 2);
  expect(result.map(({ variant, priceCents }) => [variant.id, priceCents])).toEqual([['b-live', 10], ['a-live', 20]]);
});

test('low stock filters reflect the selected saleable pack rather than stock across other variants', () => {
  const item = product({ createdAt: at.toISOString(), variants: [
    { id: 'small', price: 3, stock: 1, isDefault: true },
    { id: 'large', price: 8, stock: 90 },
  ] });
  expect(filterCatalog([item], catalogFiltersFromUrl(new URLSearchParams('stock=low_stock')), at)).toEqual([item]);
});

test('a partial catalog cache must revalidate when the customer returns', () => {
  expect(progressiveCatalogStaleTime({ page: 1, hasMore: true })).toBe(0);
  expect(progressiveCatalogStaleTime({ page: 2, hasMore: false })).toBeGreaterThan(0);
});

test('an invalid first response must not look like an empty catalog', async () => {
  await expect(collectCatalogPages(async () => ({ products: [], categories: [] }), true))
    .rejects.toThrow('ilk səhifəsi');
});

test('home table and must-try links apply their catalogue filters and can be cleared', () => {
  const breakfast = product({ id: 'milk', name: 'KƏND SÜDÜ' });
  const tagged = product({ id: 'tea', name: 'Çay', tags: ['breakfast'] });
  const featured = product({ id: 'featured', name: 'Ət', isFeatured: true });
  const unrelated = product({ id: 'other', name: 'Kartof' });
  const rows = [breakfast, tagged, featured, unrelated];
  const query = new URLSearchParams({ tag: 'səhər yeməyi' });
  expect(filterCatalog(rows, catalogFiltersFromUrl(query)).map(row => row.id)).toEqual(['milk', 'tea']);
  query.set('tag', 'mustTry');
  expect(filterCatalog(rows, catalogFiltersFromUrl(query)).map(row => row.id)).toEqual(['featured']);
  applyCatalogFilters(query, { ...catalogFiltersFromUrl(query), tag: undefined });
  expect(query.has('tag')).toBe(false);
});
