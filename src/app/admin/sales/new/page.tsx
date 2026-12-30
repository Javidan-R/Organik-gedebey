'use client';

import { useRef, useState } from 'react';
import { Banknote, CreditCard, Minus, Plus, ReceiptText, Search, Trash2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { CashSalesReport } from '@/components/admin/sales/CashSalesReport';
import { useStorefrontCatalog } from '@/hooks/useStorefrontCatalog';
import { analyticsMoney } from '@/lib/analytics/contracts';
import { productOffer } from '@/lib/commerce/product-offer';
import { invalidateCommerce } from '@/lib/commerce/query-invalidation';
import { moneyCents } from '@/lib/commerce/rules';
import { adminFetch } from '@/lib/fetch-admin';
import type { Product } from '@/types/products';

type Method = 'cash' | 'card' | 'mixed';
type SelectedLine = { productId: string; variantId: string; qty: number };
type Receipt = { orderNumber: string; total: string; paid: string; change: string; items: { productName: string; variantName: string; qty: number; unit?: string; lineTotal: string }[] };

export default function NewSalePage() {
  const catalog = useStorefrontCatalog({ products: [] as Product[], categories: [] });
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<SelectedLine[]>([]);
  const [method, setMethod] = useState<Method>('cash');
  const [cash, setCash] = useState('');
  const [card, setCard] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const attempt = useRef<{ fingerprint: string; id: string } | null>(null);
  const [receipt, setReceipt] = useState<Receipt>();

  const products = catalog.data?.products ?? [];
  const availableProducts = products.filter(product => product.name.toLocaleLowerCase('az').includes(search.trim().toLocaleLowerCase('az')));
  const lines = selected.map(line => {
    const product = products.find(item => item.id === line.productId);
    const offer = product && productOffer(product, line.variantId);
    const valid = Boolean(offer?.available && offer.variant?.id === line.variantId);
    return { ...line, label: product?.name ?? 'Məhsul', variant: offer?.variant?.name, price: offer?.price ?? 0, stock: valid ? offer?.stock ?? 0 : 0 };
  });
  const subtotal = lines.reduce((sum, line) => sum + moneyCents(line.price) * line.qty, 0) / 100;
  const soldOut = lines.some(line => line.qty > line.stock);
  const cashAmount = method !== 'card' ? Number(cash || (method === 'cash' ? subtotal : 0)) : 0;
  const cardAmount = method !== 'cash' ? Number(card || (method === 'card' ? subtotal : 0)) : 0;

  function change(item: SelectedLine, delta: number, stock: number) {
    setReceipt(undefined);
    setSelected(current => {
      const line = current.find(entry => entry.variantId === item.variantId);
      const quantity = Math.min(100, stock, (line?.qty ?? 0) + delta);
      if (quantity <= 0) return current.filter(entry => entry.variantId !== item.variantId);
      return line ? current.map(entry => entry === line ? { ...entry, qty: quantity } : entry) : [...current, { ...item, qty: quantity }];
    });
  }

  async function submit() {
    if (submitting.current || !selected.length || soldOut) return;
    submitting.current = true;
    setPending(true);
    setError('');
    try {
      const payload = { items: selected, paymentMethod: method, cashAmount, cardAmount, expectedTotalCents: moneyCents(subtotal) };
      const fingerprint = JSON.stringify(payload);
      if (!attempt.current || attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, id: crypto.randomUUID() };
      const response = await adminFetch<{ receipt: Receipt }>('/api/sales', { method: 'POST', body: { ...payload, saleId: attempt.current.id } });
      attempt.current = null;
      setReceipt(response.receipt);
      setSelected([]);
      setCash('');
      setCard('');
      await invalidateCommerce(client);
      await client.invalidateQueries({ queryKey: ['sales-report'] });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Satış qeydə alınmadı';
      setError(message);
      if (message.includes('qiyməti dəyişdi')) void catalog.refetch();
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="admin-movement-hero rounded-2xl bg-emerald-950 p-4 text-white sm:p-6">
        <p className="text-sm font-semibold text-emerald-200">Mağaza kassası</p>
        <h1 className="mt-1 text-xl font-bold sm:text-2xl">Satış qeydiyyatı</h1>
        <p className="mt-1 hidden text-xs text-emerald-200/80 sm:block">Məhsul seçin, ödəniş üsulunu təyin edin və satışı saniyələr içində qeydə alın.</p>
      </header>
      <CashSalesReport />
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {receipt && <section className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4" aria-label="Satış qəbzi">
        <h2 className="flex items-center gap-2 font-bold"><ReceiptText size={19} /> Qəbz · {receipt.orderNumber}</h2>
        <ul>{receipt.items.map((item, index) => <li key={index} className="text-sm">{item.qty} {item.unit || 'ədəd'} × {item.productName} · {item.variantName} · {analyticsMoney(item.lineTotal)}</li>)}</ul>
        <p className="text-sm">Cəmi <strong>{analyticsMoney(receipt.total)}</strong> · Alınan {analyticsMoney(receipt.paid)} · Qalıq {analyticsMoney(receipt.change)}</p>
      </section>}
      <div className="admin-sale-layout">
        <section className="space-y-3 rounded-ui border border-ui-line bg-ui-surface p-3 sm:p-4">
          <label className="flex items-center gap-2 rounded-ui-sm bg-ui-tint px-3"><Search size={17} /><span className="sr-only">Məhsul axtar</span><input className="w-full py-3 text-sm outline-none" placeholder="Məhsul axtar" value={search} onChange={event => setSearch(event.target.value)} /></label>
          {catalog.isFetching && !products.length && <p role="status" className="text-sm">Kataloq yüklənir…</p>}
          {catalog.isError && <button type="button" className="text-sm underline" onClick={() => void catalog.refetch()}>Kataloqu yenidən yüklə</button>}
          {availableProducts.map(product => <div key={product.id} className="admin-sale-product">
            <h2 className="mb-2 text-sm font-bold">{product.name}</h2>
            <div className="flex flex-wrap gap-2">
              {product.variants?.map(variant => {
                const offer = productOffer(product, variant.id);
                const inCart = lines.some(l => l.variantId === variant.id);
                return <button type="button" key={variant.id} disabled={!offer.available || pending} data-on={inCart || undefined}
                  onClick={() => change({ productId: product.id, variantId: variant.id, qty: 1 }, 1, offer.stock)}
                  className="admin-sale-variant">{variant.name} · {analyticsMoney(offer.price)}</button>;
              })}
            </div>
          </div>)}
        </section>
        <section className="admin-sale-cart h-fit space-y-3 rounded-ui border border-ui-line bg-ui-surface p-4">
          <h2 className="font-bold">Cari satış</h2>
          {!lines.length && <p className="text-sm text-slate-600">Məhsul seçin.</p>}
          {lines.map(line => <div key={line.variantId} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-sm">
            <div className="min-w-0"><strong>{line.label}</strong><p className="text-xs text-slate-600">{line.variant} · {analyticsMoney(line.price)} · stok {line.stock}</p></div>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Miqdarı azalt" disabled={pending} onClick={() => change(line, -1, line.stock)} className="admin-sale-qty-btn"><Minus size={15} /></button>
              <span className="min-w-6 text-center font-bold">{line.qty}</span>
              <button type="button" aria-label="Miqdarı artır" disabled={pending || line.qty >= line.stock} onClick={() => change(line, 1, line.stock)} className="admin-sale-qty-btn"><Plus size={15} /></button>
              <button type="button" aria-label="Məhsulu çıxar" disabled={pending} onClick={() => change(line, -line.qty, line.stock)} className="admin-sale-qty-btn !border-red-200 !text-red-500"><Trash2 size={15} /></button>
            </div>
          </div>)}
          <p className="flex justify-between font-bold"><span>Cəmi</span><span>{analyticsMoney(subtotal)}</span></p>
          <form className="space-y-2" onSubmit={event => { event.preventDefault(); void submit(); }}>
            <label className="block text-sm">Ödəniş üsulu <select disabled={pending} value={method} onChange={event => { setMethod(event.target.value as Method); setCash(''); setCard(''); }} className="mt-1 w-full rounded-lg border p-2.5 sm:ml-2 sm:mt-0 sm:w-auto">
              <option value="cash">Nağd</option><option value="card">Kart</option><option value="mixed">Nağd və kart</option>
            </select></label>
            {method !== 'card' && <label className="flex items-center gap-2 text-sm"><Banknote size={16} /> Nağd <input type="number" min="0" step="0.01" value={cash} disabled={pending} onChange={event => setCash(event.target.value)} placeholder={method === 'cash' ? subtotal.toFixed(2) : '0.00'} className="w-28 rounded-lg border p-2" /></label>}
            {method !== 'cash' && <label className="flex items-center gap-2 text-sm"><CreditCard size={16} /> Kart <input type="number" min="0" step="0.01" value={card} disabled={pending} onChange={event => setCard(event.target.value)} placeholder={method === 'card' ? subtotal.toFixed(2) : '0.00'} className="w-28 rounded-lg border p-2" /></label>}
            {soldOut && <p className="text-sm text-red-800">Məhsul miqdarı stokdan çoxdur.</p>}
            <button type="submit" disabled={!lines.length || soldOut || pending} className="admin-sale-submit w-full px-4 py-3.5 font-semibold text-white disabled:opacity-50">{pending ? 'Qeydə alınır…' : 'Satışı qeydə al'}</button>
          </form>
        </section>
      </div>
    </div>
  );
}
