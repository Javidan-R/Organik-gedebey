'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { ArrowLeft, Sprout, Users, CalendarDays, ClipboardList } from 'lucide-react';
import { useApp } from '@/lib/store';
import { adminFetch } from '@/lib/fetch-admin';
import { freshDate, FRESH_REQUEST_LABELS, type FreshCampaign, type FreshRequestView, type ReservationView } from '@/lib/fresh/types';
import { FRESH_LABELS, reservationQuote } from '@/lib/fresh/rules';
import type { Product } from '@/types/products';
type Dashboard = { campaigns: FreshCampaign[]; reservations: ReservationView[]; accounts: { id: string; name: string }[];
  wishes: { productId: string; productName: string; count: number }[];
  requests: FreshRequestView[]; hasMore: boolean };
const field = 'mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100';
const action = 'min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold disabled:opacity-40';
export default function FreshPlansAdminPage() {
  const products = useApp(state => state.products);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState<FreshCampaign | null>(null);
  const [message, setMessage] = useState('');
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['admin-fresh-plans', page, status], queryFn: ({ signal }) => adminFetch<Dashboard>(`/api/admin/fresh-plans?page=${page}&status=${status}`, { signal }), refetchInterval: 30000 });
  const mutation = useMutation({ mutationFn: (body: unknown) => adminFetch('/api/admin/fresh-plans', { method: 'POST', body }),
    onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ['admin-fresh-plans'] }), client.invalidateQueries({ queryKey: ['fresh-plans'] })]); } });
  async function submit(body: unknown) {
    setMessage('');
    await mutation.mutateAsync(body);
    setMessage('Əməliyyat qeydə alındı.');
  }
  const data = query.data;
  return <main className="mx-auto max-w-6xl space-y-6 p-4 pb-24 sm:p-8">
    <Link href="/admin/fresh-today" className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-600"><ArrowLeft size={17} /> Bu gün gələnlər</Link>
    <header className="rounded-3xl bg-[#133c2c] p-6 text-white"><p className="flex items-center gap-2 text-xs uppercase tracking-widest text-[#d8dba3]"><Sprout size={16} /> Gələcək məhsullar</p><h1 className="mt-3 text-3xl font-bold">İstək və ayırma idarəetməsi</h1><p className="mt-3 max-w-3xl text-sm leading-6 text-emerald-50">İstəklər pulsuz tələb göstəricisidir. Ayırma haqqı seçilmiş variantın qiymətindən faizlə hesablanır. Partiyanın limiti adi satış stokundan ayrıdır: bu miqdarı təchizatçı ilə təmin edin, rezerv payını sərbəst satışa çıxarmayın.</p></header>
    {(message || query.error || mutation.error) && <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm">{mutation.error?.message ?? query.error?.message ?? message}</p>}
    {query.isPending && <p role="status">Yüklənir…</p>}
    <section className="rounded-ui-lg border border-ui-line bg-ui-surface p-5"><h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><Users size={19} /> Müştərilərin istəkləri</h2><div className="flex flex-wrap gap-2">{data?.wishes.map(w => <span key={w.productId} className="rounded-xl bg-[#edf3e8] px-4 py-2 text-sm text-[#133c2c]">{w.productName} <b>· {w.count} müştəri</b></span>)}{data && !data.wishes.length && <p className="text-sm text-slate-500">Hələ istək yoxdur.</p>}</div></section>
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-bold"><ClipboardList size={19} /> İstək sifarişləri</h2>
      <p className="text-xs text-slate-500">Pulsuz sifariş niyyətləri — ödəniş yoxdur. Statusu izləyin, istəyə görə partiyaya çevirin.</p>
      <div className="grid gap-3 lg:grid-cols-2">
        {data?.requests.map(row => <RequestAdmin key={row.request.id} row={row} busy={mutation.isPending} onAction={submit} />)}
      </div>
      {data && !data.requests.length && <p className="rounded-ui bg-ui-surface p-5 text-sm text-slate-500">Hələ istək sifarişi yoxdur.</p>}
    </section>
    <CampaignForm key={editing?.id ?? 'new'} products={products} existing={editing} busy={mutation.isPending} onCancel={() => setEditing(null)} onSubmit={async campaign => { await submit({ action: 'campaign', campaign }); setEditing(null); }} />
    <section className="space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><CalendarDays size={19} /> Partiyalar</h2><div className="grid gap-3 md:grid-cols-2">{data?.campaigns.map(c => <article key={c.id} className="space-y-3 rounded-ui border border-ui-line bg-ui-surface p-5"><div className="flex justify-between gap-3"><h3 className="font-bold">{c.productName} · {c.variantName}</h3><span className="text-xs text-slate-500">{c.enabled ? 'Açıq' : 'Bağlı'}</span></div><p className="text-sm text-slate-600">{freshDate(c.arrivalAt)} · {Number(c.feePercent)}% əlavə haqq</p><p className="text-sm"><b>{c.capacity - c.available}/{c.capacity}</b> paket ayrılıb / təhvil verilib · müştəri limiti {c.maxPerCustomer}</p><div className="flex gap-2"><button type="button" disabled={mutation.isPending} onClick={() => setEditing(c)} className={action}>Redaktə et</button>{c.enabled && <button type="button" disabled={mutation.isPending} className={action} onClick={() => { if (window.confirm('Yeni ayırmalar üçün qəbulu bağlayırsınız? Mövcud ayırmalar qüvvədə qalacaq.')) void submit({ action: 'close', id: c.id }).catch(() => {}); }}>Qəbulu bağla</button>}</div></article>)}</div></section>
    <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">Ayırmalar</h2><label className="text-xs">Vəziyyət<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }} className={field}><option value="all">Hamısı</option>{Object.entries(FRESH_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
      {data?.reservations.map(row => <ReservationAdmin key={`${row.reservation.id}-${row.reservation.status}`} row={row} accounts={data.accounts} busy={mutation.isPending} onAction={submit} />)}
      {data && !data.reservations.length && <p className="rounded-ui bg-ui-surface p-5 text-sm text-slate-500">Bu vəziyyətdə ayırma yoxdur.</p>}
      <div className="flex items-center justify-between"><button type="button" disabled={page <= 1 || query.isFetching} onClick={() => setPage(p => p - 1)} className={action}>Əvvəlki</button><span className="text-sm">Səhifə {page}</span><button type="button" disabled={!data?.hasMore || query.isFetching} onClick={() => setPage(p => p + 1)} className={action}>Növbəti</button></div>
    </section>
  </main>;
}
function CampaignForm({ products, existing, busy, onSubmit, onCancel }: { products: Product[]; existing: FreshCampaign | null; busy: boolean; onSubmit: (campaign: unknown) => Promise<void>; onCancel: () => void }) {
  const [productId, setProductId] = useState(existing?.productId ?? '');
  const [variantId, setVariantId] = useState(existing?.variantId ?? '');
  const [percent, setPercent] = useState(existing?.feePercent ?? '5');
  const [error, setError] = useState('');
  const localDate = (value?: string) => value ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value)).replace(' ', 'T') : '';
  const choices = products.filter(p => !p.archived && (p.statusTags?.includes('upcoming') || p.id === existing?.productId));
  const variants = products.find(p => p.id === productId)?.variants ?? [];
  const selected = variants.find(v => v.id === variantId);
  let example = '';
  try { if (selected) example = reservationQuote(Number(selected.price), Number(percent), 1).feeTotal; } catch { /* Display validation below on save. */ }
  return <section className="rounded-ui-lg border border-ui-line bg-ui-surface p-5"><h2 className="text-lg font-bold">{existing ? 'Partiyanı redaktə et' : 'Yeni ayırma partiyası'}</h2><p className="mt-2 text-xs leading-6 text-slate-500">Əvvəl məhsulu “Gələcək” kimi işarələyin. Tarixlər Bakı vaxtıdır. Ödəniş təlimatında bank rekvizitlərini və əlaqə yolunu göstərin.</p>
    <form className="mt-4 space-y-4" onSubmit={async e => {
      e.preventDefault(); const data = new FormData(e.currentTarget); setError('');
      try { await onSubmit({ id: existing?.id, updatedAt: existing?.updatedAt, productId, variantId, feePercent: Number(percent), capacity: Number(data.get('capacity')), maxPerCustomer: Number(data.get('maxPerCustomer')),
        arrivalAt: new Date(`${data.get('arrivalAt')}:00+04:00`).toISOString(), cutoffAt: new Date(`${data.get('cutoffAt')}:00+04:00`).toISOString(), paymentInstructions: data.get('paymentInstructions'), enabled: data.get('enabled') === 'on' }); }
      catch (err) { setError(err instanceof Error ? err.message : 'Təklifi yoxlayın'); }
    }}><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-xs font-semibold">Gələcək məhsul<select required disabled={Boolean(existing)} value={productId} onChange={e => { setProductId(e.target.value); setVariantId(''); }} className={field}><option value="">Seçin</option>{choices.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="text-xs font-semibold">Satış variantı<select required disabled={Boolean(existing)} value={variantId} onChange={e => setVariantId(e.target.value)} className={field}><option value="">Seçin</option>{variants.map(v => <option key={v.id} value={v.id}>{v.name} · {v.price} ₼</option>)}</select></label>
      <label className="text-xs font-semibold">Əlavə haqq (%)<input required type="number" min="0.01" max="100" step="0.01" value={percent} onChange={e => setPercent(e.target.value)} className={field} /></label>
      <label className="text-xs font-semibold">Partiyanın ayırma limiti<input required name="capacity" type="number" min="1" max="100000" step="1" defaultValue={existing?.capacity ?? 30} className={field} /></label>
      <label className="text-xs font-semibold">Bir müştəri üçün paket limiti<input required name="maxPerCustomer" type="number" min="1" max="100" step="1" defaultValue={existing?.maxPerCustomer ?? 6} className={field} /></label>
      <label className="text-xs font-semibold">Gözlənilən gəliş<input required name="arrivalAt" type="datetime-local" defaultValue={localDate(existing?.arrivalAt)} className={field} /></label>
      <label className="text-xs font-semibold">Qəbul üçün son vaxt<input required name="cutoffAt" type="datetime-local" defaultValue={localDate(existing?.cutoffAt)} className={field} /></label>
    </div>
    <label className="block text-xs font-semibold">Ödəniş təlimatı<textarea required minLength={10} maxLength={2000} name="paymentInstructions" defaultValue={existing?.paymentInstructions ?? ''} rows={4} className={`${field} p-3`} placeholder="Bank hesabı / ödəniş rekvizitləri və təsdiq üçün əlaqə məlumatı" /></label>
    <label className="flex min-h-11 items-center gap-3 text-sm"><input name="enabled" type="checkbox" defaultChecked={existing?.enabled ?? false} className="h-5 w-5" /> Storefront-da ayırma qəbulunu aç</label>
    {example && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Bir paket: {selected?.price} ₼ × {Number(percent)}% = <b>{example} ₼</b> ayrıca ayırma haqqı.</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex gap-2"><button disabled={busy} type="submit" className="min-h-11 rounded-xl bg-[#133c2c] px-5 text-sm font-bold text-white disabled:opacity-40">{busy ? 'Saxlanılır…' : 'Partiyanı saxla'}</button>{existing && <button disabled={busy} type="button" onClick={onCancel} className={action}>Yeni partiya</button>}</div>
    </form>
  </section>;
}
function ReservationAdmin({ row, accounts, busy, onAction }: { row: ReservationView; accounts: Dashboard['accounts']; busy: boolean; onAction: (body: unknown) => Promise<void> }) {
  const r = row.reservation;
  const [reference, setReference] = useState('');
  const [accountId, setAccountId] = useState('');
  const [orderId, setOrderId] = useState('');
  const [error, setError] = useState('');
  async function act(body: unknown, confirmation: string) {
    if (!window.confirm(confirmation)) return;
    setError(''); try { await onAction(body); } catch (e) { setError(e instanceof Error ? e.message : 'Əməliyyat alınmadı'); }
  }
  return <article className="space-y-3 rounded-ui border border-ui-line bg-ui-surface p-5"><div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-bold">{row.productName} · {row.variantName}</h3><p className="mt-1 text-xs text-slate-500">{row.customerName} · {row.customerEmail} · {row.customerPhone}</p></div><span className="text-sm font-bold text-emerald-800">{FRESH_LABELS[r.status]}</span></div>
    <p className="break-all text-xs text-slate-500">Ayırma kodu: {r.id}</p><p className="text-sm">{r.quantity} paket · əlavə haqq <b>{r.feeTotal} ₼</b> ({Number(r.feePercent)}%) · məhsul ayrıca {(Number(r.unitPrice) * r.quantity).toFixed(2)} ₼</p>
    {r.paymentReference && <p className="text-xs text-slate-500">Ödəniş istinadı: {r.paymentReference}</p>}
    {r.status === 'AWAITING_PAYMENT' && <form className="grid gap-3 sm:grid-cols-3" onSubmit={e => { e.preventDefault(); void act({ action: 'paid', id: r.id, accountId, paymentReference: reference }, `${r.feeTotal} ₼ bu hesaba faktiki daxil olub və bank istinadı yoxlanılıb?`); }}>
      <label className="text-xs">Maliyyə hesabı<select required value={accountId} onChange={e => setAccountId(e.target.value)} className={field}><option value="">AZN hesabı seçin</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      <label className="text-xs">Faktiki ödənişin unikal istinadı<input required minLength={6} maxLength={120} value={reference} onChange={e => setReference(e.target.value)} className={field} /></label><button type="submit" disabled={busy} className={`${action} self-end`}>Haqqın daxil olmasını təsdiqlə</button><p className="text-xs text-amber-800 sm:col-span-3">Son vaxt: {freshDate(r.expiresAt)}. Müddət bitəndən sonra təsdiqləməyin; gecikmiş köçürməni ayrıca qaytarın.</p>
    </form>}
    {r.status === 'CONFIRMED' && <button type="button" disabled={busy} className={action} onClick={() => void act({ action: 'ready', id: r.id }, 'Məhsul faktiki gəlib və bu miqdar müştəri üçün hazırdır?')}>Təhvilə hazırdır</button>}
    {r.status === 'READY' && <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void act({ action: 'fulfill', id: r.id, orderId }, 'Məhsul ayrıca ödənilib və müştəriyə təhvil verilib?'); }}><label className="min-w-0 flex-1 text-xs">Müştərinin ödənilmiş, təhvil verilmiş sifariş ID-si<input required value={orderId} onChange={e => setOrderId(e.target.value)} className={field} /></label><button type="submit" disabled={busy} className={action}>Sifarişlə bağla və tamamla</button></form>}
    {r.status === 'REFUND_PENDING' && <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void act({ action: 'refund', id: r.id, refundReference: reference }, `${r.feeTotal} ₼ müştəriyə tam geri köçürülüb? Bu əməliyyat maliyyə çıxışı yaradacaq.`); }}><label className="min-w-0 flex-1 text-xs">Faktiki geri köçürmənin istinadı<input required minLength={6} maxLength={120} value={reference} onChange={e => setReference(e.target.value)} className={field} /></label><button type="submit" disabled={busy} className={action}>Tam geri ödənişi qeydə al</button></form>}
    {['AWAITING_PAYMENT','CONFIRMED','READY'].includes(r.status) && <button type="button" disabled={busy} className="min-h-11 px-3 text-xs font-bold text-red-700 underline" onClick={() => void act({ action: 'cancel', id: r.id }, 'Ayırma ləğv edilsin? Ödənilibsə əlavə haqq tam qaytarılmalıdır.')}>Ləğv et</button>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </article>;
}

function RequestAdmin({ row, busy, onAction }: { row: FreshRequestView; busy: boolean; onAction: (body: unknown) => Promise<void> }) {
  const r = row.request;
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const st = r.status;
  async function act(body: unknown, confirmation: string) {
    if (!window.confirm(confirmation)) return;
    setError(''); try { await onAction(body); } catch (e) { setError(e instanceof Error ? e.message : 'Əməliyyat alınmadı'); }
  }
  return <article className="space-y-3 rounded-ui border border-ui-line bg-ui-surface p-5">
    <div className="flex flex-wrap justify-between gap-3">
      <div>
        <h3 className="font-bold">{row.productName}{row.variantName ? ` · ${row.variantName}` : ''}</h3>
        <p className="mt-1 text-xs text-slate-500">{row.customerName} · {row.customerEmail} · {row.customerPhone}</p>
      </div>
      <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wide ${st === 'CONVERTED' ? 'bg-emerald-100 text-emerald-800' : st === 'DECLINED' ? 'bg-stone-200 text-stone-500' : 'bg-amber-100 text-amber-800'}`}>
        {FRESH_REQUEST_LABELS[st] ?? st}
      </span>
    </div>
    <p className="text-sm">{r.quantity} ədəd · {freshDate(r.createdAt)}</p>
    {r.note && <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">Qeyd: “{r.note}”</p>}
    {r.adminNote && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">Admin: {r.adminNote}</p>}
    {st !== 'CONVERTED' && st !== 'DECLINED' && (
      <form className="flex flex-wrap items-end gap-2" onSubmit={e => {
        e.preventDefault();
        void act({ action: 'request-status', id: r.id, status: 'IN_PROGRESS', adminNote: note || undefined }, 'Sorğunu "İşlənilir" kimi qeyd edək?');
      }}>
        <label className="min-w-0 flex-1 text-xs">Cavab qeydi (istəyə bağlı)<input value={note} onChange={e => setNote(e.target.value)} maxLength={1000} className={field} placeholder="Məs: partiya 2 həftəyə açılır" /></label>
        <button type="submit" disabled={busy} className={action}>İşlənilir</button>
      </form>
    )}
    {st === 'NEW' && (
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={action} onClick={() => void act({ action: 'request-status', id: r.id, status: 'CONVERTED', adminNote: note || undefined }, 'Bu sorğunu partiyaya çevrilmiş kimi qeyd edək?')}>Partiyaya çevrildi</button>
        <button type="button" disabled={busy} className={`${action} text-red-700`} onClick={() => void act({ action: 'request-status', id: r.id, status: 'DECLINED', adminNote: note || undefined }, 'Bu sorğunu rədd edək?')}>Rədd et</button>
      </div>
    )}
    {st === 'IN_PROGRESS' && (
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={action} onClick={() => void act({ action: 'request-status', id: r.id, status: 'CONVERTED', adminNote: note || undefined }, 'Bu sorğunu partiyaya çevrilmiş kimi qeyd edək?')}>Partiyaya çevrildi</button>
        <button type="button" disabled={busy} className={`${action} text-red-700`} onClick={() => void act({ action: 'request-status', id: r.id, status: 'DECLINED', adminNote: note || undefined }, 'Bu sorğunu rədd edək?')}>Rədd et</button>
      </div>
    )}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </article>;
}
