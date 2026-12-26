/** @jest-environment jsdom */
import { productDraftKey, readProductDraft, writeProductDraft, removeProductDraft } from '@/lib/commerce/product-editor-draft';
import type { Product } from '@/types/products';

test('product draft survives editor remount and isolates accounts', () => {
  const key = productDraftKey('admin-a', 'create');
  const product = { id: 'draft-id', name: 'Gədəbəy pendiri', variants: [{ id: 'v1', price: 4.5 }], images: [{ url: '/photo.webp' }], reviews: [{ id: 'private' }] } as unknown as Product;
  expect(writeProductDraft(key, product, 'stock')).toBe(true);
  const restored = readProductDraft(key);
  expect(restored?.product.name).toBe(product.name);
  expect(restored?.product.variants[0].price).toBe(4.5);
  expect(restored?.product.images).toEqual(product.images);
  expect(restored?.product.reviews).toEqual([]);
  expect(restored?.tab).toBe('stock');
  expect(readProductDraft(productDraftKey('admin-b', 'create'))).toBeNull();
  removeProductDraft(key);
  expect(readProductDraft(key)).toBeNull();
});
