/** @jest-environment jsdom */
import { restoreCart, restorePersistedStore, type PersistedStore } from '@/lib/store/persistence';
import { createStoreStorage } from '@/lib/store/storage';
import { useApp } from '@/lib/store';
import { sanitizeStoreData } from '@/lib/security/storeSecurity';
import type { Product } from '@/types/products';

const productId = 'b0000000-0000-4000-8000-000000000001';
const variantId = 'b0000000-0000-4000-8000-000000000002';
const createdAt = '2026-12-01T00:00:00.000Z';
const product: Product = {
  id: productId, slug: 'bal', name: 'Dağ balı', description: '', categoryId: productId,
  basePrice: 5, stock: 5, quantityStep: 1, tags: [], soldCount: 0,
  archived: false, isOrganic: true, isFeatured: false, isNewArrival: false, isSeasonal: false, createdAt,
  images: [], variants: [{ id: variantId, name: '500q', price: 5, stock: 5, grade: 'A', batchDate: createdAt, createdAt }],
};

test('recovers valid legacy items and combines duplicate packs within quantity limits', () => {
  expect(restoreCart([
    { productId, variantId, qty: 75 },
    { productId, variantId, quantity: 30 },
    { productId: 'broken', qty: 1 },
    { productId, variantId: 'default', quantity: 2 },
    null,
  ])).toEqual([
    { productId, variantId, qty: 100 },
    { productId, variantId: undefined, qty: 2 },
  ]);
});

test('persisted state accepts only public data and removes nested credentials', () => {
  const restored = restorePersistedStore({
    cart: [{ productId, variantId, qty: 1 }],
    products: [{ ...product, variants: [{ ...product.variants[0], password: 'private' }] }],
    favorites: [productId, productId, null],
    storefrontConfig: { storeName: 'Yaylaq', trustBadges: null, customAnalyticsCode: 'injected', password: 'private' },
    orders: [{ private: true }],
    addToCart: 'invalid',
  }, { storeName: 'Yaylaq', trustBadges: [] });
  expect(restored.cart).toHaveLength(1);
  expect(restored.favorites).toEqual([productId]);
  expect(restored.storefrontConfig).toEqual({ storeName: 'Yaylaq' });
  expect(restored).not.toHaveProperty('orders');
  expect(restored).not.toHaveProperty('addToCart');
  expect(restored.products[0].variants[0]).not.toHaveProperty('password');
  expect(sanitizeStoreData({ rows: [{ nested: [{ token: 'private', name: 'Bal' }] }] })).toEqual({ rows: [{ nested: [{ name: 'Bal' }] }] });
});

test('unchanged persisted snapshot is only serialized and written once', () => {
  const storage = createStoreStorage<PersistedStore>();
  const write = jest.spyOn(Storage.prototype, 'setItem');
  const state: PersistedStore = { cart: [], products: [], favorites: [], storefrontConfig: {} };
  try {
    storage.setItem('test-cart-storage', { state, version: 4 });
    storage.setItem('test-cart-storage', { state, version: 4 });
    expect(write.mock.calls.filter(([key]) => key === 'test-cart-storage')).toHaveLength(1);
    storage.setItem('test-cart-storage', { state: { ...state, favorites: [productId] }, version: 4 });
    expect(write.mock.calls.filter(([key]) => key === 'test-cart-storage')).toHaveLength(2);
  } finally {
    write.mockRestore();
    storage.removeItem('test-cart-storage');
  }
});

test('rehydration cannot replace actions and retains a valid cart beside corrupt data', async () => {
  const previous = useApp.getState();
  const previousStorage = localStorage.getItem('yaylaq-store-v2');
  try {
    localStorage.setItem('yaylaq-store-v2', JSON.stringify({
      version: 3,
      state: { cart: [{ productId, variantId: 'default', quantity: 2 }, { qty: -1 }],
        products: [product], addToCart: null, _hasHydrated: false, orders: [{ id: 'untrusted' }] },
    }));
    await useApp.persist.rehydrate();
    const state = useApp.getState();
    expect(state._hasHydrated).toBe(true);
    expect(state.cart).toEqual([{ productId, variantId, qty: 2 }]);
    expect(typeof state.addToCart).toBe('function');
    expect(state.orders).not.toContainEqual({ id: 'untrusted' });
    expect(state.cartTotal()).toBe(10);

    useApp.getState().upsertProducts([{ ...product, variants: [{ ...product.variants[0], stock: 0 }] }]);
    useApp.getState().updateCartItemQty(productId, variantId, 1);
    expect(useApp.getState().cart).toEqual([{ productId, variantId, qty: 1 }]);
    useApp.getState().removeCartItem(productId, variantId);
    expect(useApp.getState().cart).toEqual([]);
  } finally {
    useApp.setState(previous, true);
    if (previousStorage === null) localStorage.removeItem('yaylaq-store-v2');
    else localStorage.setItem('yaylaq-store-v2', previousStorage);
  }
});

test('catalog bootstrap deduplicates callers and recovers after a failed request', async () => {
  const previous = useApp.getState();
  const originalFetch = globalThis.fetch;
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  const fetch = jest.fn()
    .mockResolvedValueOnce({ ok: false, status: 400, headers: new Headers(), json: async () => ({ error: 'Müvəqqəti cavab' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), json: async () => ({ products: [product], categories: [], pagination: { page: 1, hasMore: false, totalPages: 1 } }) });
  Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: fetch });
  try {
    useApp.setState({ products: [] });
    const first = useApp.getState().fetchInitialData();
    const second = useApp.getState().fetchInitialData();
    expect(first).toBe(second);
    await first;
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    await useApp.getState().fetchInitialData();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(useApp.getState().products.some(item => item.id === productId)).toBe(true);
  } finally {
    Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: originalFetch });
    useApp.setState(previous, true);
    warn.mockRestore();
    error.mockRestore();
  }
});

test('catalog synchronization publishes products and categories in one state update', () => {
  const previous = useApp.getState();
  useApp.setState({ products: [], categories: [] });
  const listener = jest.fn();
  const unsubscribe = useApp.subscribe(listener);
  const category = { id: productId, name: 'Bal', slug: 'bal', archived: false };
  try {
    useApp.getState().syncCatalog({ products: [product], categories: [category], mode: 'replace' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(useApp.getState().products).toHaveLength(1);
    expect(useApp.getState().categories).toHaveLength(1);
    useApp.getState().syncCatalog({ products: [product], categories: [category], mode: 'replace' });
    expect(listener).toHaveBeenCalledTimes(1);
  } finally {
    unsubscribe();
    useApp.setState(previous, true);
  }
});

test('basket store preserves unavailable lines, rejects duplicate overflow and skips unchanged refresh', () => {
  const { useBasketStore } = jest.requireActual<typeof import('@/stores/basketStore')>('@/stores/basketStore');
  const previous = useBasketStore.getState();
  const item = { basketId: 'basket', variantId: 'pack', basketName: 'Səbət', variantName: 'Standart', stock: 2, price: 0.1, contents: [], extras: [], image: '/placeholder.jpg' };
  try {
    useBasketStore.getState().clearAll();
    expect(useBasketStore.getState().addItem({ ...item, quantity: 2 })).toBe(2);
    expect(useBasketStore.getState().addItem(item)).toBe(0);
    expect(useBasketStore.getState().totalPrice()).toBe(0.2);
    useBasketStore.getState().refreshCatalogItems([]);
    const unavailable = useBasketStore.getState().items;
    useBasketStore.getState().refreshCatalogItems([]);
    expect(useBasketStore.getState().items).toBe(unavailable);
    useBasketStore.getState().incrementItem(item.basketId, item.variantId);
    expect(useBasketStore.getState().items[0].quantity).toBe(2);
    useBasketStore.getState().decrementItem(item.basketId, item.variantId);
    expect(useBasketStore.getState().items[0].quantity).toBe(1);
  } finally {
    useBasketStore.setState(previous, true);
  }
});

test('a delayed catalog snapshot cannot overwrite newer variant stock', () => {
  const previous = useApp.getState();
  try {
    const newer = { ...product, updatedAt: '2026-12-02T00:00:00.000Z', stock: 1,
      variants: [{ ...product.variants[0], stock: 1, updatedAt: '2026-12-03T00:00:00.000Z' }] };
    useApp.getState().setProducts([newer]);
    useApp.getState().upsertProducts([{ ...product, updatedAt: '2026-12-02T00:00:00.000Z',
      variants: [{ ...product.variants[0], updatedAt: '2026-12-02T00:00:00.000Z' }] }]);
    expect(useApp.getState().getProductStock(productId, variantId)).toBe(1);
  } finally {
    useApp.setState(previous, true);
  }
});
