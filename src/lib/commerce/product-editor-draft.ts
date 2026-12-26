import type { Product, TabKey } from '@/types/products';

const PREFIX = 'yaylaq:admin:product-draft:v1:';
const tabs: readonly TabKey[] = ['basic', 'stock', 'media', 'labels', 'discount', 'benefits', 'tips', 'reviews', 'settings'];
export type ProductEditorDraft = { product: Product; tab: TabKey; savedAt: number };

export function productDraftKey(userId: string, identity: string) {
  return PREFIX + encodeURIComponent(userId) + ':' + encodeURIComponent(identity);
}

export function readProductDraft(key: string): ProductEditorDraft | null {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (!data || typeof data.savedAt !== 'number' || Date.now() - data.savedAt > 24 * 60 * 60_000 ||
      !data.product || typeof data.product.id !== 'string' || typeof data.product.name !== 'string' ||
      !Array.isArray(data.product.variants) || !tabs.includes(data.tab)) return null;
    return data;
  } catch { return null; }
}

export function writeProductDraft(key: string, product: Product, tab: TabKey): boolean {
  try {
    // Customer reviews are not part of the editor draft.
    sessionStorage.setItem(key, JSON.stringify({ product: { ...product, reviews: [] }, tab, savedAt: Date.now() }));
    return true;
  } catch { return false; }
}

export function removeProductDraft(key: string) {
  try { sessionStorage.removeItem(key); } catch { /* browser storage unavailable */ }
}
