'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Wallet, Gift, RefreshCw } from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { BONUS_KIND_LABELS, formatBonus } from '@/lib/commerce/bonus';
type LoyaltyReport = { profile: { points: number | null; balance: number }; totals: { kind: string; amount: string; count: number }[]; history: { id: string; kind: string; amount: number; balanceAfter: number; pointsSpent: number | null; note: string | null; orderId: string | null; createdAt: string }[] };
export function CustomerLoyaltyPanel({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const query = useQuery({ queryKey: ['admin-customer-loyalty', userId], queryFn: ({signal}) => adminFetch<LoyaltyReport>(`/api/admin/users/${userId}/loyalty`, {signal}), enabled: open });
  const data = query.data;
  return <section className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-4 sm:p-6">
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex min-h-12 w-full items-center justify-between gap-2 text-left"><span className="flex items-center gap-2 font-bold text-emerald-950"><Gift size={20}/> Müştərinin bonus uçotu</span><span className="text-sm text-emerald-800">{open ? 'Bağla' : 'Göstər'}</span></button>
    {open && <div className="mt-3 grid gap-3">{query.isPending && <p role="status">Yüklənir…</p>}{query.isError && <p role="alert" className="text-red-800">{query.error.message}</p>}
    {data && <><div className="grid grid-cols-2 gap-2"><div className="rounded-xl bg-emerald-950 p-4 text-white"><Wallet size={20}/><small className="mt-2 block">Bonus balansı</small><strong className="block text-2xl tabular-nums">{formatBonus(data.profile.balance)}</strong></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><Gift size={20}/><small className="mt-2 block">Mövcud xal</small><strong className="block text-2xl tabular-nums">{data.profile.points ?? 0}</strong></div></div>
    <div className="grid grid-cols-2 gap-2">{data.totals.map(row => <div key={row.kind} className="rounded-xl bg-slate-50 p-3"><small className="block text-slate-600">{BONUS_KIND_LABELS[row.kind] ?? row.kind}</small><strong className="block tabular-nums">{formatBonus(Number(row.amount))}</strong><span className="text-xs text-slate-500">{row.count} əməliyyat</span></div>)}</div>
    <div className="flex flex-wrap gap-2"><label className="grid flex-1 gap-1 text-sm">Əməliyyat növü<select value={filter} onChange={e => setFilter(e.target.value)} className="min-h-11 rounded-xl border px-2"><option value="all">Hamısı</option>{Object.entries(BONUS_KIND_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label><button type="button" onClick={() => void query.refetch()} className="self-end min-h-11 rounded-xl border px-3" aria-label="Hesabatı yenilə"><RefreshCw size={18}/></button></div>
    <ul className="divide-y divide-slate-100">{data.history.filter(row => filter === 'all' || row.kind === filter).map(row => <li key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 py-3 text-sm"><div className="min-w-0"><strong>{BONUS_KIND_LABELS[row.kind] ?? row.kind}</strong><p className="break-words text-xs text-slate-600">{row.note}</p><time className="text-xs text-slate-500">{new Date(row.createdAt).toLocaleString('az-AZ',{timeZone:'Asia/Baku'})}</time>{row.orderId && <Link href={`/admin/orders/${row.orderId}`} className="block text-xs text-emerald-800 underline">Sifarişə bax</Link>}</div><div className="text-right"><strong className={row.amount < 0 ? 'text-red-800' : 'text-emerald-800'}>{formatBonus(row.amount)}</strong><p className="text-xs">Qalıq {formatBonus(row.balanceAfter)}</p>{!!row.pointsSpent && <p className="text-xs">−{row.pointsSpent} xal</p>}</div></li>)}</ul>
    {!data.history.some(row => filter === 'all' || row.kind === filter) && <p className="text-sm text-slate-500">Uyğun əməliyyat yoxdur.</p>}
    </>}</div>}
  </section>;
}
