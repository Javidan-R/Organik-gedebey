import { analyticsMoney } from '@/lib/analytics/contracts';
import type { OrderMoney } from '@/lib/commerce/order-view';

export function OrderAmounts({ order, pickup }: { order: OrderMoney; pickup: boolean }) {
  const hasDiscount = Number(order.discountAmount) > 0;
  return (
    <dl className="space-y-2 rounded-ui-sm bg-ui-tint p-4 text-sm text-ui-ink">
      <div className="flex justify-between gap-3"><dt>Məhsul cəmi</dt><dd>{analyticsMoney(order.subtotal)}</dd></div>
      {hasDiscount && (
        <div className="flex justify-between gap-3 text-emerald-800"><dt>Endirim</dt><dd>−{analyticsMoney(order.discountAmount ?? 0)}</dd></div>
      )}
      {!pickup && (
        <div className="flex justify-between gap-3"><dt>Çatdırılma haqqı</dt><dd>{order.deliveryFee === null ? '—' : Number(order.deliveryFee) === 0 ? 'Pulsuz' : analyticsMoney(order.deliveryFee)}</dd></div>
      )}
      <div className="flex justify-between gap-3 border-t border-slate-200 pt-2 font-bold"><dt>Yekun məbləğ</dt><dd>{analyticsMoney(order.total)}</dd></div>
    </dl>
  );
}
