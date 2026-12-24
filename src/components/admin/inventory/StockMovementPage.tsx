'use client';

import Link from 'next/link';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useState, useRef, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAdjustStock } from '@/hooks/useInventory';
import { adminFetch, HttpError } from '@/lib/fetch-admin';
import { bakuToday } from '@/lib/operations/contracts';
import { variantLabels } from '@/lib/commerce/variant-labels';
import { motion } from 'framer-motion';
import { PackagePlus, Trash2, PackageCheck, AlertTriangle, ArrowDownRight, ArrowUpRight, CalendarDays } from 'lucide-react';
import { WhatsAppShareButton } from '@/components/admin/WhatsAppShareButton';
import { stockMovementWhatsappText } from '@/lib/whatsapp-share';

type Movement = { id: string; productId: string; variantId: string | null; quantity: number; before: number; after: number; notes: string | null; createdAt: string; productName: string | null; variantName: string | null; unit: string | null; totalCost: string | null; previousPrice: string | null; salePrice: string | null };

export function StockMovementPage({ type }: { type: 'PURCHASE' | 'SPOILAGE' }) {
  const intake = type === 'PURCHASE';
  const { user } = useAdminAuth();
  const canPrice = intake && ['ADMIN', 'SUPERADMIN', 'MANAGER'].includes(user?.role ?? '');
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [salePrice, setSalePrice] = useState('');
  const inventory = useQuery({
    queryKey: ['admin-inventory', 'stock-catalog'],
    queryFn: ({ signal }) => adminFetch<Array<{
      productId: string; productName: string;
      variants: Array<{ id: string; name: string; stock: number; basePrice: string; costPrice: string | null; unit?: string | null; sku?: string | null }>;
    }>>('/api/admin/inventory/stock?view=catalog', { signal }),
  });
  const mutation = useAdjustStock();
  const [date, setDate] = useState(bakuToday);
  const [unitCost, setUnitCost] = useState("");
  const operation = useRef<{ signature: string; id: string; expectedPrice?: string } | null>(null);
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['stock-movements', type, date, page],
    queryFn: ({ signal }) => adminFetch<{
      items: Movement[];
      summary: { count: number; totalIn: number; totalOut: number; costSum: string };
      pagination: { page: number; totalPages: number };
    }>(`/api/admin/inventory/stock?view=history&type=${type}&date=${date}&page=${page}`, { signal }),
  });
  const [productId, setProductId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  const submitting = useRef(false);
  const product = inventory.data?.find(item => item.productId === productId);
  const variants = product?.variants ?? [];
  const labels = variantLabels(variants);
  const variant = variants.find(item => item.id === variantId);
  const count = Number(quantity);
  const validQuantity = Number.isInteger(count) && count > 0 && count <= 1000000 && (intake || count <= (variant?.stock ?? 0));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!variant || !validQuantity || (!intake && !notes.trim()) || submitting.current) return;
    submitting.current = true;
    setFeedback('');
    setFailed(false);
    try {
      const payload = { productId, variantId, delta: intake ? count : -count, notes, type, unitCost: intake && unitCost !== '' ? unitCost : undefined,
        salePrice: canPrice && salePrice !== '' ? salePrice : undefined };
      const requestPrice = payload.salePrice === undefined ? undefined : variant.basePrice;
      const signature = JSON.stringify(payload);
      if (operation.current?.signature !== signature) operation.current = { signature, id: crypto.randomUUID(), expectedPrice: requestPrice };
      const result = await mutation.mutateAsync({ ...payload, operationId: operation.current.id, expectedPrice: operation.current.expectedPrice });
      operation.current = null;
      setUnitCost('');
      setSalePrice('');
      if (onlyEmpty) { setProductId(''); setVariantId(''); }
      setDate(bakuToday());
      setPage(1);
      setQuantity('');
      setNotes('');
      setFeedback(`Əməliyyat saxlanıldı. Əməliyyatdan sonrakı stok ${result.newStock} ${variant.unit || "ədəd"}.`);
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        operation.current = null;
        void inventory.refetch();
      }
      setFailed(true);
      setFeedback(error instanceof Error ? error.message : 'Əməliyyat saxlanmadı.');
    } finally {
      submitting.current = false;
    }
  }

  const field = 'admin-movement-field flex flex-col gap-2 text-sm font-semibold [&>input]:rounded-lg [&>input]:border [&>input]:p-2.5 [&>select]:rounded-lg [&>select]:border [&>select]:p-2.5';

  const dayStats = history.data?.summary;

  return (
    <section className="space-y-6">
      <header className={`admin-movement-hero relative overflow-hidden rounded-2xl p-4 text-white shadow-lg sm:p-6 ${intake ? 'bg-gradient-to-br from-emerald-800 via-emerald-900 to-teal-950' : 'bg-gradient-to-br from-rose-800 via-rose-900 to-slate-950'}`}>
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] backdrop-blur">
              {intake ? <PackagePlus className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
              {intake ? 'Anbar girişi' : 'Anbar çıxışı'}
            </span>
            <h1 className="mt-2 text-xl font-black sm:text-2xl">{intake ? 'Mal Qəbulu' : 'Xarab Olmuş Məhsullar'}</h1>
            <p className="mt-1.5 max-w-xl text-sm text-white/75">{intake ? 'Qəbul etdiyiniz məhsulun variantını, sayını və maya dəyərini qeyd edin — sistem avtomatik stok və tarixçə yeniləyir.' : 'Satışa yararsız məhsulu variant üzrə stokdan çıxarın. Səbəb mütləq yazılmalıdır.'}</p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {intake && <Link href="/admin/products" className="rounded-lg border border-white/25 bg-white/10 px-3 py-2 font-semibold backdrop-blur transition hover:bg-white/20">Yeni məhsul →</Link>}
            {canPrice && <Link href="/admin/finance" className="rounded-lg border border-white/25 bg-white/10 px-3 py-2 font-semibold backdrop-blur transition hover:bg-white/20">Təchizat →</Link>}
          </div>
        </div>
      </header>

      {/* Bugünkü xülasə kartları */}
      {dayStats && dayStats.count > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Əməliyyat', value: String(dayStats.count), icon: CalendarDays, tone: 'text-slate-700 bg-slate-50 border-slate-200' },
            { label: 'Daxil olan', value: `+${dayStats.totalIn}`, icon: ArrowUpRight, tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
            { label: 'Çıxan', value: `-${dayStats.totalOut}`, icon: ArrowDownRight, tone: 'text-rose-700 bg-rose-50 border-rose-200' },
            { label: 'Qeyd edilən maya', value: `${Number(dayStats.costSum).toFixed(2)} ₼`, icon: PackageCheck, tone: 'text-amber-700 bg-amber-50 border-amber-200' },
          ].map(s => (
            <div key={s.label} className={`flex items-center gap-3 rounded-2xl border p-3.5 ${s.tone}`}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/70"><s.icon className="h-4 w-4" /></span>
              <div><p className="text-[10px] font-bold uppercase tracking-wider opacity-70">{s.label}</p><p className="text-base font-black">{s.value}</p></div>
            </div>
          ))}
        </motion.div>
      )}
      {inventory.isError && <p role="alert">Stok yüklənmədi. <button className="underline" onClick={() => void inventory.refetch()}>Yenidən yoxla</button></p>}
      <form onSubmit={submit} className="admin-movement-form rounded-ui border border-ui-line bg-ui-surface p-4 shadow-ui sm:p-5">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <span className={`grid h-8 w-8 place-items-center rounded-lg ${intake ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
            {intake ? <PackagePlus className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          </span>
          <div>
            <h2 className="text-sm font-black text-slate-900">{intake ? 'Qəbul formanı' : 'Çıxarılma formanı'}</h2>
            <p className="text-[11px] text-slate-500">{intake ? 'Stok avtomatik artırılır' : 'Stok avtomatik azalır — səbəb məcburidir'}</p>
          </div>
        </div>
        <fieldset disabled={mutation.isPending || inventory.isPending || inventory.isError} className="grid gap-4 sm:grid-cols-2">
          {intake && <label className="sm:col-span-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={onlyEmpty} onChange={event => { setOnlyEmpty(event.target.checked); setProductId(''); setVariantId(''); setSalePrice(''); }} /> Yalnız stoku bitmiş variantlar
          </label>}
          <label className={field}>Məhsul<select required value={productId} onChange={event => {
            const id = event.target.value;
            setProductId(id);
            setSalePrice('');
            const options = inventory.data?.find(item => item.productId === id)?.variants.filter(item => !onlyEmpty || item.stock === 0);
            setVariantId(options?.length === 1 ? options[0].id : '');
          }}><option value="">Məhsul seçin</option>{inventory.data?.filter(item => !onlyEmpty || item.variants.some(pack => pack.stock === 0)).map(item => <option key={item.productId} value={item.productId}>{item.productName}</option>)}</select></label>
          <label className={field}>Variant<select required disabled={!product} value={variantId} onChange={event => { setVariantId(event.target.value); setSalePrice(''); }}><option value="">Variant seçin</option>{variants.map((item, index) => (!onlyEmpty || item.stock === 0) && <option key={item.id} value={item.id}>{labels[index]} · {item.stock} ədəd</option>)}</select></label>
          <label className={field}>Say<input required type="number" min={1} max={intake ? 1000000 : variant?.stock} step={1} value={quantity} onChange={event => setQuantity(event.target.value)} /></label>
          {intake && <label className={field}>Vahid maya (₼)<input type="number" min={0} max={99999999.99} step=".01" value={unitCost} onChange={event => setUnitCost(event.target.value)} /></label>}
          {canPrice && <label className={field}>Yeni baza satış qiyməti (₼)<input type="number" min={0} max={99999999.99} step=".01" value={salePrice} placeholder={variant?.basePrice ?? ''} onChange={event => setSalePrice(event.target.value)} /><small className="font-normal text-slate-600">Boş saxlanarsa cari qiymət qalır. Məhsulun aktiv endirimi ayrıca tətbiq edilir.</small></label>}
          {intake && variant && <p className="text-sm text-slate-700">Cari qiymət <strong>{variant.basePrice} ₼</strong> · Cari vahid maya <strong>{variant.costPrice == null ? 'məlum deyil' : `${variant.costPrice} ₼`}</strong></p>}
          <label className={field}>{intake ? 'Qeyd' : 'Çıxarılma səbəbi'}<input required={!intake} maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} /></label>
          {variant && <p className="self-center text-sm">Cari stok <strong>{variant.stock}</strong>{validQuantity && <> → Yeni stok <strong>{variant.stock + (intake ? count : -count)}</strong></>}</p>}
          <motion.button whileTap={{ scale: 0.97 }} type="submit" disabled={!variant || !validQuantity || (!intake && !notes.trim())} className={`rounded-xl px-4 py-3 font-black text-white shadow-md transition disabled:opacity-50 sm:col-span-2 ${intake ? 'bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800' : 'bg-gradient-to-r from-rose-700 to-red-700 hover:from-rose-800 hover:to-red-800'}`}>{mutation.isPending ? 'Saxlanılır…' : intake ? '✓ Qəbulu qeydə al' : '✓ Stokdan çıxar'}</motion.button>
        </fieldset>
        {feedback && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role={failed ? 'alert' : 'status'} className={`mt-3 rounded-xl px-4 py-2.5 text-sm font-semibold ${failed ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>{feedback}</motion.p>}
      </form>
      <div className="rounded-ui border border-ui-line bg-ui-surface p-5 shadow-ui">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <PackageCheck className="h-5 w-5 text-emerald-700" /> Stok tarixçəsi
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {dayStats && dayStats.count > 0 && (
              <WhatsAppShareButton size="sm" label="WhatsApp-a göndər" text={stockMovementWhatsappText({
                title: intake ? 'Mal qəbulu xülasəsi' : 'Xarab olma xülasəsi',
                date,
                count: dayStats.count,
                totalIn: dayStats.totalIn,
                totalOut: dayStats.totalOut,
                costSum: dayStats.costSum,
              })} />
            )}
            <label className={field}>Bakı tarixi<input type="date" value={date} onChange={event => { if (event.target.value) { setDate(event.target.value); setPage(1); } }} /></label>
          </div>
        </div>
        {history.isPending && <p role="status" className="py-6 text-center text-sm text-slate-500">Yüklənir…</p>}
        {history.isError && <p role="alert" className="py-4 text-sm">Tarixçə yüklənmədi. <button className="underline" onClick={() => void history.refetch()}>Yenidən yoxla</button></p>}
        {history.data?.items.length === 0 && <p className="py-6 text-center text-sm text-slate-500">Bu tarixdə əməliyyat qeydə alınmayıb.</p>}
        <ul className="admin-movement-history divide-y divide-slate-100">
          {history.data?.items.map(row => {
            const item = inventory.data?.find(entry => entry.productId === row.productId);
            const packIndex = item?.variants.findIndex(entry => entry.id === row.variantId) ?? -1;
            const isIn = row.quantity > 0;
            return <li key={row.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
              <div className="min-w-0"><strong className="text-slate-900">{row.productName ?? item?.productName ?? row.productId}</strong>{row.variantName ? <> · {row.variantName}</> : item && packIndex >= 0 && <> · {variantLabels(item.variants)[packIndex]}</>}{row.notes && <p className="mt-0.5 text-slate-500">{row.notes}</p>}</div>
              <div className="text-right">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-black ${isIn ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                  {isIn ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                  {isIn ? '+' : ''}{row.quantity} {row.unit || "ədəd"}
                </span>
                <p className="mt-1 text-[11px] text-slate-500">{row.totalCost === null ? "Maya qeyd edilməyib" : `${row.totalCost} ₼`}{row.salePrice != null && ` · Qiymət ${row.previousPrice} → ${row.salePrice} ₼`}</p>
                <p className="text-[11px] font-semibold text-slate-600">{row.before} → <strong>{row.after}</strong></p>
                <time dateTime={row.createdAt} className="text-[10px] text-slate-400">{new Date(row.createdAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' })}</time>
              </div>
            </li>;
          })}
        </ul>
        {history.data && history.data.pagination.totalPages > 1 && (
          <nav aria-label="Stok tarixçəsi səhifələri" className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ui-line pt-4 text-sm">
            <button type="button" disabled={page === 1 || history.isFetching} onClick={() => setPage(current => current - 1)}
              className="min-h-10 rounded-lg border border-ui-line px-3 disabled:opacity-45">Əvvəlki</button>
            <span aria-live="polite">{page} / {history.data.pagination.totalPages}</span>
            <button type="button" disabled={page >= history.data.pagination.totalPages || history.isFetching} onClick={() => setPage(current => current + 1)}
              className="min-h-10 rounded-lg border border-ui-line px-3 disabled:opacity-45">Növbəti</button>
          </nav>
        )}
      </div>
    </section>
  );
}
