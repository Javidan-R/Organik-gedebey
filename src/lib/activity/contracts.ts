/** Active visitors are observed anonymous browser sessions, never estimated people. */
export const ACTIVE_WINDOW_SECONDS = 90;
export const HEARTBEAT_MS = 30_000;
export const CONFIRMED_ORDER_STATUSES = ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;
export type ActivityScope = 'storefront' | 'baskets' | 'cart';
export type ActivitySummary = { activeSessions: number; confirmedOrders24h: number; deliveredTotal: number; activeWindowSeconds: number; measuredAt: string; scope: ActivityScope; path?: string };
export function activityScope(pathname: string): ActivityScope {
  if (pathname === '/cart') return 'cart';
  if (pathname === '/baskets' || pathname.startsWith('/baskets/')) return 'baskets';
  return 'storefront';
}
export function validActivityPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 220 || /[?#\\\u0000-\u001f]/.test(value)) return null;
  try { decodeURIComponent(value); } catch { return null; }
  if (['/', '/products', '/categories', '/fresh-today', '/baskets', '/baskets/build', '/cart', '/about-us'].includes(value)) return value;
  return /^\/(products|baskets|categories)\/[^/\s]+$/.test(value) ? value : null;
}
export function safeCount(value: unknown): number {
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : 0;
}

/** Aggregate and per-page measurements must never overwrite each other. */
export function activityQueryKey(scope: ActivityScope, path?: string) {
  return path ? ['storefront-activity', scope, path] as const : ['storefront-activity', scope] as const;
}
