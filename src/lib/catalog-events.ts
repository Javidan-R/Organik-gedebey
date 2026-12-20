/** Same-tab and cross-tab notification; no product or user information is stored. */
export const CATALOG_EVENT = 'og:catalog-changed';
export const CATALOG_STORAGE_KEY = 'og-catalog-revision';
export function announceCatalogChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(CATALOG_EVENT));
  try { localStorage.setItem(CATALOG_STORAGE_KEY, `${Date.now()}-${Math.random()}`); } catch { /* storage may be unavailable */ }
}
