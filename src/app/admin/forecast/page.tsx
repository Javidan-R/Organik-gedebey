'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, Boxes, PackageSearch, TrendingDown, TrendingUp } from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { forecastFromDaily } from '@/lib/forecast';

const ResponsiveContainer = dynamic(async () => ({ default: (await import('recharts')).ResponsiveContainer }), { ssr: false });
const BarChart = dynamic(async () => ({ default: (await import('recharts')).BarChart }), { ssr: false });
const Bar = dynamic(async () => ({ default: (await import('recharts')).Bar }), { ssr: false });
const LineChart = dynamic(async () => ({ default: (await import('recharts')).LineChart }), { ssr: false });
const Line = dynamic(async () => ({ default: (await import('recharts')).Line }), { ssr: false });
const XAxis = dynamic(async () => ({ default: (await import('recharts')).XAxis }), { ssr: false });
const YAxis = dynamic(async () => ({ default: (await import('recharts')).YAxis }), { ssr: false });
const CartesianGrid = dynamic(async () => ({ default: (await import('recharts')).CartesianGrid }), { ssr: false });
const Tooltip = dynamic(async () => ({ default: (await import('recharts')).Tooltip }), { ssr: false });

type ForecastProduct = {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  onHand: number;
  daily: number[];
};
type ForecastResponse = { days: string[]; historyDays: number; products: ForecastProduct[] };

const money = (value: number) => value.toLocaleString('az-AZ', { maximumFractionDigits: 1 });

export default function ForecastPage() {
  const [alpha, setAlpha] = useState(0.35);
  const [lead, setLead] = useState(3);
  const [onlyRisk, setOnlyRisk] = useState(false);

  const query = useQuery({
    queryKey: ['admin-forecast'],
    queryFn: ({ signal }) => adminFetch<ForecastResponse>('/api/admin/forecast', { signal, cache: 'no-store' }),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });

  const rows = useMemo(() => (query.data?.products ?? []).map(product => ({
    product,
    forecast: forecastFromDaily(product.daily, product.onHand, {
      alpha, leadTimeDays: lead, name: product.name, productId: product.id,
    }),
  })), [query.data, alpha, lead]);

  const sellThrough = useMemo(() => rows
    .map(row => ({ ...row.forecast, name: row.product.name, image: row.product.image }))
    .sort((a, b) => b.sellThrough - a.sellThrough), [rows]);
  const atRisk = rows.filter(row => row.forecast.recommendedPO > 0 || row.forecast.daysOfCover <= 3);
  const visible = onlyRisk ? atRisk : rows;

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Əməliyyat proqnozu</p>
          <h1 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl">Satış proqnozu və yenidən sifariş</h1>
          <p className="mt-1 text-sm text-slate-500">
            Son {query.data?.historyDays ?? 30} günün real sifarişlərindən — mövsümi hamarlama + təhlükəsizlik stoku.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            Hamarlama
            <input type="number" min={0.05} max={0.95} step={0.05} value={alpha}
              onChange={event => setAlpha(Math.min(0.95, Math.max(0.05, Number(event.target.value) || 0.35)))}
              className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-sm" />
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            Çatdırılma (gün)
            <input type="number" min={1} max={14} value={lead}
              onChange={event => setLead(Math.min(14, Math.max(1, Number(event.target.value) || 3)))}
              className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-sm" />
          </label>
        </div>
      </header>

      {query.isError && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Proqnoz yüklənmədi. <button className="font-bold underline" onClick={() => void query.refetch()}>Yenidən cəhd et</button>
        </div>
      )}

      {/* KPI kartları */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'İzlənən məhsul', value: rows.length, icon: Boxes, tone: 'text-sky-700 bg-sky-50' },
          { label: 'Risk altında', value: atRisk.length, icon: AlertTriangle, tone: 'text-amber-700 bg-amber-50' },
          { label: 'Tövsiyə olunan PO', value: rows.reduce((sum, row) => sum + row.forecast.recommendedPO, 0), icon: PackageSearch, tone: 'text-emerald-700 bg-emerald-50' },
          { label: '30g satış həcmi', value: rows.reduce((sum, row) => sum + row.forecast.sold, 0), icon: TrendingUp, tone: 'text-violet-700 bg-violet-50' },
        ].map(card => (
          <article key={card.label} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className={`grid h-11 w-11 place-items-center rounded-xl ${card.tone}`}><card.icon className="h-5 w-5" /></span>
            <div className="min-w-0">
              <strong className="block text-xl font-black tabular-nums text-slate-900">{money(card.value)}</strong>
              <span className="text-xs font-semibold text-slate-500">{card.label}</span>
            </div>
          </article>
        ))}
      </section>

      {/* Sell-through qrafiki */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <header className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900">Sell-through — stok dövriyyəsi</h2>
            <p className="text-xs text-slate-500">Son 30 günün satışı ÷ cari stok · Top 10</p>
          </div>
        </header>
        <div className="h-64">
          {query.isPending ? <div className="grid h-full place-items-center text-sm text-slate-400">Yüklənir…</div> : (
            <ResponsiveContainer>
              <BarChart data={sellThrough.slice(0, 10)} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" tickFormatter={value => `${value}%`} fontSize={11} />
                <YAxis type="category" dataKey="name" width={140} fontSize={11} tick={{ fill: '#475569' }} />
                <Tooltip formatter={(value) => `${Number(value ?? 0)}%`} labelFormatter={label => String(label)} />
                <Bar dataKey="sellThrough" name="Sell-through" fill="#059669" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Proqnoz cədvəli */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="font-bold text-slate-900">Məhsul üzrə proqnoz</h2>
            <p className="text-xs text-slate-500">ROP = gündəlik tələbat × çatdırılma + təhlükəsizlik stoku (z·σ·√lead)</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <input type="checkbox" checked={onlyRisk} onChange={event => setOnlyRisk(event.target.checked)} className="h-4 w-4 accent-emerald-700" />
            Yalnız risk altında olanlar
          </label>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-sm">
            <thead className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Məhsul</th>
                <th className="px-3 py-3 text-right">Stok</th>
                <th className="px-3 py-3 text-right">Günlük tələbat</th>
                <th className="px-3 py-3 text-right">ROP</th>
                <th className="px-3 py-3 text-right">Dövr (gün)</th>
                <th className="px-3 py-3 text-right">Satılıb (30g)</th>
                <th className="px-3 py-3 text-right">Tövsiyə PO</th>
                <th className="px-5 py-3 text-right">Vəziyyət</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {query.isPending && <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-400">Məlumat hazırlanır…</td></tr>}
              {!query.isPending && visible.length === 0 && (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-slate-400">{onlyRisk ? 'Risk altında məhsul yoxdur.' : 'Məhsul tapılmadı.'}</td></tr>
              )}
              {visible.map(({ product, forecast }) => {
                const risk = forecast.recommendedPO > 0 ? 'critical' : forecast.daysOfCover <= 3 ? 'warning' : 'ok';
                return (
                  <tr key={product.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3">
                      <Link href={`/admin/products/${product.id}`} className="flex items-center gap-3 font-semibold text-slate-800 hover:text-emerald-800">
                        {product.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.image} alt="" className="h-9 w-9 rounded-lg border border-slate-200 object-cover" />
                        ) : (
                          <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-50 text-emerald-700"><PackageSearch className="h-4 w-4" /></span>
                        )}
                        <span className="max-w-[220px] truncate">{product.name}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{money(forecast.onHand)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{forecast.demandPerDay}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-500">{forecast.reorderPoint}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{forecast.daysOfCover} gün</td>
                    <td className="px-3 py-3 text-right tabular-nums">{money(forecast.sold)}</td>
                    <td className={`px-3 py-3 text-right font-bold tabular-nums ${forecast.recommendedPO > 0 ? 'text-emerald-700' : 'text-slate-400'}`}>{forecast.recommendedPO || '—'}</td>
                    <td className="px-5 py-3 text-right">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        risk === 'critical' ? 'bg-red-100 text-red-800' : risk === 'warning' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {risk === 'critical' ? <TrendingDown className="h-3 w-3" /> : risk === 'warning' ? <AlertTriangle className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
                        {risk === 'critical' ? 'Kritik' : risk === 'warning' ? 'Diqqət' : 'Normal'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <footer className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>Mənbə: DELIVERED daxil satış statuslu sifariş sətirləri · stok: bütün variantların cəmi</span>
          <Link href="/admin/inventory" className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline">
            Anbarı aç <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </section>
    </main>
  );
}
