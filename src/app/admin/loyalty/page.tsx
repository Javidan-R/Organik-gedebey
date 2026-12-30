'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Gift, Wallet, RefreshCw, Search, ArrowRight } from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { BONUS_KIND_LABELS, formatBonus } from '@/lib/commerce/bonus';
import { RequirePermission } from '@/components/auth/Can';
type Report = { customers: { id: string; firstName: string; lastName: string; points: number | null; balance: number; active: boolean | null }[]; total: number; page: number; balances: { balance: string; debt: string; points: string }; totals: { kind: string; amount: string; count: number }[]; missing: { count: number; amount: string } };
const money = (value: number | string) => formatBonus(Number(value));
export default function LoyaltyPage() { return <RequirePermission permission="users:manage"><LoyaltyWorkspace/></RequirePermission>; }
function LoyaltyWorkspace() {
  const [search, setSearch] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ['admin-loyalty', submitted, page], queryFn: ({signal}) => adminFetch<Report>('/api/admin/loyalty?' + new URLSearchParams({ search: submitted, page: String(page) }), {signal}), staleTime: 15000 });
  const data = query.data;
  return <main className="mx-auto min-w-0 max-w-7xl space-y-4 p-3 sm:p-6">
    <header className="rounded-3xl bg-emerald-950 p-5 text-white sm:p-8"><div className="flex items-center gap-3"><Gift size={29}/><h1 className="text-2xl font-bold">Bonus və xal idarəetməsi</h1></div><p className="mt-2 text-sm text-emerald-100">Müştəri balansları və sifarişlərdən yaranan bonus öhdəlikləri.</p><button type="button" onClick={() => void query.refetch()} className="mt-4 flex min-h-11 items-center gap-2 rounded-xl bg-white/15 px-4 text-sm font-semibold"><RefreshCw size={17}/> Yenilə</button></header>
    {query.isPending && <p role="status">Hesabat yüklənir…</p>}{query.isError && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{query.error.message}</p>}
    {data && <><section className="grid grid-cols-2 gap-2 lg:grid-cols-4">{[['Müştəri bonus balansları', money(data.balances.balance)], ['Mənfi bonus qalığı', money(data.balances.debt)], ['Mövcud xallar', data.balances.points], ['Bonus gözləyən tamamlanmış sifarişlər', String(data.missing.count)]].map(([label,value]) => <div key={label} className="min-w-0 rounded-2xl border bg-white p-4"><small className="text-slate-600">{label}</small><strong className="mt-2 block break-words text-xl font-bold tabular-nums">{value}</strong></div>)}</section>
    {data.missing.count > 0 && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">{data.missing.count} tamamlanmış sifariş üçün {money(data.missing.amount)} bonus qeydi çatışmır.</p>}
    <section className="rounded-2xl border bg-white p-4"><h2 className="font-bold">Bonus əməliyyatları</h2><div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-5">{data.totals.map(row => <div key={row.kind} className="rounded-xl bg-slate-50 p-3"><small className="block text-slate-600">{BONUS_KIND_LABELS[row.kind] ?? row.kind}</small><strong className="block text-lg tabular-nums">{money(row.amount)}</strong><span className="text-xs">{row.count} əməliyyat</span></div>)}</div></section></>}
    <section className="rounded-2xl border bg-white p-3 sm:p-5"><h2 className="font-bold">Müştəri balansları</h2><form onSubmit={event => { event.preventDefault(); setSubmitted(search); setPage(1); }} className="mt-3 flex gap-2"><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Ad, email və ya telefon" className="min-w-0 flex-1 rounded-xl border p-3 text-base"/><button type="submit" className="flex min-h-11 items-center gap-2 rounded-xl bg-emerald-900 px-3 text-sm font-bold text-white"><Search size={17}/> Axtar</button></form>
    <div className="mt-4 grid gap-2 lg:grid-cols-2">{data?.customers.map(customer => <Link key={customer.id} href={`/admin/users/${customer.id}`} className="group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border p-3 hover:bg-emerald-50"><div className="min-w-0"><strong className="block break-words">{customer.firstName} {customer.lastName}</strong><span className="text-xs text-slate-500">{customer.points ?? 0} xal · {customer.active ? 'Aktiv' : 'Deaktiv'}</span></div><div className="flex items-center gap-2 text-emerald-900"><Wallet size={16}/><strong className="tabular-nums">{money(customer.balance)}</strong><ArrowRight size={16}/></div></Link>)}</div>
    {data?.customers.length === 0 && <p className="py-6 text-sm text-slate-500">Müştəri tapılmadı.</p>}{data && <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm"><button type="button" disabled={page <= 1} onClick={() => setPage(value => value - 1)} className="min-h-11 rounded-xl border px-3 disabled:opacity-40">Əvvəlki</button><span>{data.total} müştəri · {page}/{Math.max(1,Math.ceil(data.total/25))}</span><button type="button" disabled={page*25 >= data.total} onClick={() => setPage(value => value + 1)} className="min-h-11 rounded-xl border px-3 disabled:opacity-40">Növbəti</button></div>}</section>
  </main>;
}
