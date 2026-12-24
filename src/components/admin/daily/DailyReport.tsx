'use client';

import { useBrowserSearch } from '@/hooks/useBrowserValue';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronLeft, ChevronRight, Download, Printer, RefreshCw, Save, Wallet } from 'lucide-react';
import { useDailySummary, type DailySummary, type DailySummaryResponse } from '@/hooks/useDailySummary';
import { ORDER_LABELS } from '@/lib/commerce/rules';
import { bakuToday, shiftDate } from '@/lib/operations/contracts';
import { isBusinessDate } from '@/lib/commerce/reporting';
import { exportOperations, Metric, operationsMoney as money, OperationsNav, ReportStatus } from '@/components/admin/operations/OperationsShared';
import { WhatsAppShareButton } from '@/components/admin/WhatsAppShareButton';
import { dailyReportWhatsappText } from '@/lib/whatsapp-share';
import '@/components/admin/operations/operations.css';

const fields = [
  ['realCustomers', 'Müştəri sayı'], ['realSales', 'Real satış'], ['realPurchases', 'Real alış'],
  ['realExpenses', 'Real xərc'], ['realCashStart', 'Açılış nağd qalığı'], ['realCashEnd', 'Bağlanış nağd qalığı'],
  ['realPos', 'POS qalığı'], ['realBank', 'Bank qalığı'],
] as const;
function initialForm(saved: DailySummary | null): DailySummary {
  const form: DailySummary = { date: saved?.date ?? '', expectedUpdatedAt: saved?.updatedAt ?? null, realCustomers: 0, realSales: 0, realPurchases: 0, realExpenses: 0, realCashStart: 0, realCashEnd: 0, realPos: 0, realBank: 0, note: saved?.note ?? '' };
  for (const [key] of fields) form[key] = Number(saved?.[key] ?? 0);
  return form;
}
function ClosingForm({ data, saving, onSave, onDirty, onReload }: { data: DailySummaryResponse; saving: boolean; onSave: (form: DailySummary) => Promise<unknown>; onDirty: (dirty: boolean) => void; onReload: () => Promise<DailySummaryResponse | undefined> }) {
  const [draft, setDraft] = useState<DailySummary>();
  const form = draft ?? initialForm(data.saved);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  const diff = form.realSales - data.system.salesReceived;
  const balance = form.realCashEnd + form.realPos + form.realBank;
  const systemBalance = data.system.systemBalances.reduce((sum, item) => sum + item.balance, 0);
  return <form className="ops-daily-form" onSubmit={async event => {
    event.preventDefault(); setNotice(''); setError(false);
    try { await onSave({ ...form, date: data.date }); setDraft(undefined); setDirty(false); setNotice('Gün sonu qeydi saxlanıldı.'); }
    catch(cause) { setError(true); setNotice(cause instanceof Error ? cause.message : 'Qeyd saxlanılmadı. Yenidən cəhd edin.'); }
  }}><div className="ops-reconcile"><div><span>Real satış − jurnalda satış daxilolması</span><strong>{money(diff)}</strong><small>{Math.abs(diff) < 0.01 ? 'Məbləğlər uyğundur' : 'Fərqi yoxlayıb qeyddə izah edin'}</small></div><div><span>Real qalıq − gün sonu sistem qalığı</span><strong>{money(balance - systemBalance)}</strong><small>Nağd + POS + bank qalıqları</small></div></div><fieldset disabled={saving}><legend className="sr-only">Gün sonu faktiki göstəricilər</legend><div className="ops-form-grid">{fields.map(([key, label]) => <label key={key} className="ops-field">{label}{key === 'realCustomers' ? '' : ' · ₼'}<input name={key} type="number" min="0" max={key === 'realCustomers' ? '2147483647' : '9999999999.99'} step={key === 'realCustomers' ? '1' : '0.01'} required value={form[key]} onChange={event => { setDraft(previous => ({ ...(previous ?? form), [key]: event.target.value === '' ? 0 : Number(event.target.value) })); setDirty(true); setNotice(''); }}/></label>)}</div><label className="ops-field">Günün qeydi / fərqlərin səbəbi<textarea name="note" rows={3} maxLength={5000} value={form.note} placeholder="Nə tamamlandı, hansı iş növbəti günə keçdi?" onChange={event => { setDraft(previous => ({...(previous ?? form), note:event.target.value})); setDirty(true); setNotice(''); }}/></label><div className="ops-row-actions"><button type="submit" className="ops-button ops-button-primary" disabled={saving} aria-busy={saving}><Save size={16}/>{saving ? 'Saxlanılır…' : 'Gün sonunu saxla'}</button>{dirty && <span className="ops-view-note">Yadda saxlanmamış dəyişikliklər var</span>}{error && <button type="button" className="ops-button" onClick={async () => {
      if (!window.confirm('Serverdəki qeydi açıb bu formadakı dəyişiklikləri silmək istəyirsiniz?')) return;
      const latest = await onReload();
      if (!latest) return;
      setDraft(undefined); setDirty(false); setError(false); setNotice('');
    }}>Serverdəki qeydi aç</button>}</div></fieldset><p role={error ? 'alert' : 'status'} className={`ops-notice ${error ? 'is-error' : ''}`}>{notice}</p></form>;
}
export default function DailyReport() {
  const searchValue = useBrowserSearch();
  const linkedDate = new URLSearchParams(searchValue).get('date');
  const [today] = useState(bakuToday);
  const [dateOverride, setDate] = useState<string>();
  const date = dateOverride ?? (linkedDate && isBusinessDate(linkedDate) ? linkedDate : today);
  const [tab, setTab] = useState<'closing' | 'orders' | 'products'>('closing');
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState('');
  const report = useDailySummary(date);
  const data = report.data;
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);
  const changeDate = (value: string) => {
    if (!isBusinessDate(value) || value === date) return;
    if (dirty && !window.confirm('Yadda saxlanmamış gün sonu qeydi var. Tarixi dəyişib qeydi ləğv etmək istəyirsiniz?')) return;
    setDirty(false); setDate(value); setSearch('');
    window.history.replaceState(null, '', `${window.location.pathname}?date=${value}`);
  };
  const rows = data?.orders.filter(order => `${order.orderNumber} ${order.customerName} ${order.customerPhone}`.toLocaleLowerCase('az').includes(search.toLocaleLowerCase('az'))) ?? [];
  const exportDay = () => { if (data) exportOperations(date,date,[['Göstərici','Məbləğ'],['Dövriyyə',data.system.salesTotal],['Maya',data.system.costOfGoods],['Xarab olma',data.system.spoilageCost],['Xərc',data.system.expensesTotal],['Xalis nəticə',data.system.systemProfit],['Xalis marja (%)',data.system.netMargin ?? ''],['Jurnalda xalis pul axını',data.system.cashFlow],[],['Tarix','Sifariş','Müştəri','Status','Ödəniş','Məbləğ'],...data.orders.map(order => [date,order.orderNumber,order.customerName,ORDER_LABELS[order.status],order.paymentStatus,order.total])]); };
  return <div className="ops-workspace"><OperationsNav from={date} to={date}/><header className="ops-hero"><div><span className="ops-kicker">YAYLAQ / GÜNÜN İŞ DƏFTƏRİ</span><h1>Günü görün.<br/><em>Hesabı bağlayın.</em></h1><p>Satışlar, açıq işlər və faktiki qalıqlar — bir günün bütöv mənzərəsi.</p></div><div className="ops-hero-aside"><span className="ops-date-stamp">{new Date(`${date}T12:00:00+04:00`).toLocaleDateString('az-AZ', { timeZone:'Asia/Baku',day:'numeric',month:'long',year:'numeric' })}<small>BAKI VAXTI · UTC+4</small></span><ReportStatus fetching={report.isFetching} error={report.isError} measuredAt={report.dataUpdatedAt ? new Date(report.dataUpdatedAt).toISOString() : undefined}/><span className="ops-badge">{data?.saved ? 'Gün sonu qeydi mövcuddur' : 'Gün sonu qeydi gözləyir'}</span></div></header>
    <div className="ops-range"><button className="ops-button" type="button" aria-label="Əvvəlki gün" onClick={() => changeDate(shiftDate(date,-1))}><ChevronLeft size={17}/></button><label className="ops-field">Hesabat tarixi<input type="date" value={date} onChange={event => changeDate(event.target.value)}/></label><button className="ops-button" type="button" aria-label="Növbəti gün" onClick={() => changeDate(shiftDate(date,1))}><ChevronRight size={17}/></button><button className="ops-button" type="button" onClick={() => changeDate(bakuToday())}>Bu gün</button><button type="button" className="ops-button" onClick={() => void report.refetch()} disabled={report.isFetching} aria-label="Günü yenilə"><RefreshCw size={16} className={report.isFetching ? 'animate-spin' : ''}/></button><button className="ops-button" type="button" disabled={!data} onClick={exportDay}><Download size={16}/>CSV</button>{data && <WhatsAppShareButton size="sm" label="Paylaş" text={dailyReportWhatsappText({
        date,
        salesTotal: data.system.salesTotal, orderCount: data.system.orderCount,
        grossProfit: data.system.grossProfit, systemProfit: data.system.systemProfit,
        cashFlow: data.system.cashFlow, netMargin: data.system.netMargin,
        intakeCost: data.system.intakeCost, spoilageCost: data.system.spoilageCost,
        expensesTotal: data.system.expensesTotal,
        pending: data.activity.pending, open: data.activity.open, delivered: data.activity.delivered,
      })} />}<button className="ops-button" type="button" onClick={() => window.print()}><Printer size={16}/>Çap et</button></div>
    {report.isError && <div className="ops-alert" role="alert">{report.error instanceof Error ? report.error.message : 'Hesabat yüklənmədi.'} {data && 'Əvvəlki ölçmə göstərilir.'}<button type="button" onClick={() => void report.refetch()}>Yenidən cəhd et</button></div>}
    {!data ? <div className="ops-loading" role="status">{report.isError ? 'Günlük məlumat əlçatan deyil.' : 'Günün hesabatı hazırlanır…'}</div> : <>
      <section className="ops-metrics"><Metric label="Aktiv sifariş dövriyyəsi" value={money(data.system.salesTotal)} hint={`${data.system.orderCount} təsdiqlənmiş və sonrakı mərhələdə sifariş`} accent/><Metric label="Günün bütün sifarişləri" value={data.activity.total} hint={`${data.activity.delivered} təhvil · ${data.activity.open} açıq iş`}/><Metric label="Hesablanan xalis nəticə" value={money(data.system.systemProfit)} hint="Dövriyyə − maya − xərclər − xarab olma"/><Metric label="Jurnalda xalis pul axını" value={money(data.system.cashFlow)} hint="Qeydə alınmış daxilolmalar − çıxışlar"/></section>
      <p className="ops-scope-note">Bu səhifə gün ərzində yaradılmış sifarişləri göstərir. Dövriyyəyə gözləyən, ləğv və geri qaytarılmış sifarişlər daxil deyil. Faktiki bank daxilolması və tahsilat hesabatı deyil.</p>
      <section className="ops-metrics" aria-label="Marja və stok hərəkəti">
        <Metric label="Brüt mənfəət" value={money(data.system.grossProfit)} hint={data.system.grossMargin == null ? 'Dövriyyə yoxdur' : `Brüt marja ${data.system.grossMargin.toFixed(2)}%`} />
        <Metric label="Xalis marja" value={data.system.netMargin == null ? '—' : `${data.system.netMargin.toFixed(2)}%`} hint="Xalis nəticə ÷ dövriyyə × 100" />
        <Metric label="Mal qəbulu" value={money(data.system.intakeCost)} hint={`${data.system.intakeUnits} stok vahidi · maya yazılmış qeydlər`} />
        <Metric label="Xarab olma" value={money(data.system.spoilageCost)} hint={`${data.system.spoilageUnits} stok vahidi · qeydə alınmış itki`} />
      </section>
      {(data.system.unpricedSalesLines > 0 || data.system.unpricedSpoilage > 0 || data.system.unpricedIntake > 0) &&
        <p className="ops-alert" role="status">Maya çatışmayan qeydlər — {data.system.unpricedSalesLines} satış sətri, {data.system.unpricedSpoilage} xarab olma, {data.system.unpricedIntake} qəbul. Hesablanan məbləğlər natamam ola bilər.</p>}
      <section className="ops-order-summary"><div><span>Təsdiq gözləyir</span><strong>{data.activity.pending}</strong></div><div><span>İşi davam edir</span><strong>{data.activity.open}</strong></div><div><span>Ləğv / geri qaytarma</span><strong>{data.activity.cancelled + data.activity.refunded}</strong></div></section>
      <div className="ops-daily-tabs" role="tablist" aria-label="Günlük hesabat bölmələri">{[['closing','Gün sonu uzlaşdırması'],['orders',`Sifarişlər (${data.orders.length})`],['products','Məhsul bölgüsü']].map(([key,label]) => <button key={key} id={`daily-tab-${key}`} role="tab" type="button" aria-selected={tab===key} aria-controls={`daily-panel-${key}`} onClick={() => setTab(key as typeof tab)}>{label}</button>)}</div>
      <div hidden={tab !== 'closing'} role="tabpanel" id="daily-panel-closing" aria-labelledby="daily-tab-closing" className={tab === 'closing' ? 'ops-columns' : 'hidden'}><section className="ops-panel"><header><div><span className="ops-kicker">FAKTİKİ RƏQƏMLƏR</span><h2>Gün sonunu uzlaşdırın</h2></div><CheckCircle2 size={23}/></header><ClosingForm key={date} data={data} saving={report.isSaving} onSave={report.saveDailySummary} onDirty={setDirty} onReload={async () => { const result = await report.refetch(); return result.isSuccess ? result.data : undefined; }}/></section><section className="ops-panel ops-money-panel"><header><div><span className="ops-kicker">SİSTEM ÜZRƏ NƏZARƏT</span><h2>Satış və hesablar</h2></div><Wallet size={23}/></header><dl>{[['Nağd üsulu ilə sifarişlər',data.system.cashPayments],['Kart üsulu ilə sifarişlər',data.system.cardPayments],['Bank köçürməsi ilə sifarişlər',data.system.bankPayments],['Tədarükçü alışlarının dəyəri',data.system.purchasesTotal],['Satış daxilolması',data.system.salesReceived],['Satış üzrə geri ödənişlər',data.system.refundsPaid],['Jurnal daxilolmaları',data.system.ledgerIn],['Jurnal çıxışları',data.system.ledgerOut],['Xərclər',data.system.expensesTotal],['Satılanların maya dəyəri',data.system.costOfGoods]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}</dl><h3 className="ops-kicker" style={{marginTop:24}}>GÜN SONUNA QƏDƏR QEYDƏ ALINAN HESAB QALIQLARI</h3><dl>{data.system.systemBalances.map(account => <div key={account.id}><dt>{account.name}</dt><dd>{money(account.balance)}</dd></div>)}</dl>{!data.system.systemBalances.length && <p className="ops-footnote">Qeydə alınmış maliyyə hesabı yoxdur.</p>}<Link className="ops-link" href={`/admin/orders?from=${date}&to=${date}`}>Günün sifarişlərini idarə et →</Link><p className="ops-footnote">Saxlanılan real satış − alış − xərc göstəricisi pul fərqidir; malların maya dəyərinə əsaslanan mühasibat mənfəəti deyil.</p></section></div>
      {tab==='orders' && <section role="tabpanel" id="daily-panel-orders" aria-labelledby="daily-tab-orders" className="ops-panel"><header><div><span className="ops-kicker">BÜTÜN MƏRHƏLƏLƏR</span><h2>Günün sifariş dəftəri</h2></div></header><input className="ops-search" value={search} onChange={event => setSearch(event.target.value)} aria-label="Günün sifarişlərində axtar" placeholder="Sifariş, müştəri və ya telefon…"/><div className="ops-table-scroll"><table className="ops-table"><thead><tr><th>Sifariş</th><th>Müştəri</th><th>Status</th><th>Məbləğ</th><th>İdarə et</th></tr></thead><tbody>{rows.map(order => <tr key={order.id}><td>{order.orderNumber}</td><td>{order.customerName}</td><td><span className="ops-badge">{ORDER_LABELS[order.status] ?? order.status}</span></td><td>{money(order.total)}</td><td><Link className="ops-link" href={`/admin/orders?search=${encodeURIComponent(order.orderNumber)}`}>Aç →</Link></td></tr>)}</tbody></table>{!rows.length && <p className="ops-empty">Uyğun sifariş yoxdur.</p>}</div></section>}
      {tab==='products' && <section role="tabpanel" id="daily-panel-products" aria-labelledby="daily-tab-products" className="ops-panel"><header><div><span className="ops-kicker">AKTİV SİFARİŞLƏR ÜZRƏ</span><h2>Günün məhsulları</h2></div></header><div className="ops-product-grid">{data.system.productBreakdown.map((product,index) => <article key={`${product.productName}-${index}`}><span>{String(index+1).padStart(2,'0')}</span><div><strong>{product.productName}</strong><small>{product.totalQty} ədəd</small></div><b>{money(product.totalRevenue)}</b></article>)}</div>{!data.system.productBreakdown.length && <p className="ops-empty">Məhsul satışı yoxdur.</p>}<p className="ops-footnote">Sifariş sətri cəmləridir; ümumi sifariş endirimi və çatdırılma ayrıca hesablanır.</p></section>}
    </>}
  </div>;
}
