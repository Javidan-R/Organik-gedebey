import { z } from 'zod';

/**
 * Sifariş qaytarma qaydaları — Trendyol tərzi, sətir (məhsul) bazlı.
 *
 * Pəncərə: sifariş DELIVERED olduqdan sonra 2 saat.
 * Hər order_items sətri ayrıca, qismən miqdarla qaytarıla bilər;
 * səbət sətirləri dəstəklənir (stok geri qaytarılmır — yalnız məhsul
 * variantları inventara qayıdır).
 */

export const RETURN_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 saat

export const RETURN_STATUSES = ['REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED'] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  REQUESTED: 'Sorğu gözləyir',
  APPROVED: 'Təsdiqləndi',
  REJECTED: 'Rədd edildi',
  COMPLETED: 'Tamamlandı',
  CANCELLED: 'Ləğv edildi',
};

/** Qaytarma pəncərəsinin son anı — çatdırılma vaxtından +2 saat. */
export function returnDeadline(order: { status: string; deliveredAt?: string | Date | null; createdAt?: string | Date | null }) {
  if (order.status !== 'DELIVERED') return null;
  const base = order.deliveredAt ?? order.createdAt;
  if (!base) return null;
  const ms = new Date(base).getTime();
  return Number.isFinite(ms) ? ms + RETURN_WINDOW_MS : null;
}

export function returnWindowRemainingMs(order: { status: string; deliveredAt?: string | Date | null; createdAt?: string | Date | null }, now = Date.now()) {
  const deadline = returnDeadline(order);
  return deadline === null ? null : deadline - now;
}

export function isReturnWindowOpen(order: { status: string; deliveredAt?: string | Date | null; createdAt?: string | Date | null }, now = Date.now()) {
  const remaining = returnWindowRemainingMs(order, now);
  return remaining !== null && remaining > 0;
}

/** Format: "1s 24d" / "58d" / "0d" qalıb */
export function formatRemaining(ms: number) {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}s ${String(minutes).padStart(2, '0')}d`;
  return `${minutes} dəq`;
}

/** Sətir üzrə artıq sorğu edilmiş (gözləyən/təsdiqlənmiş) miqdar */
export function pendingReturnQty(returns: { orderItemId: string; qty: number; status: string }[], orderItemId: string) {
  return returns
    .filter(r => r.orderItemId === orderItemId && (r.status === 'REQUESTED' || r.status === 'APPROVED'))
    .reduce((sum, r) => sum + r.qty, 0);
}

export function completedReturnQty(returns: { orderItemId: string; qty: number; status: string }[], orderItemId: string) {
  return returns
    .filter(r => r.orderItemId === orderItemId && r.status === 'COMPLETED')
    .reduce((sum, r) => sum + r.qty, 0);
}

export const RETURN_REASONS = [
  'Məhsul zədəlidir',
  'Yanlış məhsul göndərilib',
  'Vaxtında çatdırılmayıb',
  'Keyfiyyət problemi',
  'Digər səbəb',
] as const;

export const createReturnSchema = z.object({
  items: z.array(z.object({
    orderItemId: z.uuid(),
    qty: z.number().int().min(1).max(10_000),
    reason: z.string().trim().min(3, 'Səbəb yazın').max(500),
  })).min(1).max(50),
});

export const adminReturnActionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT', 'COMPLETE', 'CANCEL']),
  note: z.string().trim().max(500).optional(),
});

export const adminReturnListSchema = z.object({
  status: z.enum(RETURN_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});
