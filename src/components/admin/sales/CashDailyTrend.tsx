'use client';

import { useMemo, useState } from 'react';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { moneyMinor, minorDecimal } from '@/lib/commerce/cash-breakdown';

export type CashDay = { day: string; orderCount: number; subtotal: string; total: string; discount: string; bonus: string };

export function CashDailyTrend({ daily }: { daily: CashDay[] }) {
  const [limit, setLimit] = useState(14);
  const summary = useMemo(() => {
    const total = daily.reduce((sum, day) => sum + moneyMinor(day.total), 0n);
    const best = daily.reduce<CashDay | null>((max, day) => !max || moneyMinor(day.total) > moneyMinor(max.total) ? day : max, null);
    return { total, best, average: daily.length ? total / BigInt(daily.length) : 0n };
  }, [daily]);
  if (!daily.length) return <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Bu dövrdə gündəlik satış qeydi yoxdur.</p>;
  return <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
    <h3 className="font-bold text-slate-900">Günlük satış dinamikası</h3>
    <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      <div className="rounded-xl bg-emerald-50 p-3"><dt className="text-xs text-emerald-900">Satış olan günlər</dt><dd className="font-bold">{daily.length}</dd></div>
      <div className="rounded-xl bg-emerald-50 p-3"><dt className="text-xs text-emerald-900">Aktiv gün üzrə orta</dt><dd className="font-bold">{analyticsMoney(minorDecimal(summary.average))}</dd></div>
      <div className="col-span-2 rounded-xl bg-emerald-50 p-3 sm:col-span-1"><dt className="text-xs text-emerald-900">Ən yüksək dövriyyə</dt><dd className="font-bold">{analyticsMoney(summary.best?.total ?? '0')}</dd><span className="text-xs">{summary.best?.day}</span></div>
    </dl>
    <ol className="mt-4 space-y-3">
      {daily.slice(-limit).reverse().map(day => <li key={day.day} className="rounded-xl border border-slate-100 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><time dateTime={day.day} className="font-semibold">{day.day}</time><strong className="tabular-nums">{analyticsMoney(day.total)}</strong></div>
        <progress className="mt-2 h-2 w-full accent-emerald-700" max={Math.max(1, Number(summary.best?.total ?? 0))} value={Math.max(0, Number(day.total))} aria-label={`${day.day} dövriyyə`} />
        <p className="mt-1 text-xs text-slate-600">{day.orderCount} sifariş · Endirim və bonus {analyticsMoney(minorDecimal(moneyMinor(day.discount) + moneyMinor(day.bonus)))}</p>
      </li>)}
    </ol>
    {daily.length > limit && <button type="button" onClick={() => setLimit(value => value + 30)} className="mt-3 min-h-11 w-full rounded-xl border border-emerald-200 text-sm font-semibold text-emerald-900">Daha çox gün göstər</button>}
  </section>;
}
