import { moneyMinor, minorDecimal, type CashLine } from '@/lib/commerce/cash-breakdown';
import { analyticsMoney } from '@/lib/analytics/contracts';

type Totals = { subtotal: string; discount: string; bonus: string; delivery: string; total: string; orderCount: number };
export function CashReconciliation({ totals, products, payments }: { totals: Totals; products: CashLine[]; payments: { type: string; amount: string }[] }) {
  const subtotal = moneyMinor(totals.subtotal);
  const net = subtotal - moneyMinor(totals.discount) - moneyMinor(totals.bonus);
  const cost = products.reduce((sum, row) => sum + moneyMinor(row.knownCost), 0n);
  const missing = products.reduce((sum, row) => sum + Number(row.unknownCostQuantity), 0);
  const paid = payments.reduce((sum, row) => sum + moneyMinor(row.amount), 0n);
  const expected = moneyMinor(totals.total);
  const money = (amount: bigint) => analyticsMoney(minorDecimal(amount));
  const figures = [
    { label: 'Məhsulların xalis satışı', value: money(net) },
    { label: 'Məlum satılan malın mayası', value: money(cost) },
    { label: 'Endirim və bonusdan sonra brüt fərq', value: missing ? '—' : money(net - cost) },
    { label: 'Ödəniş uçotunda cəm', value: money(paid) },
    { label: 'Sifariş məbləği ilə uçot fərqi', value: money(expected - paid) },
  ];
  return <section className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-5">
    <h3 className="font-bold text-slate-900">Kassa uzlaşdırması</h3>
    <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {figures.map(figure => <div key={figure.label} className="rounded-xl bg-white p-3"><dt className="text-xs text-slate-600">{figure.label}</dt><dd className="mt-1 break-words text-lg font-bold tabular-nums">{figure.value}</dd></div>)}
    </dl>
    {missing > 0 && <p className="mt-3 rounded-lg bg-amber-100 p-3 text-sm text-amber-950">{missing} satış vahidinin tarixçəsində maya dəyəri yoxdur.</p>}
    {expected !== paid && <p className="mt-3 text-sm text-amber-900">Ödəniş uçotunda fərq var. Seçilmiş sifarişlərin maliyyə qeydlərini yoxlayın.</p>}
  </section>;
}
