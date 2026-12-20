import type { ReactNode } from 'react';
export function KpiCard({ label, value, icon, description, color = '', valueClassName = '' }: {
  label: string; value: string | number; icon: ReactNode; description?: string; color?: string; valueClassName?: string;
}) {
  return <article className={`rounded-2xl border border-slate-200 bg-gradient-to-br p-5 shadow-sm ${color}`}>
    <div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-slate-600">{label}</p><span className="text-emerald-700">{icon}</span></div>
    <p className={`mt-2 text-2xl font-semibold tabular-nums ${valueClassName}`}>{value}</p>
    {description && <p className="mt-2 text-xs leading-5 text-slate-500">{description}</p>}
  </article>;
}
