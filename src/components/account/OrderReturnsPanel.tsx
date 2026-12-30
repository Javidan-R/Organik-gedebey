'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Undo2, Clock3, CheckCircle2, XCircle, Loader2, ChevronDown } from 'lucide-react';
import { requestJson } from '@/lib/api/client';
import {
  RETURN_REASONS,
  RETURN_STATUS_LABELS,
  formatRemaining,
  isReturnWindowOpen,
  pendingReturnQty,
  completedReturnQty,
  returnWindowRemainingMs,
  type ReturnStatus,
} from '@/lib/commerce/returns';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { RETURN_WINDOW_MS } from '@/lib/commerce/returns';

const WINDOW_HOURS = Math.round(RETURN_WINDOW_MS / 3_600_000);

type ReturnEntry = {
  id: string;
  orderItemId: string;
  qty: number;
  status: ReturnStatus;
  reason: string;
  createdAt: string;
};

type ReturnableOrder = {
  id: string;
  status: string;
  createdAt: string;
  deliveredAt?: string | null;
  items: { id: string; productName: string; variantName: string | null; qty: number; priceAtOrder: string; subtotal: string }[];
  returns?: ReturnEntry[];
};

const STATUS_STYLE: Record<ReturnStatus, string> = {
  REQUESTED: 'bg-amber-50 text-amber-800 border-amber-200',
  APPROVED: 'bg-sky-50 text-sky-800 border-sky-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-800 border-rose-200',
  CANCELLED: 'bg-slate-50 text-slate-500 border-slate-200',
};

function StatusIcon({ status }: { status: ReturnStatus }) {
  if (status === 'COMPLETED') return <CheckCircle2 size={13} />;
  if (status === 'REJECTED' || status === 'CANCELLED') return <XCircle size={13} />;
  return <Clock3 size={13} />;
}

/**
 * Trendyol tərzi geri qaytarma paneli — sifariş kartının
 * "Məhsullar və ödəniş" detalı daxilində göstərilir.
 * Yalnız DELIVERED sifarişlər, çatdırılmadan 2 saat ərzində.
 */
export function OrderReturnsPanel({ order }: { order: ReturnableOrder }) {
  const queryClient = useQueryClient();
  const returns = order.returns ?? [];
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState<string>(RETURN_REASONS[0]);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const remaining = returnWindowRemainingMs(order, now);
  const windowOpen = remaining !== null && remaining > 0;

  // Pəncərə saniyə-saniyə bitə bilər — hər 30s-də yenilə
  useEffect(() => {
    if (!windowOpen) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [windowOpen]);

  const itemReturns = useMemo(() => {
    const map = new Map<string, ReturnEntry[]>();
    for (const ret of returns) {
      const list = map.get(ret.orderItemId) ?? [];
      list.push(ret);
      map.set(ret.orderItemId, list);
    }
    return map;
  }, [returns]);

  if (order.status !== 'DELIVERED' && returns.length === 0) return null;

  async function submit(itemId: string) {
    setBusy(true);
    try {
      await requestJson(`/api/account/orders/${encodeURIComponent(order.id)}/returns`, {
        method: 'POST',
        body: { items: [{ orderItemId: itemId, qty, reason }] },
      });
      toast.success('Qaytarma sorğusu göndərildi');
      setOpenItem(null);
      await queryClient.invalidateQueries({ queryKey: ['account-orders'] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Sorğu göndərilmədi');
    } finally {
      setBusy(false);
    }
  }

  async function cancelReturn(returnId: string) {
    setBusy(true);
    try {
      await requestJson(`/api/account/returns/${encodeURIComponent(returnId)}`, { method: 'DELETE' });
      toast.success('Sorğu ləğv edildi');
      await queryClient.invalidateQueries({ queryKey: ['account-orders'] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Sorğu ləğv edilə bilmədi');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-900">
          <Undo2 size={14} /> Geri qaytarma
        </p>
        {windowOpen ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
            <Clock3 size={12} /> {formatRemaining(remaining!)} qalıb
          </span>
        ) : order.status === 'DELIVERED' ? (
          <span className="text-[11px] font-semibold text-slate-500">2 saatlıq müddət bitib</span>
        ) : null}
      </div>

      {windowOpen && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
          Hər məhsulu ayrıca qaytara bilərsiniz. Müddət çatdırılma anından {WINDOW_HOURS} saat davam edir.
        </p>
      )}

      <ul className="mt-2 space-y-2">
        {order.items.map(item => {
          const lineReturns = itemReturns.get(item.id) ?? [];
          const used = pendingReturnQty(lineReturns, item.id) + completedReturnQty(lineReturns, item.id);
          const left = item.qty - used;
          const canReturn = windowOpen && left > 0 && lineReturns.every(r => r.status !== 'REQUESTED');
          const isOpen = openItem === item.id;

          return (
            <li key={item.id} className="rounded-lg bg-white/80 px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700">
                  {item.productName}{item.variantName ? ` · ${item.variantName}` : ''}
                  <span className="ml-1 font-normal text-slate-400">({left}/{item.qty} qalıb)</span>
                </span>
                {lineReturns.map(ret => (
                  <span key={ret.id} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLE[ret.status]}`}>
                    <StatusIcon status={ret.status} />
                    {RETURN_STATUS_LABELS[ret.status] ?? ret.status} · {ret.qty} əd.
                    {ret.status === 'REQUESTED' && (
                      <button type="button" disabled={busy} onClick={() => void cancelReturn(ret.id)}
                        className="ml-0.5 underline underline-offset-2 disabled:opacity-50">ləğv</button>
                    )}
                  </span>
                ))}
                {canReturn && !isOpen && (
                  <button
                    type="button"
                    onClick={() => { setOpenItem(item.id); setQty(Math.min(1, left)); setReason(RETURN_REASONS[0]); }}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    <Undo2 size={12} /> Geri qaytar
                  </button>
                )}
              </div>

              {isOpen && (
                <div className="mt-2 space-y-2 border-t border-emerald-100 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">Miqdar:</span>
                    <div className="flex items-center gap-1">
                      <button type="button" disabled={busy || qty <= 1} onClick={() => setQty(q => Math.max(1, q - 1))}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-sm font-bold disabled:opacity-40">−</button>
                      <span className="w-8 text-center text-sm font-bold">{qty}</span>
                      <button type="button" disabled={busy || qty >= left} onClick={() => setQty(q => Math.min(left, q + 1))}
                        className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-sm font-bold disabled:opacity-40">+</button>
                    </div>
                    <span className="text-[11px] text-slate-500">≈ {analyticsMoney(Number(item.priceAtOrder) * qty)}</span>
                  </div>
                  <label className="block text-[11px] font-semibold text-slate-500">
                    Səbəb
                    <select value={reason} onChange={e => setReason(e.target.value)} disabled={busy}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800">
                      {RETURN_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </label>
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} onClick={() => void submit(item.id)}
                      className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                      {busy ? <Loader2 size={13} className="animate-spin" /> : <Undo2 size={13} />} Sorğunu göndər
                    </button>
                    <button type="button" disabled={busy} onClick={() => setOpenItem(null)}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600">
                      <ChevronDown size={13} className="rotate-180" /> Ləğv
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400">Sorğu mağaza tərəfindən təsdiqləndikdən sonra emal olunur.</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
