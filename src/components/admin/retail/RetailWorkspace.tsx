'use client';
import { RetailSalesBreakdown } from "./Reports";
import { CashSalesReport } from '@/components/admin/sales/CashSalesReport';
import Link from 'next/link';

import { useDeferredValue, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Download, BookOpen, Search, Wallet, PackagePlus, ShoppingCart, Trash2, Receipt, Boxes, PiggyBank, BarChart3, BellRing, ClipboardList } from 'lucide-react';
import { adminFetch } from '@/lib/fetch-admin';
import { bakuToday, operationRange, shiftDate } from '@/lib/operations/contracts';
import { expenseCategories, kindLabels, type Kind } from '@/lib/retail/contracts';
import { RetailAudit } from './RetailAudit';
import { EntryEditor, type Send } from './EntryEditor';
import { Alerts, Budget, Metrics, StockTable, Summary } from './Reports';

// Recharts yalnız "statistics" tabında lazımdır — ayrıca chunk yüklənir.
const Statistics = dynamic(
  () => import('./RetailStatistics').then(module => module.Statistics),
  {
    ssr: false,
    loading: () => <p className="retail-empty">Qrafiklər yüklənir…</p>,
  }
);
import { entryCategory, exportLedger } from './export';
import { formatMoney, formatPercent, formatQuantity, type Entry, type Ledger } from './types';
import { WhatsAppShareButton } from '@/components/admin/WhatsAppShareButton';
import { retailSummaryWhatsappText } from '@/lib/whatsapp-share';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';

const endpoint = '/api/admin/retail';
const tabMeta: Record<Tab, { label: string; icon: typeof Wallet }> = {
  summary: { label: 'Yekun', icon: Wallet },
  receipt: { label: 'Mal qəbulu', icon: PackagePlus },
  sale: { label: 'Satış', icon: ShoppingCart },
  damage: { label: 'Xarab / itki', icon: Trash2 },
  expense: { label: 'Xərclər', icon: Receipt },
  stock: { label: 'Stok', icon: Boxes },
  budget: { label: 'Büdcə', icon: PiggyBank },
  statistics: { label: 'Qrafiklər', icon: BarChart3 },
  alerts: { label: 'Xəbərdarlıqlar', icon: BellRing },
  audit: { label: 'Audit jurnalı', icon: ClipboardList },
};
const tabs = {
  summary: 'Yekun', receipt: 'Mal qəbulu', sale: 'Satış', damage: 'Xarab / itki',
  expense: 'Xərclər', stock: 'Stok', budget: 'Büdcə', statistics: 'Qrafiklər', alerts: 'Xəbərdarlıqlar', audit: 'Audit jurnalı',
} as const;
const presets = { today: 'Bu gün', week: 'Bu həftə', month: 'Bu ay', previous: 'Keçən ay', custom: 'Tarix aralığı' } as const;
type Tab = keyof typeof tabs;
type Preset = keyof typeof presets;

function period(preset: Preset, today: string) {
  const month = today.slice(0, 7) + '-01';
  if (preset === 'week') {
    const weekday = new Date(today + 'T12:00:00Z').getUTCDay();
    return { from: shiftDate(today, -((weekday + 6) % 7)), to: today };
  }
  if (preset === 'month') return { from: month, to: today };
  if (preset === 'previous') {
    const to = shiftDate(month, -1);
    return { from: to.slice(0, 7) + '-01', to };
  }
  return { from: today, to: today };
}

function totalsByUnit(rows: { unit: string | null; quantity: string }[]) {
  const totals = new Map<string, bigint>();
  for (const row of rows) {
    if (row.unit) totals.set(row.unit, (totals.get(row.unit) ?? 0n) + BigInt(row.quantity));
  }
  return [...totals].map(([unit, value]) => `${formatQuantity(value)} ${unit}`).join(' · ') || '—';
}

function SectionMetrics({ kind, data }: { kind: Kind; data: Ledger }) {
  const s = data.summary;
  const items: [string, string][] = kind === 'receipt'
    ? [['Qəbul olunan miqdar', totalsByUnit(data.breakdown.filter(row => row.kind === kind))], ['Ümumi alış dəyəri', formatMoney(s.receipts)]]
    : kind === 'sale'
    ? [['Ümumi satış', formatMoney(s.grossSales)], ['Ümumi endirim', formatMoney(s.discount)], ['Xalis satış', formatMoney(s.revenue)]]
    : kind === 'damage'
    ? [['Ümumi xarab itkisi', formatMoney(s.damage)], ['Xarab nisbəti', formatPercent(s.damageRatio)]]
    : kind === 'stock'
    ? [['Stok miqdarı', totalsByUnit(data.stock.filter(row => BigInt(row.quantity) > 0n))], ['Ümumi stok dəyəri', formatMoney(s.stockValue)]]
    : [['Ümumi xərc', formatMoney(s.expenses)], ...data.breakdown.filter(row => row.kind === 'expense').map((row): [string, string] =>
      [expenseCategories[row.category as keyof typeof expenseCategories] ?? row.category, formatMoney(row.value)])];
  return <Metrics items={items} />;
}

function EntryTable({ kind, entries, lockedThrough, edit, remove, deleting }: {
  kind: Kind; entries: Entry[]; lockedThrough: string | null; edit: (row: Entry) => void; remove: (row: Entry) => void; deleting: boolean;
}) {
  if (!entries.length) return <p className="retail-empty">Bu dövr üçün qeyd yoxdur.</p>;
  return <div className="retail-table-wrap"><table><thead><tr>
    <th scope="col">Tarix</th><th scope="col">{kind === 'expense' ? 'Kateqoriya' : 'Məhsul'}</th>
    {kind !== 'expense' && <th scope="col">Miqdar</th>}
    {kind !== 'damage' && kind !== 'expense' && <th scope="col">Vahid qiyməti</th>}
    {kind === 'sale' && <><th scope="col">Ümumi satış</th><th scope="col">Endirim</th></>}
    <th scope="col">{kind === 'sale' ? 'Xalis satış' : kind === 'damage' ? 'İtki' : 'Məbləğ'}</th>
    {kind === 'receipt' && <th scope="col">Təchizatçı</th>}{kind === 'damage' && <th scope="col">Səbəb</th>}
    <th scope="col">Qeyd</th><th scope="col">Əməliyyat</th>
  </tr></thead><tbody>{entries.map(row => {
    const general = kind === 'receipt' && !row.product_id;
    return <tr key={row.id}>
    <td data-label="Tarix">{row.day}</td><th scope="row" data-label={kind === 'expense' ? 'Kateqoriya' : 'Məhsul'}>{row.product_name ?? entryCategory(row)}{row.product_category && <small>{row.product_category}</small>}</th>
    {kind !== 'expense' && <td data-label="Miqdar">{general ? '—' : <>{formatQuantity(row.quantity)} {row.unit}</>}</td>}
    {kind !== 'damage' && kind !== 'expense' && <td data-label="Vahid qiyməti">{general ? '—' : formatMoney(row.price)}</td>}
    {kind === 'sale' && <><td data-label="Ümumi satış">{formatMoney(BigInt(row.amount) + BigInt(row.discount))}</td><td data-label="Endirim">{formatMoney(row.discount)}</td></>}
    <td data-label={kind === 'sale' ? 'Xalis satış' : kind === 'damage' ? 'İtki' : 'Məbləğ'}>{formatMoney(kind === 'damage' ? row.cost : row.amount)}</td>
    {kind === 'receipt' && <td data-label="Təchizatçı">{row.supplier || '—'}</td>}{kind === 'damage' && <td data-label="Səbəb">{entryCategory(row)}</td>}
    <td className="retail-note" data-label="Qeyd">{row.note || '—'} {row.has_photo && <a href={`${endpoint}?photo=${row.id}`} target="_blank" rel="noreferrer">Şəkil</a>}</td>
    <td data-label="Əməliyyat">{lockedThrough && row.day <= lockedThrough ? <small>Bağlanıb</small> : <div className="retail-row-actions">
      <button type="button" onClick={() => edit(row)}>Düzəlt</button><button type="button" disabled={deleting} onClick={() => remove(row)}>Sil</button>
    </div>}</td>
  </tr>;})}</tbody></table></div>;
}

export default function RetailWorkspace() {
  const queryClient = useQueryClient();
  const pendingRequests = useRef(new Map<string, string>());
  const [initialToday] = useState(bakuToday);
  const [tab, setTab] = useState<Tab>('summary');
  const [preset, setPreset] = useState<Preset>('today');
  const [custom, setCustom] = useState(period('today', initialToday));
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<{ kind: Kind; row?: Entry } | null>(null);
  const [status, setStatus] = useState('');
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const kind = Object.hasOwn(kindLabels, tab) ? tab as Kind : null;
  const { from, to } = preset === 'custom' ? custom : period(preset, initialToday);
  let validRange = false;
  try { validRange = Boolean(operationRange(from, to) && to <= initialToday); } catch { /* Incomplete date input. */ }
  const deferredSearch = useDeferredValue(search);
  const params = new URLSearchParams({ from, to, page: String(page), search: deferredSearch, ...(kind && { kind }) });
  const query = useQuery({
    queryKey: ['retail', String(params)], enabled: validRange && tab !== 'audit',
    queryFn: ({ signal }) => adminFetch<Ledger>(endpoint + '?' + params, { signal }),
  });
  const data = query.data;
  const pull = usePullToRefresh(async () => { await query.refetch(); });
  const send: Send = async command => {
    const key = JSON.stringify(command);
    const requestId = pendingRequests.current.get(key) ?? crypto.randomUUID();
    pendingRequests.current.set(key, requestId);
    await adminFetch(endpoint, { method: 'POST', body: { ...command, requestId } });
    pendingRequests.current.delete(key);
    await queryClient.invalidateQueries({ queryKey: ['retail'] });
    await queryClient.invalidateQueries({ queryKey: ['retail-basis'] });
    await queryClient.invalidateQueries({ queryKey: ['retail-audit'] });
  };

  async function remove(row: Entry) {
    const reason = window.prompt(`${row.day} tarixli qeyd silinəcək. Stok və hesabatlar yenidən hesablanacaq. Silmə səbəbini yazın.`)?.trim();
    if (!reason) return;
    setDeleting(true);
    setStatus('');
    try {
      await send({ action: 'delete', id: row.id, version: row.version, reason });
      setStatus('Qeyd silindi.');
      setPage(1);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Qeyd silinmədi.');
    } finally {
      setDeleting(false);
    }
  }

  async function download(format: 'csv' | 'xlsx') {
    setExporting(true);
    setStatus('');
    try {
      const fresh = await adminFetch<Ledger>(endpoint + '?' + new URLSearchParams({ from, to,
        view: 'export', ...(kind && format === 'csv' && { kind }) }));
      await exportLedger(fresh, format, `yaylaq-${from}-${to}`, tab);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Fayl hazırlana bilmədi.');
    } finally {
      setExporting(false);
    }
  }

  const locked = Boolean(data?.lockedThrough && to <= data.lockedThrough);
  const s = data?.summary;
  return <div className="retail-workspace">
    {pull.element}
    <header className="retail-hero">
      <div className="retail-hero-copy">
        <p><BookOpen size={17} aria-hidden="true" /> Organik Yaylaq · pərakəndə uçot</p>
        <h1>Mağaza uçotu</h1>
        {s && <div className="retail-hero-stats">
          <span>Xalis mənfəət <strong className={s.net < 0 ? 'is-neg' : 'is-pos'}>{formatMoney(s.net)}</strong></span>
          <span>Satış <strong>{formatMoney(s.revenue)}</strong></span>
          <span>Marja <strong>{formatPercent(s.margin)}</strong></span>
        </div>}
      </div>
      <div className="retail-exports">
        {s && <WhatsAppShareButton size="sm" label="Xülasə paylaş" text={retailSummaryWhatsappText({
          from, to,
          revenue: Number(s.revenue) / 100, net: Number(s.net) / 100, margin: s.margin,
          expenses: Number(s.expenses) / 100, damage: Number(s.damage) / 100,
          entriesCount: data.entries.length,
        })} />}
        <button disabled={!data || exporting} onClick={() => download('csv')}><Download size={16} /> CSV</button>
        <button disabled={!data || exporting} onClick={() => download('xlsx')}><Download size={16} /> Excel</button>
      </div>
    </header>
    <div className="retail-filters">
      <label className="retail-filter-field">Dövr
        <select value={preset} onChange={event => {
          const next = event.target.value as Preset;
          if (next === 'custom') setCustom({ from, to });
          setPreset(next);
          setPage(1);
        }}>{Object.entries(presets).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      </label>
      {preset === 'custom' ? <>
        <label className="retail-filter-field">Başlanğıc<input type="date" max={initialToday} value={from} onChange={event => { setCustom({ from: event.target.value, to }); setPage(1); }} /></label>
        <label className="retail-filter-field">Son tarix<input type="date" max={initialToday} value={to} onChange={event => { setCustom({ from, to: event.target.value }); setPage(1); }} /></label>
      </> : <p className="retail-range">{from === to ? to : `${from} — ${to}`}</p>}
      {kind && <label className="retail-filter-field retail-filter-search">
        <Search size={15} aria-hidden="true" />
        <input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Qeydlərdə axtar…" aria-label="Qeydlərdə axtar" />
      </label>}
    </div>
    <nav className="retail-tabs" aria-label="Mağaza uçotu bölmələri">
      {(Object.entries(tabs) as [Tab, string][]).map(([id, label]) => {
        const Icon = tabMeta[id].icon;
        return <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); setPage(1); setStatus(''); setSearch(''); }}>
          <Icon size={15} aria-hidden="true" /><span>{label}</span>
        </button>;
      })}
    </nav>
    {tab === 'receipt' && <Link href="/admin/inventory/intake" className="retail-primary inline-flex min-h-11 items-center">Canlı stok və variant üzrə mal qəbulu →</Link>}
    {status && <p role="status" className="retail-notice">{status}</p>}
    {tab === 'audit' ? <RetailAudit /> : !validRange ? <p role="alert" className="retail-error">Tarixləri yoxlayın. Maksimum dövr 366 gündür.</p>
      : query.isError ? <p role="alert" className="retail-error">{query.error.message} <button onClick={() => query.refetch()}>Yenilə</button></p>
      : !data ? <div className="retail-skeleton" role="status" aria-label="Məlumatlar yüklənir">
          {[0, 1, 2].map(n => <div key={n} className="retail-skeleton-card" />)}
        </div> : <section className="retail-panel" aria-labelledby="retail-section">
        <header className="retail-panel-heading">
          <h2 id="retail-section">{tabs[tab]}</h2>
          {kind && <button className="retail-primary" disabled={locked} onClick={() => setEditor({ kind })}><Plus size={18} /> {kind === 'stock' ? 'Stok sayımı' : kind === 'receipt' ? 'Əl ilə maliyyə qeydi' : 'Yeni qeyd'}</button>}
        </header>
        {locked && kind && <p className="retail-notice">Bu dövr bağlanıb.</p>}
        {tab === 'summary' && <><Summary data={data} /><RetailSalesBreakdown data={data} /><CashSalesReport /></>}
        {tab === 'sale' && <RetailSalesBreakdown data={data} />}
        {tab === 'budget' && <Budget data={data} to={to} send={send} />}
        {tab === 'alerts' && <Alerts data={data} to={to} send={send} />}
        {tab === 'statistics' && <Statistics data={data} />}
        {kind && <>
          {kind === 'stock' && <>
            <h3>Stok · {to}</h3>
            <StockTable items={data.stock.filter(row => row.updated_day).sort((a, b) => Number(BigInt(b.value) - BigInt(a.value)))} />
            <h3>Dövrün stok sayımları</h3>
          </>}
          <EntryTable kind={kind} entries={data.entries} lockedThrough={data.lockedThrough}
            edit={row => setEditor({ kind, row })} remove={remove} deleting={deleting} />
          {(page > 1 || data.hasMore) && <div className="retail-pagination">
            <button className="retail-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Əvvəlki</button>
            <span>Səhifə {page}</span>
            <button className="retail-secondary" disabled={!data.hasMore} onClick={() => setPage(page + 1)}>Növbəti</button>
          </div>}
          <SectionMetrics kind={kind} data={data} />
        </>}
      </section>}
    {editor && data && <EntryEditor kind={editor.kind} row={editor.row} products={data.products} today={data.today}
      defaultDay={to} lockedThrough={data.lockedThrough} send={send} close={() => setEditor(null)} />}
  </div>;
}
