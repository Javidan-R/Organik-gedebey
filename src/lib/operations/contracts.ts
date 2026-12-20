import { businessDayRange, isBusinessDate, roundMoney } from '../commerce/reporting';

export const OPEN_STAGES = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY'] as const;
export const STALE_MINUTES = 60;
export function bakuToday(now = new Date()): string {
  return new Date(now.getTime() + 4 * 3_600_000).toISOString().slice(0, 10);
}
export function shiftDate(date: string, days: number): string {
  if (!isBusinessDate(date)) throw new RangeError('Tarix düzgün deyil');
  return new Date(new Date(`${date}T12:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}
export function operationRange(from: string, to: string) {
  if (!isBusinessDate(from) || !isBusinessDate(to) || from > to) throw new RangeError('Başlanğıc və son tarix düzgün deyil');
  const { start } = businessDayRange(from);
  const { end } = businessDayRange(to);
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  if (days > 366) throw new RangeError('Maksimum hesabat dövrü 366 gündür');
  return { from, to, days, start, end, previousStart: new Date(start.getTime() - days * 86_400_000), previousEnd: start };
}
export function percentageChange(value: number, previous: number): number | null {
  return previous > 0 ? roundMoney((value - previous) / previous * 100) : null;
}
export const operationsMoney = (value: number | string) => new Intl.NumberFormat('az-AZ', { style: 'currency', currency: 'AZN', maximumFractionDigits: 2 }).format(Number(value) || 0);
export type OperationOrder = {
  id: string; orderNumber: string; customerName: string; customerPhone: string;
  status: string; paymentStatus: string; total: string; createdAt: string; updatedAt: string;
  pickupDate: string | null; courierId: string | null;
};
export function orderAge(order: Pick<OperationOrder, 'updatedAt' | 'createdAt'>, now = Date.now()): number {
  const time = new Date(order.updatedAt || order.createdAt).getTime();
  return Number.isFinite(time) ? Math.max(0, Math.floor((now - time) / 60_000)) : 0;
}
export function fillOperationDays(from: string, to: string, rows: { date: string; revenue: number; orders: number }[]) {
  const { days } = operationRange(from, to);
  const byDate = new Map(rows.map(row => [row.date, row]));
  return Array.from({ length: days }, (_, index) => {
    const date = shiftDate(from, index);
    return byDate.get(date) ?? { date, revenue: 0, orders: 0 };
  });
}
export type OperationsReport = {
  from: string; to: string; measuredAt: string;
  summary: { orders: number; delivered: number; cancelled: number; refunded: number; revenue: number; costOfGoods: number; expenses: number; profit: number; avgTicket: number; completion: number; unpaid: number; unpaidAmount: number; customers: number };
  previous: { orders: number; revenue: number; delivered: number };
  changes: { revenue: number | null; orders: number | null };
  stages: { status: string; count: number; total: number }[];
  daily: { date: string; revenue: number; orders: number }[];
  payments: { method: string; amount: number; count: number }[];
  products: { productId: string | null; name: string; quantity: number; revenue: number }[];
  workload: { open: number; stale: number; unassigned: number; unpaidDelivered: number; stages: { status: string; count: number }[]; attention: OperationOrder[] };
};
