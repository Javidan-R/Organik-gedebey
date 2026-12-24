'use client';
import { useBrowserSearch } from '@/hooks/useBrowserValue';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, CheckCircle2, Clock3, ListChecks, PackageCheck, ShoppingBag, Wallet } from 'lucide-react';
import { useOperations } from '@/hooks/useOperations';
import { bakuToday, OPEN_STAGES, operationRange, operationsMoney as money, orderAge, shiftDate, type OperationsReport } from '@/lib/operations/contracts';
import { ORDER_LABELS } from '@/lib/commerce/rules';
import { ChecklistRow, exportOperations, Metric, OperationsNav, OperationsRange, ProgressLine, ReportStatus } from './OperationsShared';
import { WhatsAppShareButton } from '@/components/admin/WhatsAppShareButton';
import { operationsWhatsappText } from '@/lib/whatsapp-share';
import './operations.css';

function DailyChart({ data }: { data: OperationsReport['daily'] }) {
  const [metric, setMetric] = useState<'revenue' | 'orders'>('revenue');
  const [selected, setSelected] = useState<string | null>(null);
  const max = Math.max(1, ...data.map(row => row[metric]));
  const current = data.find(row => row.date === selected);
  return <section className="ops-panel ops-chart-panel"><header><div><span className="ops-kicker">GÜNLƏR ÜZRƏ DİNAMİKA</span><h2>Gedişatı izləyin</h2></div><div className="ops-toggle" aria-label="Qrafikin göstəricisi"><button type="button" onClick={() => setMetric('revenue')} aria-pressed={metric === 'revenue'}>Gəlir</button><button type="button" onClick={() => setMetric('orders')} aria-pressed={metric === 'orders'}>Təhvil sayı</button></div></header><div className="ops-chart-caption" aria-live="polite">{current ? `${current.date} · ${money(current.revenue)} · ${current.orders} təhvil` : 'Daha ətraflı baxmaq üçün günün üzərinə gəlin və ya seçin.'}</div><div className="ops-chart" role="group" aria-label="Günlər üzrə təhvil verilmiş sifarişlər">{data.map(row => <button key={row.date} type="button" aria-label={`${row.date}: ${money(row.revenue)}, ${row.orders} təhvil`} aria-pressed={selected === row.date} onFocus={() => setSelected(row.date)} onMouseEnter={() => setSelected(row.date)} onClick={() => setSelected(row.date)}><i style={{ height: `${Math.max(2, row[metric] / max * 150)}px` }}/><span>{row.date.slice(5).replace('-', '.')}</span></button>)}</div><footer>Boş günlər sıfırla göstərilir. Gəlir təhvil verilmiş sifarişlərin yekun məbləğidir.</footer></section>;
}
function WorkQueue({ data }: { data: OperationsReport }) {
  const pending = data.workload.stages.find(row => row.status === 'PENDING')?.count ?? 0;
  return <section className="ops-panel ops-work-panel"><header><div><span className="ops-kicker">TARİXDƏN ASILI OLMAYAN CANLI NÖVBƏ</span><h2>İndi görüləcək işlər</h2></div><span className="ops-count">{data.workload.open} açıq</span></header><ChecklistRow label="Təsdiq gözləyən sifarişlər" count={pending} href="/admin/orders?status=PENDING"/><ChecklistRow label="60 dəqiqədir yenilənməyənlər" count={data.workload.stale} href="/admin/orders?attention=stale"/><ChecklistRow label="Kuryer təyinatı gözləyənlər" count={data.workload.unassigned} href="/admin/orders?attention=unassigned"/><ChecklistRow label="Təhvil verilib, ödənişi açıqdır" count={data.workload.unpaidDelivered} href="/admin/orders?status=DELIVERED&paymentStatus=UNPAID"/><div className="ops-work-note"><ListChecks size={16}/><p>Sayğaclar bütün açıq işləri əhatə edir. Sifariş tamamlandıqda növbə avtomatik yenilənir.</p></div></section>;
}
export default function OperationsWorkspace({ mode = 'dashboard', children }: { mode?: 'dashboard' | 'analytics'; children?: React.ReactNode }) {
  const [today] = useState(bakuToday);
  const [rangeOverride, setRange] = useState<{ from: string; to: string }>();
  const [live, setLive] = useState(true);
  const [rangeError, setRangeError] = useState<string>();
  const params = new URLSearchParams(useBrowserSearch());
  const from = params.get('from');
  const to = params.get('to');
  let linkedRange: { from: string; to: string } | undefined;
  let linkError = '';
  if (from && to) {
    try { operationRange(from, to); linkedRange = { from, to }; }
    catch { linkError = 'Keçiddəki tarix aralığı düzgün deyil.'; }
  }
  const range = rangeOverride ?? linkedRange ?? { from: mode === 'dashboard' ? today : shiftDate(today, -6), to: today };
  const displayedRangeError = rangeError ?? linkError;
  const changeRange = (from: string, to: string) => {
    try { operationRange(from, to); setRange({ from, to }); setRangeError(''); window.history.replaceState(null, '', `${window.location.pathname}?${new URLSearchParams({ from, to })}`); }
    catch(error) { setRangeError(error instanceof Error ? error.message : 'Tarix düzgün deyil'); }
  };
  const query = useOperations(range.from, range.to, live);
  const data = query.data;
  const scoped = (extra: Record<string, string> = {}) => `/admin/orders?${new URLSearchParams({ ...range, ...extra })}`;
  const exportReport = () => { if (data) exportOperations(range.from, range.to, [['Dövr', 'Göstərici', 'Dəyər'], ...Object.entries(data.summary).map(([key,value]) => [`${range.from} — ${range.to}`, key, value]), [], ['Tarix', 'Təhvil gəliri', 'Təhvil sayı'], ...data.daily.map(row => [row.date, row.revenue, row.orders])]); };
  return <div className="ops-workspace admin-page-enter"><OperationsNav {...range}/><header className="ops-hero"><div><span className="ops-kicker">YAYLAQ / {mode === 'dashboard' ? 'ƏMƏLİYYAT MƏRKƏZİ' : 'BİZNES STATİSTİKASI'}</span><h1>{mode === 'dashboard' ? <>İşin gedişi,<br/><em>bir baxışda.</em></> : <>Rəqəmlərlə görün.<br/><em>Daha dəqiq idarə edin.</em></>}</h1><p>Sifarişdən təhvilə — satışın, komandanın iş növbəsinin və pulun gedişini izləyin.</p></div><div className="ops-hero-aside"><span className="ops-date-stamp">{new Date(`${range.to}T12:00:00+04:00`).toLocaleDateString('az-AZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Baku' })}<small>BAKI VAXTI · UTC+4</small></span><ReportStatus fetching={query.isFetching} error={query.isError} measuredAt={data?.measuredAt}/>{data && <WhatsAppShareButton size="sm" label="Xülasəni paylaş" text={operationsWhatsappText({
        from: range.from, to: range.to,
        revenue: data.summary.revenue, orders: data.summary.orders, customers: data.summary.customers,
        profit: data.summary.profit, costOfGoods: data.summary.costOfGoods, expenses: data.summary.expenses,
        avgTicket: data.summary.avgTicket, completion: data.summary.completion,
      })} />}<label className="ops-live-check"><input type="checkbox" checked={live} onChange={event => setLive(event.target.checked)}/>60 saniyədə avtomatik yenilə</label></div></header>
    <OperationsRange {...range} onChange={changeRange} busy={query.isFetching} onRefresh={() => void query.refetch()} onExport={data ? exportReport : undefined}/>
    {displayedRangeError && <p role="alert" className="ops-alert">{displayedRangeError}</p>}
    {query.isError && <div role="alert" className="ops-alert">{query.error instanceof Error ? query.error.message : 'Hesabat yüklənmədi.'} {data && 'Aşağıda əvvəlki ölçmə göstərilir.'}<button type="button" onClick={() => void query.refetch()}>Yenidən cəhd et</button></div>}
    {!data ? <div className="ops-loading" role="status">{query.isError ? 'Hesabat əlçatan deyil.' : 'İş göstəriciləri hazırlanır…'}</div> : <>
    <section className="ops-metrics" aria-label="Dövrün göstəriciləri"><Metric label="Təhvil gəliri" value={money(data.summary.revenue)} hint="Yekun sifariş məbləği" change={data.changes.revenue} previous={money(data.previous.revenue)} accent/><Metric label="Daxil olan sifarişlər" value={data.summary.orders} hint={`${data.summary.customers} unikal müştəri`} change={data.changes.orders} previous={String(data.previous.orders)}/><Metric label="Tamamlanma" value={`${data.summary.completion}%`} hint={`${data.summary.delivered} / ${data.summary.orders} sifariş təhvil verilib`}/><Metric label="Əməliyyat mənfəəti" value={money(data.summary.profit)} hint="Təhvil gəliri − maya dəyəri − xərclər"/></section>
    <p className="ops-scope-note">Göstəricilər {range.from} — {range.to} tarixlərində yaradılmış sifarişlərin cari vəziyyətinə əsaslanır. Müqayisə əvvəlki eyni uzunluqlu dövrlədir. Xərclər xərc tarixinə əsaslanır.</p>
    {mode === 'dashboard' && <div className="ops-columns"><WorkQueue data={data}/><section className="ops-panel"><header><div><span className="ops-kicker">SEÇİLƏN DÖVR</span><h2>Sifarişin keçdiyi yol</h2></div><PackageCheck size={23}/></header><div className="ops-pipeline">{OPEN_STAGES.map((status, index) => <ProgressLine key={status} label={`${String(index + 1).padStart(2,'0')} · ${ORDER_LABELS[status]}`} value={data.stages.find(row => row.status === status)?.count ?? 0} total={data.summary.orders} href={scoped({ status })}/>)}</div><Link className="ops-link" href={scoped()}>Bütün sifarişləri aç <ArrowRight size={16}/></Link></section></div>}
    <div className="ops-columns ops-chart-columns"><DailyChart data={data.daily}/>{mode === 'analytics' ? <WorkQueue data={data}/> : <section className="ops-panel ops-money-panel"><header><div><span className="ops-kicker">SATIŞIN TƏRKİBİ</span><h2>Günün pul mənzərəsi</h2></div><Wallet size={23}/></header><dl>{[['Təhvil gəliri',data.summary.revenue],['Satılanların maya dəyəri',data.summary.costOfGoods],['Qeydə alınan xərclər',data.summary.expenses],['Orta təhvil sifarişi',data.summary.avgTicket],['Ödənişi açıq sifariş məbləği',data.summary.unpaidAmount]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}</dl><Link className="ops-link" href={`/admin/summary/daily?date=${range.to}`}>Gün sonunu uzlaşdır <ArrowRight size={16}/></Link></section>}</div>
    {mode === 'analytics' && <div className="ops-columns"><section className="ops-panel"><header><div><span className="ops-kicker">TƏHVİL VERİLMİŞ SİFARİŞLƏR</span><h2>Ödəniş üsulları</h2></div><Wallet size={22}/></header>{data.payments.length ? data.payments.map(row => <div className="ops-payment" key={row.method}><span>{({CASH_ON_DELIVERY:'Nağd',CARD:'Kart',BANK_TRANSFER:'Bank köçürməsi'} as Record<string,string>)[row.method] ?? row.method}<small>{row.count} sifariş</small></span><strong>{money(row.amount)}</strong><i style={{width:`${data.summary.revenue ? row.amount/data.summary.revenue*100 : 0}%`}}/></div>) : <p className="ops-empty">Bu dövrdə təhvil yoxdur.</p>}<p className="ops-footnote">Ödəniş üsulu bank hesabına faktiki daxilolma demək deyil.</p></section><section className="ops-panel"><header><div><span className="ops-kicker">NƏTİCƏ VƏ İSTİSNALAR</span><h2>İşin keyfiyyət göstəriciləri</h2></div><CheckCircle2 size={22}/></header><ProgressLine label="Təhvil verilib" value={data.summary.delivered} total={data.summary.orders} href={scoped({status:'DELIVERED'})}/><ProgressLine label="Ləğv edilib" value={data.summary.cancelled} total={data.summary.orders} href={scoped({status:'CANCELLED'})}/><ProgressLine label="Geri qaytarılıb" value={data.summary.refunded} total={data.summary.orders} href={scoped({status:'REFUNDED'})}/><ProgressLine label="Ödənişi açıqdır" value={data.summary.unpaid} total={data.summary.orders} href={scoped({paymentStatus:'UNPAID'})}/></section></div>}
    <section className="ops-panel"><header><div><span className="ops-kicker">ƏN KÖHNƏ YENİLƏNMƏDƏN BAŞLAYARAQ · BÜTÜN DÖVRLƏR</span><h2>Diqqət gözləyən sifarişlər</h2></div><Link className="ops-link" href="/admin/orders?attention=stale">Növbəni aç <ArrowUpRight size={16}/></Link></header><div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>Sifariş / müştəri</th><th>Mərhələ</th><th>Son dəyişiklikdən</th><th>Məbləğ</th><th>Əməliyyat</th></tr></thead><tbody>{data.workload.attention.map(order => <tr key={order.id}><td><strong>{order.orderNumber}</strong><small>{order.customerName}</small></td><td><span className="ops-badge">{ORDER_LABELS[order.status] ?? order.status}</span></td><td><span className="ops-age"><Clock3 size={13}/>{orderAge(order, new Date(data.measuredAt).getTime())} dəq</span></td><td>{money(order.total)}</td><td><Link className="ops-link" href={`/admin/orders?search=${encodeURIComponent(order.orderNumber)}`}>İdarə et <ArrowRight size={14}/></Link></td></tr>)}</tbody></table>{!data.workload.attention.length && <div className="ops-empty"><CheckCircle2 size={25}/><p>Diqqət tələb edən sifariş yoxdur.</p></div>}</div></section>
    <section className="ops-panel"><header><div><span className="ops-kicker">TƏHVİL VERİLMİŞ SİFARİŞLƏRİN TƏRKİBİ</span><h2>Satışa liderlik edən məhsullar</h2></div><ShoppingBag size={22}/></header><div className="ops-product-grid">{data.products.map((product,index) => <article key={`${product.productId}-${product.name}`}><span>{String(index+1).padStart(2,'0')}</span><div><strong>{product.name}</strong><small>{product.quantity} ədəd</small></div><b>{money(product.revenue)}</b></article>)}</div>{!data.products.length && <p className="ops-empty">Seçilən dövrdə məhsul satışı yoxdur.</p>}<p className="ops-footnote">Məhsul məbləğləri sifariş sətrinə əsaslanır; sifarişin ümumi endirimi və çatdırılma bu bölgüyə daxil deyil.</p></section>
    {children}
    <footer className="ops-footer">Mənbə: sifarişlər, sifariş sətirləri və qeydə alınan xərclər. Mənfi mənfəət olduğu kimi göstərilir. Məbləğlər AZN ilədir.</footer>
    </>}
  </div>;
}
