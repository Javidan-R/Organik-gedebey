'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { orderActionRequirements, type OrderStatusRequest } from '@/lib/commerce/admin-order-action';
import { fulfillmentSummary, isPickupOrder, orderActionLabel, orderStatusLabel, type OrderOverview } from '@/lib/commerce/order-view';
import { analyticsMoney } from '@/lib/analytics/contracts';
import './order-workspace.css';

export type OrderActionSelection = { orders: OrderOverview[]; status: string; expired?: boolean };

export function OrderActionDialog({ selection, submit, close }: {
  selection: OrderActionSelection;
  submit: (request: OrderStatusRequest) => Promise<void>;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState(selection.expired ? 'Müştəri ayrılmış təhvil vaxtında sifarişi götürməyib.' : '');
  const [confirmed, setConfirmed] = useState({ paymentReceived: false, refundCompleted: false, stockReturned: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { orders, status, expired } = selection;
  const requirements = orderActionRequirements(orders, status);
  const single = orders.length === 1 ? orders[0] : null;
  const labels = {
    paymentReceived: 'Təhvil zamanı ödəniş tam alınıb.',
    refundCompleted: 'Müştəriyə geri ödəniş faktiki edilib.',
    stockReturned: 'Kuryerdəki məhsullar mağazaya qaytarılıb.',
  };
  const flags = (Object.keys(labels) as (keyof typeof labels)[]).filter(flag => requirements[flag]);
  const valid = (!requirements.reason || Boolean(reason.trim())) && flags.every(flag => confirmed[flag]);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function save() {
    if (busy || !valid) return;
    setBusy(true); setError('');
    try {
      await submit({ status, ...(requirements.reason && { cancellationReason: reason.trim() }),
        ...(expired && { pickupStatus: 'EXPIRED' as const }),
        ...Object.fromEntries(flags.map(flag => [flag, true])),
        ...(status === 'REFUNDED' && confirmed.stockReturned && { stockReturned: true }),
      });
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Əməliyyat tamamlanmadı.');
    } finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="order-action-dialog" aria-labelledby="order-action-title" onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <header><div><p>{single ? single.orderNumber : `${orders.length} sifariş`}</p><h2 id="order-action-title">{expired ? 'Təhvil müddəti bitib' : orderActionLabel(status, Boolean(single && isPickupOrder(single)))}</h2></div>
        <button type="button" disabled={busy} onClick={close} aria-label="Bağla"><X size={20}/></button></header>
      {single && <div className="order-action-summary"><span>{orderStatusLabel(single.status, isPickupOrder(single))} → {orderStatusLabel(status, isPickupOrder(single))}</span>
        <strong>{analyticsMoney(single.total)}</strong><small>{fulfillmentSummary(single).label}</small></div>}
      {status === 'CONFIRMED' && <p>Uyğun məhsulların stoku sifarişə ayrılacaq.</p>}
      {status === 'CANCELLED' && <p>Sifariş ləğv ediləcək. Ayrılmış stok uçota qaytarılacaq.</p>}
      {expired && <p>Müştərinin təhvil vaxtı bitib. Rezervasiya bağlanacaq.</p>}
      {requirements.reason && <label className="order-action-field">Səbəb<textarea rows={3} maxLength={500} value={reason} required onChange={event => setReason(event.target.value)} disabled={busy}/><small>{reason.length}/500</small></label>}
      {flags.map(flag => <label className="order-action-check" key={flag}>
        <input type="checkbox" checked={confirmed[flag]} required disabled={busy}
          onChange={event => setConfirmed(current => ({ ...current, [flag]: event.target.checked }))}/>{labels[flag]}
      </label>)}
      {status === 'REFUNDED' && <label className="order-action-check">
        <input type="checkbox" checked={confirmed.stockReturned} disabled={busy} onChange={event => setConfirmed(current => ({ ...current, stockReturned: event.target.checked }))}/>
        Yenidən satışa yararlı məhsullar anbara qaytarılıb.
      </label>}
      {error && <p role="alert"  className="order-action-error">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>Geri</button>
        <button type="submit" disabled={busy || !valid} className="order-action-submit" data-cancel={status === 'CANCELLED' || status === 'REFUNDED'}>
          <CheckCircle2 size={17}/>{busy ? 'İcra olunur…' : 'Təsdiqlə'}
        </button></footer>
    </form>
  </dialog>;
}
