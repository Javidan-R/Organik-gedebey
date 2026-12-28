'use client';

import { availableOrderActions, isPickupOrder, orderActionLabel, orderStatusLabel, type OrderOverview } from '@/lib/commerce/order-view';

const colors: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  CONFIRMED: 'bg-blue-100 text-blue-800 border-blue-200',
  PREPARING: 'bg-purple-100 text-purple-800 border-purple-200',
  READY_FOR_DELIVERY: 'bg-teal-100 text-teal-800 border-teal-200',
  OUT_FOR_DELIVERY: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  DELIVERED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CANCELLED: 'bg-red-100 text-red-800 border-red-200',
  REFUNDED: 'bg-orange-100 text-orange-800 border-orange-200',
};

export function OrderStatusSelect({ order, disabled, busy, onSelect, className = '' }: {
  order: OrderOverview; disabled?: boolean; busy?: boolean; onSelect: (status: string) => void; className?: string;
}) {
  const pickup = isPickupOrder(order);
  const actions = availableOrderActions(order);
  return <select value={order.status} disabled={disabled || !actions.length} aria-busy={busy || undefined}
    aria-label={`${order.orderNumber} statusu`} onChange={event => onSelect(event.target.value)}
    className={`min-h-11 max-w-full min-w-0 rounded-xl border px-3 text-xs font-semibold ${colors[order.status] ?? 'bg-slate-100 text-slate-700 border-slate-200'} ${className}`}>
    <option value={order.status}>{order.pickupStatus === 'EXPIRED' ? 'Təhvil müddəti bitib' : orderStatusLabel(order.status, pickup)}</option>
    {actions.map(status => <option key={status} value={status}>{orderActionLabel(status, pickup)}</option>)}
  </select>;
}
