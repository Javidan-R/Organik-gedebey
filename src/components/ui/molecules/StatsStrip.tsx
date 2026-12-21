'use client';
import { Package, CheckCircle2, Star, Users } from 'lucide-react';

/** Display only supplied measurements. No generated customers, trends or ratings. */
export function StatsStrip({ totalProducts, totalOrders, avgRating, activeSessions }: { totalProducts: number; totalOrders: number; avgRating?: number; activeSessions?: number }) {
  const stats = [
    { label: 'Kənd məhsulu', value: Number.isFinite(totalProducts) ? totalProducts : '—', icon: Package },
    { label: 'Tamamlanmış sifariş', value: Number.isFinite(totalOrders) ? totalOrders : '—', icon: CheckCircle2 },
    { label: 'Orta rəy qiyməti', value: avgRating && Number.isFinite(avgRating) ? `${avgRating.toFixed(1)} / 5` : 'Rəy yoxdur', icon: Star },
    ...(activeSessions !== undefined ? [{ label: 'Aktiv brauzer sessiyası', value: activeSessions, icon: Users }] : []),
  ];
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{stats.map(({ label, value, icon: Icon }) => <div key={label} className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 px-4 py-5 text-center"><Icon className="h-6 w-6 text-emerald-600"/><strong className="text-2xl font-black text-emerald-900">{value}</strong><span className="text-xs text-slate-500">{label}</span></div>)}</div>;
}
