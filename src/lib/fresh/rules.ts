import { CommerceError } from '../commerce/errors';
export const FRESH_LABELS: Record<string, string> = {
  AWAITING_PAYMENT: 'Ödəniş gözləyir', CONFIRMED: 'Sizin üçün ayrılıb', READY: 'Təhvilə hazırdır',
  FULFILLED: 'Təhvil verildi', CANCELLED: 'Ləğv edildi', EXPIRED: 'Müddət bitdi',
  REFUND_PENDING: 'Geri ödəniş gözləyir', REFUNDED: 'Haqq qaytarıldı',
};
export function reservationQuote(price: number, percent: number, quantity: number) {
  if (!Number.isFinite(price) || price <= 0 || price > 100000 || !Number.isFinite(percent) || percent <= 0 || percent > 100
    || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new CommerceError('Qiymət, faiz və ya miqdar düzgün deyil');
  const unitCents = Math.round(price * 100);
  const feeCents = Math.floor((unitCents * Math.round(percent * 100) * quantity + 5000) / 10000);
  if (feeCents < 1) throw new CommerceError('Ayırma haqqı ən azı 0.01 ₼ olmalıdır');
  return { unitPrice: (unitCents / 100).toFixed(2), feeTotal: (feeCents / 100).toFixed(2), feeCents };
}
export function effectiveStatus(row: { status: string; expiresAt: Date | string }, now = new Date()) {
  return row.status === 'AWAITING_PAYMENT' && new Date(row.expiresAt) <= now ? 'EXPIRED' : row.status;
}
export function committedQuantity(rows: Array<{ status: string; expiresAt: Date | string; quantity: number }>, now = new Date()) {
  return rows.reduce((sum, row) => sum + (['AWAITING_PAYMENT', 'CONFIRMED', 'READY', 'FULFILLED'].includes(effectiveStatus(row, now)) ? row.quantity : 0), 0);
}
export function cancelReservationStatus(status: string) {
  if (status === 'AWAITING_PAYMENT') return 'CANCELLED';
  if (['CONFIRMED', 'READY'].includes(status)) return 'REFUND_PENDING';
  if (['CANCELLED', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED'].includes(status)) return status;
  throw new CommerceError('Təhvil verilmiş ayırmanı ləğv etmək olmaz', 409);
}
