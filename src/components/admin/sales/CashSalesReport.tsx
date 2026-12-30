'use client';

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Download, ReceiptText, RefreshCw } from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { bakuToday } from '@/lib/operations/contracts';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { CashDailyTrend, type CashDay } from './CashDailyTrend';
import { CashReconciliation } from './CashReconciliation';
import { CashProductGroups } from './CashProductGroups';
import { useAdminAuth } from '@/hooks/useAdminAuth';

type Report = {
  totals: { orderCount: number; subtotal: string; discount: string; bonus: string; delivery: string; total: string };
  daily: CashDay[];
  payments: { type: string; amount: string }[];
  products: {
    productId: string | null; variantId: string | null; productName: string; variantName: string | null;
    unit: string | null; quantity: string; revenue: string; orders: number; knownCost: string; unknownCostQuantity: string;
    physical: { quantity: number; unit: string } | null;
  }[];
};

const quantity = (value: number | string) => Number(value).toLocaleString('az-AZ', { maximumFractionDigits: 3 });

export function CashSalesReport() {
  const { user } = useAdminAuth();
  const enabled = ['ADMIN', 'SUPERADMIN', 'MANAGER'].includes(user?.role ?? '');
  const [from, setFrom] = useState(bakuToday);
  const [to, setTo] = useState(bakuToday);
  const [scope, setScope] = useState<'all' | 'pos'>('pos');
  const [expanded, setExpanded] = useState(true);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'revenue' | 'quantity' | 'name'> ('revenue');
  const valid = from <= to && Date.parse(to) - Date.parse(from) <= 366 * 86_400_000;
  const query = useQuery({
    queryKey: ['sales-report', from, to, scope],
    queryFn: ({ signal }) => adminFetch<Report>('/api/admin/sales/report?' + new URLSearchParams({ from, to, scope }), { signal }),
    enabled: enabled && expanded && valid,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
  const report = query.data;
  const rows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('az');
    return (report?.products ?? []).filter(row => `${row.productName} ${row.variantName ?? ''}`.toLocaleLowerCase('az').includes(term)).sort((a, b) => sort === 'name' ? a.productName.localeCompare(b.productName, 'az') : Number(b[sort]) - Number(a[sort]));
  }, [report, search, sort]);
  if (!enabled) return null;
  function exportCsv() {
    if (!report) return;
    const quote = (value: unknown) => {
      const text = String(value ?? '');
      return '"' + (/^[=+@-]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"';
    };
    const rows = [
      ['Məhsul', 'Variant', 'Satış vahidi', 'Miqdar', 'Fiziki miqdar', 'Məbləğ', 'Məlum maya', 'Mayası məlum olmayan vahidlər'],
      ...report.products.map(row => [row.productName, row.variantName, row.unit, row.quantity, row.physical ? `${row.physical.quantity} ${row.physical.unit}` : '', row.revenue, row.knownCost, row.unknownCostQuantity]),
      ['Ümumi alver', '', '', '', '', report.totals.total],
    ];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(row => row.map(quote).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = `kassa-${from}-${to}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5">
      <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} className="flex min-h-12 w-full flex-wrap items-center justify-between gap-2 text-left">
        <span className="flex items-center gap-2 font-bold text-emerald-950"><ReceiptText size={21} /> Kassa və məhsul üzrə satış hesabatı</span>
        <span className="text-sm font-semibold text-emerald-700">{expanded ? 'Bağla' : 'Hesabatı aç'}</span>
      </button>
      {expanded && <div className="mt-4 grid gap-4">
        <div className="flex flex-wrap gap-2" aria-label="Sürətli dövr seçimi">
          {[['Bu gün', 0], ['Son 7 gün', 6], ['Son 30 gün', 29]].map(([label, days]) => <button key={label} type="button" className="min-h-11 rounded-xl border border-emerald-200 px-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-50" onClick={() => { const today = bakuToday(); const start = new Date(`${today}T00:00:00Z`); start.setUTCDate(start.getUTCDate() - Number(days)); setFrom(start.toISOString().slice(0, 10)); setTo(today); }}>{label}</button>)}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="grid min-w-0 gap-1 text-sm font-semibold"><span className="flex items-center gap-1"><CalendarDays size={15}/> Başlanğıc</span><input type="date" value={from} onChange={event => setFrom(event.target.value)} className="min-h-11 min-w-0 rounded-xl border p-2" /></label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">Son tarix<input type="date" value={to} onChange={event => setTo(event.target.value)} className="min-h-11 min-w-0 rounded-xl border p-2" /></label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">Satış kanalı<select value={scope} onChange={e => setScope(e.target.value as 'all' | 'pos')} className="min-h-11 rounded-xl border p-2"><option value="pos">Mağaza kassası</option><option value="all">Bütün ödənilmiş satışlar</option></select></label>
        </div>
        {!valid && <p role="alert" className="text-sm text-red-800">Tarix aralığını yoxlayın.</p>}
        {query.isError && <p role="alert" className="text-sm text-red-800">{query.error.message}</p>}
        {report ? <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[['Kassa cəmi', analyticsMoney(report.totals.total)], ['Məhsul satışları', analyticsMoney(report.totals.subtotal)], ['Endirim / bonus', analyticsMoney(Number(report.totals.discount) + Number(report.totals.bonus))], ['Sifariş sayı', String(report.totals.orderCount)]].map(([label, value]) =>
              <div key={label} className="min-w-0 rounded-xl bg-emerald-50 p-3"><small className="text-emerald-800">{label}</small><strong className="block break-words text-lg text-emerald-950">{value}</strong></div>)}
          </div>
          <p className="text-sm text-slate-600">Çatdırılma haqqı {analyticsMoney(report.totals.delivery)} · {report.payments.map(row => `${({ cash: 'Nağd', pos: 'Kart/POS', bank: 'Bank', wallet: 'Pul kisəsi' } as Record<string,string>)[row.type] ?? row.type}: ${analyticsMoney(row.amount)}`).join(' · ')}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching} className="flex min-h-11 items-center gap-2 rounded-xl border px-3 text-sm"><RefreshCw size={16}/> Yenilə</button>
            <button type="button" onClick={exportCsv} className="flex min-h-11 items-center gap-2 rounded-xl bg-emerald-900 px-3 text-sm font-semibold text-white"><Download size={16}/> CSV çıxar</button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <label className="grid gap-1 text-sm font-semibold">Məhsul axtar<input className="min-h-11 rounded-xl border px-3" value={search} onChange={e => setSearch(e.target.value)} placeholder="Məhsul və ya variant" /></label>
            <label className="grid gap-1 text-sm font-semibold">Sıralama<select className="min-h-11 rounded-xl border px-3" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="revenue">Dövriyyə üzrə</option><option value="quantity">Satış vahidi üzrə</option><option value="name">Məhsul adı</option></select></label>
          </div>
          <CashDailyTrend daily={report.daily ?? []} />
          <CashReconciliation totals={report.totals} products={report.products} payments={report.payments} />
          <CashProductGroups lines={rows} />
          <p className="text-sm text-slate-600">{rows.length} / {report.products.length} məhsul variantı</p>
          <div className="grid gap-2">
            {rows.map((row, index) => <div key={`${row.productId}-${row.variantId}-${index}`} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-xl border p-3">
              <div className="min-w-0"><strong className="block break-words text-sm">{row.productName}</strong>{row.variantName && <p className="break-words text-xs text-slate-600">{row.variantName}</p>}<p className="mt-1 text-xs text-emerald-800">{quantity(row.quantity)} satış vahidi{row.physical ? ` · ${quantity(row.physical.quantity)} ${row.physical.unit}` : row.unit ? ` · ${row.unit}` : ''}</p></div>
              <div className="text-right"><strong className="text-sm tabular-nums">{analyticsMoney(row.revenue)}</strong><p className="text-xs text-slate-500">{row.orders} sifariş</p></div>
              <div className="col-span-2 grid gap-2 rounded-lg bg-slate-50 p-2 text-xs sm:grid-cols-3">
                <div><span className="block text-slate-500">Vahid üzrə orta satış</span><strong>{analyticsMoney(Number(row.revenue) / Math.max(1, Number(row.quantity)))}</strong></div>
                <div><span className="block text-slate-500">Maya dəyəri</span><strong>{Number(row.unknownCostQuantity) > 0 ? 'Qismən məlum' : analyticsMoney(row.knownCost)}</strong></div>
                <div><span className="block text-slate-500">Endirimdən əvvəl brüt fərq</span><strong>{Number(row.unknownCostQuantity) > 0 ? '—' : analyticsMoney(Number(row.revenue) - Number(row.knownCost))}</strong></div>
                <div className="sm:col-span-3"><span>Dövriyyə payı {Number(report.totals.subtotal) > 0 ? (100 * Number(row.revenue) / Number(report.totals.subtotal)).toFixed(1) : '0'}%</span><progress className="block h-2 w-full accent-emerald-700" max={Math.max(1, Number(report.totals.subtotal))} value={Number(row.revenue)} /></div>
              </div>
            </div>)}
            {!rows.length && <p className="text-sm text-slate-600">Seçilmiş filtr üzrə satış tapılmadı.</p>}
          </div>
        </> : valid && !query.isError && <p role="status" className="text-sm">Hesabat yüklənir…</p>}
      </div>}
    </section>
  );
}
