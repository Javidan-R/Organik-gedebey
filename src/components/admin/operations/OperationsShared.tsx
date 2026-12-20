'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowDownRight, ArrowUpRight, CalendarDays, Check, Download, RefreshCw } from 'lucide-react';
import { bakuToday, operationsMoney, shiftDate } from '@/lib/operations/contracts';
import { csvCell, downloadBlob } from '@/lib/utils/download';
import './operations.css';

export function OperationsNav({ from, to }: { from?: string; to?: string }) {
  const path = usePathname();
  const query = from && to ? `?${new URLSearchParams({ from, to })}` : '';
  return <nav className="ops-nav" aria-label="İdarəetmə bölmələri">{[
    ['/admin/dashboard', 'İş masası'], ['/admin/analytics', 'Statistika'], ['/admin/summary/daily', 'Günlük hesabat'], ['/admin/orders', 'Sifarişlər'],
  ].map(([href, label]) => <Link key={href} href={href + (href.includes('daily') ? (to ? `?date=${to}` : '') : query)} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}</nav>;
}
export function OperationsRange({ from, to, onChange, busy, onRefresh, onExport }: {
  from: string; to: string; onChange: (from: string, to: string) => void;
  busy: boolean; onRefresh: () => void; onExport?: () => void;
}) {
  const today = bakuToday();
  return <div className="ops-range"><div className="ops-presets">{[['Bu gün', today, today], ['Dünən', shiftDate(today, -1), shiftDate(today, -1)], ['7 gün', shiftDate(today, -6), today], ['30 gün', shiftDate(today, -29), today]].map(([label, start, end]) => <button type="button" key={label} onClick={() => onChange(start, end)} aria-pressed={from === start && to === end}>{label}</button>)}</div><div className="ops-date-fields"><CalendarDays size={17} aria-hidden="true"/><label>Başlanğıc<input type="date" value={from} max={to} onChange={event => { if(event.target.value) onChange(event.target.value, to); }}/></label><span aria-hidden="true">—</span><label>Son tarix<input type="date" value={to} min={from} onChange={event => { if(event.target.value) onChange(from, event.target.value); }}/></label></div><button className="ops-button" type="button" onClick={onRefresh} disabled={busy} aria-label="Hesabatı yenilə"><RefreshCw size={16} className={busy ? 'animate-spin' : ''}/></button>{onExport && <button className="ops-button" type="button" onClick={onExport} disabled={busy}><Download size={16}/> CSV</button>}</div>;
}
export function Metric({ label, value, hint, change, previous, accent = false }: { label: string; value: string | number; hint: string; change?: number | null; previous?: string; accent?: boolean }) {
  return <article className={`ops-metric ${accent ? 'ops-metric-featured' : ''}`}><span className="ops-kicker">{label}</span><strong>{value}</strong><div>{change !== undefined && <span className={`ops-change ${change !== null && change < 0 ? 'is-down' : ''}`}>{change === null ? 'Müqayisə bazası yoxdur' : <>{change < 0 ? <ArrowDownRight size={14}/> : <ArrowUpRight size={14}/>} {Math.abs(change).toFixed(1)}%</>}</span>}<p>{hint}</p></div>{previous && <small>Əvvəlki dövr: {previous}</small>}</article>;
}
export function ProgressLine({ label, value, total, href, note }: { label: string; value: number; total: number; href?: string; note?: string }) {
  const width = total ? Math.min(100, value / total * 100) : 0;
  const content = <><span>{label}<small>{note}</small></span><b>{value}</b><i aria-hidden="true"><em style={{ width: `${width}%` }}/></i></>;
  return href ? <Link className="ops-progress" href={href}>{content}</Link> : <div className="ops-progress">{content}</div>;
}
export function ReportStatus({ fetching, error, measuredAt }: { fetching: boolean; error: boolean; measuredAt?: string }) {
  return <span className={`ops-sync ${error ? 'has-error' : ''}`} role="status"><i/>{error ? 'Məlumat yenilənmədi' : fetching ? 'Yenilənir…' : measuredAt ? `Yeniləndi · ${new Date(measuredAt).toLocaleTimeString('az-AZ', { timeZone: 'Asia/Baku', hour: '2-digit', minute: '2-digit' })}` : 'Hesabat hazırlanır…'}</span>;
}
export function ChecklistRow({ label, count, href }: { label: string; count: number; href: string }) {
  return <Link className={`ops-check ${count === 0 ? 'is-complete' : ''}`} href={href}><span>{count === 0 ? <Check size={16}/> : count}</span><strong>{label}</strong><small>{count === 0 ? 'Tamamdır' : 'Bax →'}</small></Link>;
}
export function exportOperations(from: string, to: string, rows: unknown[][]) {
  downloadBlob(new Blob(['\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `yaylaq-hesabat-${from}-${to}.csv`);
}
export { operationsMoney };
