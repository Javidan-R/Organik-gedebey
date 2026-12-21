'use client';

// Dövr-əsaslı premium gündəlik/maliyyə analitikası (tapşırıq 2.5–2.10, 3.1–3.4).
import { useEffect, useState } from 'react';
import { AlertTriangle, BellRing, ChevronRight, Download, PiggyBank, Scale, TrendingUp, PackageSearch, SearchX } from 'lucide-react';
import { bakuToday, operationRange, shiftDate } from '@/lib/operations/contracts';
import { isBusinessDate } from '@/lib/commerce/reporting';
import { useDailyReport, useSaveDailySettings, useDrilldown, type DailyReportResponse, type DrillKind } from '@/hooks/useDailyReport';
import { operationsMoney as money, ReportStatus, exportOperations } from '@/components/admin/operations/OperationsShared';
import { ORDER_LABELS } from '@/lib/commerce/rules';
import '@/components/admin/operations/operations.css';

const tabs = {
  summary: 'Yekun', compare: 'Müqayisə', budget: 'Büdcə', alerts: 'Xəbərdarlıqlar', forecast: 'Proqnoz', details: 'Detallar',
} as const;
type Tab = keyof typeof tabs;
const presets = { today: 'Bu gün', week: 'Bu həftə', month: 'Bu ay', prevMonth: 'Keçən ay', yearMonth: 'Bu ay / keçən il', custom: 'Aralıq' } as const;
type Preset = keyof typeof presets;

function period(preset: Preset, today: string) {
  const month = today.slice(0, 7) + '-01';
  if (preset === 'week') {
    const weekday = new Date(today + 'T12:00:00Z').getUTCDay();
    return { from: shiftDate(today, -((weekday + 6) % 7)), to: today };
  }
  if (preset === 'month') return { from: month, to: today };
  if (preset === 'prevMonth') {
    const to = shiftDate(month, -1);
    return { from: to.slice(0, 7) + '-01', to };
  }
  if (preset === 'yearMonth') {
    const lastYear = Number(today.slice(0, 4)) - 1;
    const ly = `${lastYear}${today.slice(4)}`;
    return { from: ly.slice(0, 7) + '-01', to: ly > today ? today : ly };
  }
  return { from: today, to: today };
}

const pct = (v: number | null) => v === null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
const sign = (v: number | null) => v === null ? '' : v > 0 ? 'is-pos' : v < 0 ? 'is-neg' : '';

function DailyBars({ daily, compare }: { daily: { day: string; revenue: number }[]; compare?: { day: string; revenue: number }[] }) {
  const max = Math.max(1, ...daily.map(d => d.revenue), ...(compare ?? []).map(d => d.revenue));
  const cmp = new Map((compare ?? []).map(d => [d.day, d.revenue]));
  return <div className="ops-chart" role="img" aria-label="Günlük satış qrafiki">
    {daily.map(d => <button key={d.day} type="button" title={`${d.day}: ${money(d.revenue)}`} aria-label={`${d.day} — ${money(d.revenue)}`}>
      <i style={{ height: `${Math.max(2, d.revenue / max * 100)}%` }} />
      {cmp.size > 0 && <i style={{ height: `${Math.max(2, (cmp.get(d.day) ?? 0) / max * 100)}%`, background: '#c9b98a' }} />}
      <span>{d.day.slice(8)}</span>
    </button>)}
  </div>;
}

function KpiGrid({ data, onDrill }: { data: DailyReportResponse; onDrill: (kind: DrillKind) => void }) {
  const k = data.kpis, t = data.totals;
  const items: { label: string; value: string; hint: string; change?: number | null; kind?: DrillKind; accent?: boolean }[] = [
    { label: 'Xalis satış', value: money(t.revenue), hint: `${t.orders} sifariş · orta ${money(t.avgTicket)}`, change: k.revenue.change, kind: 'sales' },
    { label: 'Xalis mənfəət', value: money(t.netProfit), hint: `Marja ${t.netMargin === null ? '—' : t.netMargin + '%'}`, change: k.netProfit.change, kind: 'cogs', accent: true },
    { label: 'Brüt marja', value: t.grossMargin === null ? '—' : `${t.grossMargin}%`, hint: `Maya ${money(t.cogs)}`, kind: 'margin' },
    { label: 'Xərclər', value: money(t.expenses), hint: `Satışın ${t.expenseRatio ?? 0}%`, change: k.expenses.change, kind: 'expense' },
    { label: 'Xarab itkisi', value: money(t.spoilage), hint: `Nisbət ${t.spoilageRatio ?? 0}%`, change: k.spoilage.change, kind: 'spoilage' },
    { label: 'Müştərilər', value: String(t.customers), hint: 'Unikal müştəri', change: k.customers.change, kind: 'sales' },
    { label: 'Endirim', value: money(t.discount), hint: `Çatdırılma ${money(t.delivery)}`, kind: 'sales' },
    { label: 'Pul axını (jurnal)', value: money(t.cashFlow ?? (t.ledgerIn - t.ledgerOut)), hint: `Daxil ${money(t.ledgerIn)} · çıxış ${money(t.ledgerOut)}` },
  ];
  return <section className="ops-metrics">{items.map(item =>
    <button key={item.label} type="button" className={`ops-metric${item.accent ? ' ops-metric-featured' : ''}`} style={{ textAlign: 'left', border: '1px solid var(--ops-line)', borderRadius: 13, cursor: item.kind ? 'pointer' : 'default' }}
      onClick={() => item.kind && onDrill(item.kind)} aria-label={item.kind ? `${item.label} — detallar` : undefined}>
      <span className="ops-kicker">{item.label}</span>
      <strong>{item.value}</strong>
      <div><span className={`ops-change ${item.change != null && item.change < 0 ? 'is-down' : ''}`}>{pct(item.change ?? null)}</span></div>
      <small>{item.hint}{item.kind ? ' · detallara bax →' : ''}</small>
    </button>)}
  </section>;
}

function CompareTab({ data }: { data: DailyReportResponse }) {
  const rows: [string, number | null, number | null][] = [
    ['Xalis satış', data.totals.revenue, data.comparison.totals.revenue],
    ['Sifariş sayı', data.totals.orders, data.comparison.totals.orders],
    ['Orta çek', data.totals.avgTicket, data.comparison.totals.avgTicket],
    ['Xalis mənfəət', data.totals.netProfit, data.comparison.totals.netProfit],
    ['Brüt marja %', data.totals.grossMargin, data.comparison.totals.grossMargin],
    ['Xərc', data.totals.expenses, data.comparison.totals.expenses],
    ['Xarab', data.totals.spoilage, data.comparison.totals.spoilage],
    ['Müştəri', data.totals.customers, data.comparison.totals.customers],
  ];
  return <div className="ops-columns">
    <section className="ops-panel"><header><div><span className="ops-kicker">YAN-YANA</span><h2>{data.from} — {data.to} vs {data.comparison.previousFrom} — {data.comparison.previousTo}</h2></div><Scale size={23} /></header>
      <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>Göstərici</th><th>Bu dövr</th><th>Əvvəlki</th><th>Fərq</th><th>%</th></tr></thead><tbody>
        {rows.map(([label, cur, prev]) => { const diff = (cur ?? 0) - (prev ?? 0); const k = data.kpis[label === 'Xalis satış' ? 'revenue' : label === 'Sifariş sayı' ? 'orders' : label === 'Orta çek' ? 'avgTicket' : label === 'Xalis mənfəət' ? 'netProfit' : label === 'Brüt marja %' ? 'grossMargin' : label === 'Xərc' ? 'expenses' : label === 'Xarab' ? 'spoilage' : 'customers'];
          return <tr key={label}><td><strong>{label}</strong></td><td>{label.includes('%') ? `${cur ?? '—'}%` : money(cur ?? 0)}</td><td>{label.includes('%') ? `${prev ?? '—'}%` : money(prev ?? 0)}</td>
            <td className={sign(diff)}>{label.includes('%') ? `${diff > 0 ? '+' : ''}${diff.toFixed(1)}` : money(diff)}</td><td className={sign(k?.change ?? null)}>{pct(k?.change ?? null)}</td></tr>; })}
      </tbody></table></div></section>
    <section className="ops-panel"><header><div><span className="ops-kicker">GÜNLÜK SATIŞ</span><h2>Bu dövr <small style={{ color: '#98a08a' }}>(boz: əvvəlki dövr ortalaması)</small></h2></div></header>
      <DailyBars daily={data.daily} compare={data.daily.map(d => ({ day: d.day, revenue: data.comparison.totals.revenue / Math.max(1, data.days) }))} />
      <p className="ops-footnote">Müqayisə eyni uzunluqlu əvvəlki dövr üzrədir.</p></section>
  </div>;
}

function BudgetTab({ data, onSaveSettings }: { data: DailyReportResponse; onSaveSettings: (s: { budgetPercent: number }) => Promise<unknown> }) {
  const [percent, setPercent] = useState(data.settings.budgetPercent);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const b = data.budget;
  return <div className="ops-columns">
    <section className="ops-panel"><header><div><span className="ops-kicker">BÜDCƏ</span><h2>Yeni mal büdcəsi</h2></div><PiggyBank size={23} /></header>
      {b.isLoss ? <p className="ops-alert" role="alert"><AlertTriangle size={18} /> Bu ay zərərdəsən. Büdcə yalnız mənfəətdən ayrılır — əvvəl xərc və marjanı yaxşılaşdır.</p> : null}
      <label className="ops-field">Aylıq xalis mənfəətin yeni mala ayrılan hissəsi: <strong>{percent}%</strong>
        <input type="range" min={10} max={30} step={1} value={percent} onChange={e => setPercent(Number(e.target.value))} aria-label="Büdcə faizi" />
      </label>
      <dl className="ops-money-panel" style={{ marginTop: 14 }}>
        <div><dt>Ayın xalis mənfəəti (bu günə)</dt><dd>{money(b.monthNet)}</dd></div>
        <div><dt>Yeni mal büdcəsi ({percent}%)</dt><dd>{money(Math.round(b.monthNet * percent / 100 * 100) / 100)}</dd></div>
        <div><dt>Ehtiyat / digər</dt><dd>{money(Math.max(0, b.monthNet) - Math.round(b.monthNet * percent / 100 * 100) / 100)}</dd></div>
      </dl>
      <div className="ops-row-actions" style={{ marginTop: 14 }}>
        <button type="button" className="ops-button ops-button-primary" disabled={saving || percent === data.settings.budgetPercent}
          onClick={async () => { setSaving(true); setNotice(''); try { await onSaveSettings({ budgetPercent: percent }); setNotice('Ayar saxlanıldı.'); } catch { setNotice('Saxlanılmadı.'); } finally { setSaving(false); } }}>
          {saving ? 'Saxlanılır…' : 'Ayarı saxla'}</button>
        <span role="status" className="ops-notice">{notice}</span>
      </div>
      <p className="ops-footnote">Faiz settings-də saxlanılır; admin panelindəki dəyər hamıya açıqdır.</p></section>
    <section className="ops-panel"><header><div><span className="ops-kicker">YATAN MAL</span><h2>{data.idleProducts.length} məhsul {data.settings.idleDays}+ gün satılmayıb</h2></div><PackageSearch size={23} /></header>
      {data.idleProducts.length ? <ul style={{ display: 'grid', gap: 8, padding: 0, margin: 0, listStyle: 'none' }}>
        {data.idleProducts.map(name => <li key={name} className="ops-check"><span>!</span><strong>{name}</strong></li>)}
      </ul> : <p className="ops-empty">Yatan mal yoxdur.</p>}
      {data.idleProducts.length > 0 && <p className="ops-alert" style={{ marginTop: 14 }}><AlertTriangle size={16} /> Büdcəni bu mallara xərcləmədən əvvəl endirim və ya qaytarma planı hazırlayın.</p>}
    </section>
  </div>;
}

function AlertsTab({ data, go }: { data: DailyReportResponse; go: (tab: Tab) => void }) {
  const colors = { red: '#a33', yellow: '#a76', blue: '#36a' } as const;
  return <section className="ops-panel"><header><div><span className="ops-kicker">SIYAHI</span><h2>Canlı xəbərdarlıqlar</h2></div><BellRing size={23} /></header>
    {!data.alerts.length ? <p className="ops-empty">Xəbərdarlıq yoxdur — göstəricilər hədəf daxilindədir.</p> :
      <div style={{ display: 'grid', gap: 10 }}>{data.alerts.map(a =>
        <button key={a.code} type="button" className="ops-alert" style={{ cursor: 'pointer', textAlign: 'left', borderColor: colors[a.level] + '55', color: '#5a4632' }} onClick={() => go(a.tab as Tab)}>
          <span><strong style={{ color: colors[a.level] }}>{a.title}</strong> — {a.detail}</span><ChevronRight size={16} />
        </button>)}
      </div>}
  </section>;
}

function ForecastTab({ data }: { data: DailyReportResponse }) {
  const f = data.forecast;
  const pctDone = f.target > 0 ? Math.min(100, f.mtdRevenue / f.target * 100) : null;
  return <div className="ops-columns">
    <section className="ops-panel"><header><div><span className="ops-kicker">PROQNOZ</span><h2>Ay sonu proyeksiya</h2></div><TrendingUp size={23} /></header>
      <dl className="ops-money-panel">
        <div><dt>Bu günə qədər satış</dt><dd>{money(f.mtdRevenue)}</dd></div>
        <div><dt>Son 30 gün orta günlük</dt><dd>{money(f.avgDailyRevenue)}</dd></div>
        <div><dt>Gün qalan</dt><dd>{f.remaining} gün</dd></div>
        <div><dt>Proqnozlaşdırılan ay sonu satış</dt><dd>{money(f.projectedRevenue)}</dd></div>
        <div><dt>Günlük trend</dt><dd className={sign(f.trendSlope)}>{money(f.trendSlope)}/gün</dd></div>
      </dl>
      {f.target > 0 && <div style={{ marginTop: 16 }}>
        <div className="ops-progress"><span>Hədəf: {money(f.target)} <small>proqnoz {money(f.projectedRevenue)} · {pctDone}% dolub</small></span><b>{f.targetProgress}%</b><i><em style={{ width: `${pctDone}%` }} /></i></div>
        {f.projectedRevenue < f.target && <p className="ops-alert" role="status" style={{ marginTop: 10 }}><AlertTriangle size={16} /> Proqnoz hədəfdən aşağıdır — satış planını gücləndirin.</p>}
      </div>}
    </section>
    <section className="ops-panel"><header><div><span className="ops-kicker">GÜNLÜK XRONOLOGİYA</span><h2>Bu ayın satış dinamikası</h2></div></header>
      <DailyBars daily={data.daily.filter(d => d.day.startsWith(data.to.slice(0, 7)))} /></section>
  </div>;
}

const drillTitles: Record<DrillKind, string> = {
  sales: 'Satışlar', cogs: 'Maya (COGS)', margin: 'Marja üzrə bölgü', expense: 'Xərclər', spoilage: 'Xarab', stock: 'Stok / yatan mal',
};

function DetailsTab({ kind, setKind, from, to }: { kind: DrillKind; setKind: (k: DrillKind) => void; from: string; to: string }) {
  const drill = useDrilldown(kind, from, to);
  const d = drill.data;
  return <section className="ops-panel"><header><div><span className="ops-kicker">DETALLAR</span>
    <h2>{drillTitles[kind]}</h2></div>
    <div className="ops-toggle" role="tablist" aria-label="Detallar bölməsi">{(Object.keys(drillTitles) as DrillKind[]).map(k =>
      <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{drillTitles[k]}</button>)}</div></header>
    {drill.isError ? <p className="ops-alert" role="alert">Detallar yüklənmədi. <button type="button" onClick={() => drill.refetch()}>Yenilə</button></p>
      : !d ? <div className="ops-loading" role="status">Yüklənir…</div>
      : kind === 'sales' ? <SalesTable rows={d.rows as never[]} />
      : kind === 'expense' ? <ExpenseView data={d} />
      : kind === 'spoilage' ? <SpoilageView data={d} />
      : kind === 'stock' ? <StockView data={d} />
      : <MarginView data={d} categoryMode={kind === 'margin'} />}
  </section>;
}

type Row = Record<string, unknown>;
function SalesTable({ rows }: { rows: Row[] }) {
  return <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>Sifariş</th><th>Müştəri</th><th>Status</th><th>Ödəniş</th><th>Sətir</th><th>Məbləğ</th></tr></thead><tbody>
    {rows.map(r => <tr key={String(r.id)}><td><strong>{String(r.orderNumber)}</strong><small>{new Date(String(r.createdAt)).toLocaleDateString('az-AZ')}</small></td>
      <td>{String(r.customerName)}<small>{String(r.customerPhone)}</small></td>
      <td><span className="ops-badge">{ORDER_LABELS[String(r.status)] ?? String(r.status)}</span></td>
      <td>{String(r.paymentMethod)}</td><td>{String(r.itemCount)}</td><td>{money(Number(r.total))}</td></tr>)}
    {!rows.length && <tr><td colSpan={6}><p className="ops-empty">Bu dövrdə satış yoxdur.</p></td></tr>}
  </tbody></table></div>;
}
function MarginView({ data, categoryMode }: { data: { rows: Row[]; detail?: Row[] }; categoryMode: boolean }) {
  const rows = (categoryMode && data.detail ? data.detail : data.rows) as Row[];
  return <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>Məhsul</th>{categoryMode && <th>Kateqoriya</th>}<th>Say</th><th>Satış</th><th>Maya</th><th>Marja</th><th>Mənfəət</th></tr></thead><tbody>
    {rows.map((r, i) => <tr key={i}><td><strong>{String(r.productName)}</strong>{r.variantName ? <small>{String(r.variantName)}</small> : null}</td>
      {categoryMode && <td>{String(r.category ?? '—')}</td>}
      <td>{String(r.qty)}</td><td>{money(Number(r.revenue))}</td><td>{money(Number(r.cogs))}</td>
      <td>{r.margin === null ? '—' : `${r.margin}%`}</td><td className={sign(Number(r.profit))}>{money(Number(r.profit))}</td></tr>)}
    {!rows.length && <tr><td colSpan={7}><p className="ops-empty">Satış sətri yoxdur.</p></td></tr>}
  </tbody></table></div>;
}
function ExpenseView({ data }: { data: { byCategory?: Row[]; rows: Row[] } }) {
  const labels: Record<string, string> = { SUPPLIES: 'Ləvazimat', DELIVERY: 'Çatdırılma', RENT: 'Kirayə', UTILITIES: 'Kommunal', SALARIES: 'Əmək haqqı', MARKETING: 'Marketinq', OTHER: 'Digər' };
  return <>
    <div className="ops-product-grid">{(data.byCategory ?? []).map(r => <article key={String(r.category)}><span>{labels[String(r.category)] ?? String(r.category)}</span>
      <div><strong>{labels[String(r.category)] ?? String(r.category)}</strong><small>{String(r.count)} qeyd</small></div><b>{money(Number(r.total))}</b></article>)}
      {!(data.byCategory ?? []).length && <p className="ops-empty">Xərc yoxdur.</p>}</div>
    <div className="ops-table-scroll" style={{ marginTop: 14 }}><table className="ops-table"><thead><tr><th>Tarix</th><th>Kateqoriya</th><th>Təsvir</th><th>Məbləğ</th></tr></thead><tbody>
      {data.rows.map(r => <tr key={String(r.id)}><td>{new Date(String(r.date)).toLocaleDateString('az-AZ')}</td><td>{labels[String(r.category)] ?? String(r.category)}</td><td>{String(r.description ?? '')}</td><td>{money(Number(r.amount))}</td></tr>)}
    </tbody></table></div>
  </>;
}
function SpoilageView({ data }: { data: { byProduct?: Row[]; rows: Row[] } }) {
  return <>
    <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>Məhsul</th><th>Vahid</th><th>Qeyd</th><th>İtki dəyəri</th></tr></thead><tbody>
      {(data.byProduct ?? []).map(r => <tr key={String(r.productId ?? r.productName)}><td><strong>{String(r.productName ?? 'Naməlum')}</strong></td><td>{String(r.units)}</td><td>{String(r.count)}</td><td>{money(Number(r.cost))}</td></tr>)}
      {!(data.byProduct ?? []).length && <tr><td colSpan={4}><p className="ops-empty">Xarab qeyd yoxdur.</p></td></tr>}
    </tbody></table></div>
    <p className="ops-footnote">Səbəb sahəsi yoxdur — itkilər məhsul üzrə göstərilir; foto/qeyd inventory jurnalındadır.</p>
  </>;
}
function StockView({ data }: { data: { idleDays?: number; rows: Row[] } }) {
  return <>
    <p className="ops-footnote">{data.idleDays} gün ərzində satılmayan məhsullar “yatan” sayılır.</p>
    <div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>Məhsul</th><th>Kateqoriya</th><th>Stok</th><th>Vahid</th><th>Son satış</th><th>Son qəbul</th><th>Vəziyyət</th></tr></thead><tbody>
      {data.rows.map(r => <tr key={String(r.productId)}><td><strong>{String(r.name)}</strong>{r.supplier ? <small>{String(r.supplier)}</small> : null}</td>
        <td>{String(r.category ?? '—')}</td><td>{String(r.stock)}</td><td>{String(r.unit ?? '')}</td>
        <td>{r.lastSale ? new Date(String(r.lastSale)).toLocaleDateString('az-AZ') : 'Heç vaxt'}</td>
        <td>{r.lastPurchase ? new Date(String(r.lastPurchase)).toLocaleDateString('az-AZ') : '—'}</td>
        <td>{r.idle ? <span className="ops-badge" style={{ background: '#f6e3d8', color: '#8a4b2d' }}>Yatan</span> : <span className="ops-badge">Aktiv</span>}</td></tr>)}
      {!data.rows.length && <tr><td colSpan={7}><p className="ops-empty"><SearchX size={16} /> Stokda mal yoxdur.</p></td></tr>}
    </tbody></table></div>
  </>;
}

async function exportReportPdf(data: DailyReportResponse, filename: string) {
  const { default: jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(16); doc.text('Yaylaq — Dövr hesabatı', 14, 16);
  doc.setFontSize(10); doc.text(`${data.from} — ${data.to} · hazırlanma: ${new Date().toLocaleString('az-AZ')}`, 14, 23);
  const t = data.totals;
  autoTable(doc, {
    startY: 28, head: [['Göstərici', 'Dəyər']],
    body: [
      ['Xalis satış', `${t.revenue} ₼`], ['Sifariş', String(t.orders)], ['Müştəri', String(t.customers)],
      ['Maya (COGS)', `${t.cogs} ₼`], ['Brüt mənfəət', `${t.grossProfit} ₼ (${t.grossMargin ?? '—'}%)`],
      ['Xərclər', `${t.expenses} ₼`], ['Xarab', `${t.spoilage} ₼`],
      ['Xalis mənfəət', `${t.netProfit} ₼ (${t.netMargin ?? '—'}%)`],
      ['Yeni mal büdcəsi', `${data.budget.newStockBudget} ₼`], ['Ehtiyat', `${data.budget.reserve} ₼`],
      ['Proqnoz ay sonu satış', `${data.forecast.projectedRevenue} ₼`],
    ],
  });
  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8,
    head: [['Tarix', 'Satış', 'Endirim', 'Sifariş', 'Maya', 'Xərc', 'Xarab', 'Xalis mənfəət']],
    body: data.daily.map(d => [d.day, d.revenue, d.discount, d.orders, d.cogs, d.expenses, d.spoilage, d.netProfit]),
  });
  doc.save(filename + '.pdf');
}

async function exportReportXlsx(data: DailyReportResponse, filename: string) {
  const xlsx = await import('xlsx');
  const book = xlsx.utils.book_new();
  const summary = [
    ['Göstərici', 'Dəyər'],
    ['Dövr', `${data.from} — ${data.to}`],
    ['Xalis satış', data.totals.revenue], ['Sifariş', data.totals.orders], ['Müştəri', data.totals.customers],
    ['Maya (COGS)', data.totals.cogs], ['Brüt mənfəət', data.totals.grossProfit], ['Xərclər', data.totals.expenses],
    ['Xarab', data.totals.spoilage], ['Xalis mənfəət', data.totals.netProfit],
    ['Brüt marja %', data.totals.grossMargin ?? ''], ['Xalis marja %', data.totals.netMargin ?? ''],
    ['Yeni mal büdcəsi', data.budget.newStockBudget], ['Ehtiyat', data.budget.reserve],
    ['Ay mənfəəti', data.budget.monthNet], ['Proqnoz ay sonu satış', data.forecast.projectedRevenue],
  ];
  const days = [
    ['Tarix', 'Satış', 'Endirim', 'Sifariş', 'Müştəri', 'Maya', 'Xərc', 'Xarab', 'Xalis mənfəət', 'Marja %'],
    ...data.daily.map(d => [d.day, d.revenue, d.discount, d.orders, d.customers, d.cogs, d.expenses, d.spoilage, d.netProfit, d.netMargin ?? '']),
  ];
  const compare = [
    ['Göstərici', 'Bu dövr', 'Əvvəlki dövr', 'Fərq', '%'],
    ...(['revenue', 'orders', 'avgTicket', 'netProfit', 'expenses', 'spoilage', 'customers'] as const).map(key => {
      const k = data.kpis[key];
      return [key, k.value ?? 0, k.previous ?? 0, (k.value ?? 0) - (k.previous ?? 0), k.change ?? ''];
    }),
  ];
  for (const [title, rows] of [['Yekun', summary], ['Günlər', days], ['Müqayisə', compare]] as const) {
    xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet(rows), title);
  }
  xlsx.writeFile(book, filename + '.xlsx');
}

export default function DailyAnalytics({ initialFrom, initialTo }: { initialFrom: string; initialTo: string }) {
  const [preset, setPreset] = useState<Preset>('month');
  const [custom, setCustom] = useState({ from: initialFrom, to: initialTo });
  const [tab, setTab] = useState<Tab>('summary');
  const [drillKind, setDrillKind] = useState<DrillKind>('sales');
  const [exporting, setExporting] = useState(false);
  const [urlReady, setUrlReady] = useState(false);
  const today = bakuToday();
  const { from, to } = preset === 'custom' ? custom : period(preset, today);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      const f = params.get('from'), t = params.get('to');
      if (f && t && isBusinessDate(f) && isBusinessDate(t) && f <= t) { setCustom({ from: f, to: t }); setPreset('custom'); }
      setUrlReady(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    if (!urlReady) return;
    const params = new URLSearchParams(window.location.search);
    params.set('from', from); params.set('to', to);
    window.history.replaceState(null, '', `${window.location.pathname}?${params}`);
  }, [from, to, urlReady]);
  let valid = false;
  try { valid = Boolean(operationRange(from, to)) && to <= today; } catch { /* invalid */ }
  const report = useDailyReport(valid ? from : '', valid ? to : '');
  const saveSettings = useSaveDailySettings();
  const data = report.data;
  const go = (t: Tab) => setTab(t);

  const exportCsv = () => {
    if (!data) return;
    exportOperations(from, to, [
      ['Göstərici', 'Dəyər'],
      ['Xalis satış', data.totals.revenue], ['Sifariş', data.totals.orders], ['Müştəri', data.totals.customers],
      ['Maya', data.totals.cogs], ['Xərc', data.totals.expenses], ['Xarab', data.totals.spoilage],
      ['Xalis mənfəət', data.totals.netProfit], ['Brüt marja %', data.totals.grossMargin ?? ''], ['Xalis marja %', data.totals.netMargin ?? ''],
      [],
      ['Tarix', 'Satış', 'Endirim', 'Çatdırılma', 'Sifariş', 'Müştəri', 'Maya', 'Xərc', 'Xarab', 'Xalis mənfəət'],
      ...data.daily.map(d => [d.day, d.revenue, d.discount, d.delivery, d.orders, d.customers, d.cogs, d.expenses, d.spoilage, d.netProfit]),
    ]);
  };

  return <div className="ops-workspace">
    <header className="ops-hero"><div>
      <span className="ops-kicker">YAYLAQ / DÖVR ANALİTİKASI</span>
      <h1>Dövrü görün.<br/><em>Qərarı verin.</em></h1>
      <p>Satış, maya, xərc və mənfəət — istənilən aralıqda, real-vaxt hesablamalarla.</p>
    </div><div className="ops-hero-aside">
      <ReportStatus fetching={report.isFetching} error={report.isError} measuredAt={report.dataUpdatedAt ? new Date(report.dataUpdatedAt).toISOString() : undefined} />
      {data && <span className="ops-badge">{data.from === data.to ? data.from : `${data.from} — ${data.to}`}</span>}
    </div></header>

    <div className="ops-range">
      <div className="ops-presets" role="group" aria-label="Dövr seçimləri">
        {(Object.keys(presets) as Preset[]).map(p => <button key={p} type="button" aria-pressed={preset === p}
          onClick={() => { setPreset(p); if (p === 'custom') setCustom(period('month', today)); }}>{presets[p]}</button>)}
      </div>
      {preset === 'custom' ? <div className="ops-date-fields">
        <label>Başlanğıc<input type="date" max={today} value={custom.from} onChange={e => setCustom(c => ({ ...c, from: e.target.value }))} /></label>
        <label>Son<input type="date" max={today} value={custom.to} onChange={e => setCustom(c => ({ ...c, to: e.target.value }))} /></label>
      </div> : <p className="ops-view-note" style={{ margin: 0 }}>{from === to ? from : `${from} — ${to}`}</p>}
      <button type="button" className="ops-button" onClick={exportCsv} disabled={!data}><Download size={15} /> CSV</button>
      <button type="button" className="ops-button" disabled={!data || exporting} onClick={async () => {
        if (!data) return; setExporting(true);
        try { await exportReportXlsx(data, `yaylaq-hesabat-${from}-${to}`); } finally { setExporting(false); }
      }}><Download size={15} /> Excel</button>
      <button type="button" className="ops-button" disabled={!data || exporting} onClick={async () => {
        if (!data) return; setExporting(true);
        try { await exportReportPdf(data, `yaylaq-hesabat-${from}-${to}`); } finally { setExporting(false); }
      }}><Download size={15} /> PDF</button>
    </div>

    {!valid ? <p className="ops-alert" role="alert">Tarixləri yoxlayın. Maksimum dövr 366 gündür.</p>
      : report.isError ? <div className="ops-alert" role="alert">{report.error instanceof Error ? report.error.message : 'Hesabat yüklənmədi.'} <button type="button" onClick={() => report.refetch()}>Yenidən cəhd et</button></div>
      : !data ? <div className="ops-loading" role="status">Hesabat hazırlanır…</div>
      : <>
        {data.alerts.length > 0 && tab !== 'alerts' && <div style={{ display: 'grid', gap: 8 }}>
          {data.alerts.slice(0, 3).map(a => <button key={a.code} type="button" className="ops-alert" style={{ cursor: 'pointer', textAlign: 'left' }} onClick={() => setTab('alerts')}>
            <span><strong>{a.title}</strong> — {a.detail}</span><ChevronRight size={15} /></button>)}
        </div>}
        <div className="ops-daily-tabs" role="tablist" aria-label="Analitika bölmələri">
          {(Object.keys(tabs) as Tab[]).map(t => <button key={t} id={`da-tab-${t}`} role="tab" type="button" aria-selected={tab === t} aria-controls={`da-panel-${t}`} onClick={() => setTab(t)}>{tabs[t]}</button>)}
        </div>
        <div role="tabpanel" id={`da-panel-${tab}`} aria-labelledby={`da-tab-${tab}`}>
          {tab === 'summary' && <div className="ops-columns" style={{ display: 'grid', gap: 18 }}>
            <KpiGrid data={data} onDrill={k => { setDrillKind(k); setTab('details'); }} />
            <section className="ops-panel"><header><div><span className="ops-kicker">GÜNLÜK DİNAMİKA</span><h2>Satış üzrə günlər</h2></div></header>
              <DailyBars daily={data.daily} />
              <p className="ops-footnote">{data.from} — {data.to} · {data.days} gün. KPI kartlarına klik — detala keçid.</p></section>
          </div>}
          {tab === 'compare' && <CompareTab data={data} />}
          {tab === 'budget' && <BudgetTab data={data} onSaveSettings={async s => { await saveSettings.mutateAsync(s); }} />}
          {tab === 'alerts' && <AlertsTab data={data} go={go} />}
          {tab === 'forecast' && <ForecastTab data={data} />}
          {tab === 'details' && <DetailsTab kind={drillKind} setKind={setDrillKind} from={from} to={to} />}
        </div>
      </>}
  </div>;
}
