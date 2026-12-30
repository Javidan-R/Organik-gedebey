'use client';

import { useMemo } from 'react';
import { groupCashLines, minorDecimal, type CashLine } from '@/lib/commerce/cash-breakdown';
import { analyticsMoney } from '@/lib/analytics/contracts';

export function CashProductGroups({ lines }: { lines: (CashLine & { variantName?: string | null })[] }) {
  const groups = useMemo(() => groupCashLines(lines), [lines]);
  if (!groups.length) return null;
  return (
    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 sm:p-5">
      <h3 className="text-base font-bold text-emerald-950">Məhsullar üzrə ümumi nəticə</h3>
      <p className="mt-1 text-xs text-slate-600">Eyni məhsulun bütün görünən variantları bir yerdə hesablanır.</p>
      <div className="mt-3 grid gap-2 lg:grid-cols-2">
        {groups.map(group => (
          <details open key={group.key} className="min-w-0 rounded-xl border border-emerald-100 bg-white p-3">
            <summary className="cursor-pointer select-none text-sm font-bold text-emerald-950">
              <span className="break-words">{group.name}</span>
              <span className="block text-lg tabular-nums">{analyticsMoney(minorDecimal(group.revenue))}</span>
            </summary>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {group.quantities.map(row => <span key={row.unit} className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-900">{row.quantity.toLocaleString('az-AZ', { maximumFractionDigits: 3 })} {row.unit}</span>)}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div><dt className="text-slate-500">Məlum maya</dt><dd className="font-semibold">{analyticsMoney(minorDecimal(group.cost))}</dd></div>
              <div><dt className="text-slate-500">Brüt fərq</dt><dd className="font-semibold">{group.unknown ? '—' : analyticsMoney(minorDecimal(group.revenue - group.cost))}</dd></div>
            </dl>
            <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
              {group.lines.map((line, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-3 text-sm">
                <div className="min-w-0"><p className="break-words font-semibold text-slate-900">{line.variantName || line.unit || 'Standart variant'}</p><p className="text-xs text-slate-600">{line.quantity} satış vahidi{line.physical && ` · ${line.physical.quantity.toLocaleString('az-AZ')} ${line.physical.unit}`}</p></div>
                <strong className="tabular-nums text-emerald-900">{analyticsMoney(line.revenue)}</strong>
                <div className="col-span-2 text-xs text-slate-600">Maya {Number(line.unknownCostQuantity) > 0 ? 'qismən məlum' : analyticsMoney(line.knownCost)}</div>
              </div>)}
            </div>
            {!!group.unknown && <p className="mt-2 text-xs text-amber-800">{group.unknown} satış vahidinin mayası məlum deyil.</p>}
          </details>
        ))}
      </div>
    </section>
  );
}
