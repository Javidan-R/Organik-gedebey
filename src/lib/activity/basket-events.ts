'use client';
import { requestJson } from '@/lib/api/client';
/** Analytics failure must never interrupt a real shopping action. */
export function recordBasketEvent(id: string, eventType: 'view' | 'click' | 'add_to_cart') {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return;
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
  void requestJson(`/api/baskets/${id}/track`, { method: 'POST', body: { eventType }, keepalive: true }).catch(() => undefined);
}
