'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import { applyMovement } from '@/lib/retail/accounting';
import { fixed, entrySchema } from '@/lib/retail/contracts';
import { X } from 'lucide-react';
import { commandSchema, damageReasons, expenseCategories, kindLabels, units, type Command, type Kind } from '@/lib/retail/contracts';
import { formatMoney, type Entry, type Stock } from './types';

export type Send = (command: Omit<Extract<Command, { action: 'add' }>, 'requestId'>
  | Omit<Extract<Command, { action: 'edit' }>, 'requestId'>
  | Omit<Extract<Command, { action: 'delete' }>, 'requestId'>
  | Omit<Extract<Command, { action: 'product' }>, 'requestId'>
  | Omit<Extract<Command, { action: 'close' }>, 'requestId'>
  | Omit<Extract<Command, { action: 'settings' }>, 'requestId'>) => Promise<void>;

const fileAsData = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error('Şəkil oxunmadı.'));
  reader.readAsDataURL(file);
});

export function EntryEditor({ kind, row, products, today, defaultDay, lockedThrough, send, close }:
  { kind: Kind; row?: Entry; products: Stock[]; today: string; defaultDay: string; lockedThrough: string | null; send: Send; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [addingProduct, setAddingProduct] = useState(false);
  const [busy, setBusy] = useState(false);
  const [entryDraft, setEntryDraft] = useState<Record<string, FormDataEntryValue>>({});
  const [draft, setDraft] = useState<Record<string, FormDataEntryValue>>({});
  const day = String(draft.day ?? row?.day ?? defaultDay);
  const product = String(draft.productId ?? row?.product_id ?? '');
  const basis = useQuery({
    queryKey: ['retail-basis', product, day, row?.id, row?.version],
    enabled: !addingProduct && kind === 'damage' && Boolean(product && day),
    queryFn: ({ signal }) => adminFetch<{ quantity: string; value: string }>(
      '/api/admin/retail?' + new URLSearchParams({ view: 'basis', day, product, ...(row && { entry: row.id }) }), { signal }),
  });
  const [error, setError] = useState('');
  // Ümumi alış: məhsul göstərmədən cəmi məbləğ ("filankəsdən 100 manatlıq mal aldım").
  const [general, setGeneral] = useState(() => kind === 'receipt' && Boolean(row && row.product_id === null));
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const values = Object.fromEntries(fields);
    setBusy(true);
    setError('');
    try {
      if (addingProduct) {
        await send({ action: 'product', name: String(values.name), unit: values.unit as typeof units[number], category: String(values.productCategory), minimum: String(values.minimum) });
        setDraft(entryDraft);
        setAddingProduct(false);
        return;
      }
      const file = fields.get('photo');
      let photo: string | null | undefined = fields.has('removePhoto') ? null : undefined;
      if (file instanceof File && file.size) {
        if (file.size > 1_048_576) throw new Error('Şəkil 1 MB-dan böyükdür.');
        photo = await fileAsData(file);
      }
      if (kind === 'receipt' && general) {
        delete values.productId;
        delete values.quantity;
        (values as Record<string, unknown>).general = true;
      } else {
        delete values.general;
      }
      const reason = row ? window.prompt('Qeyd dəyişəcək. Dəyişiklik səbəbini yazın.')?.trim() : undefined;
      if (row && !reason) return;
      const result = commandSchema.safeParse({
        action: row ? 'edit' : 'add', requestId: crypto.randomUUID(), id: row?.id, version: row?.version, reason,
        entry: { ...values, ...(kind === 'sale' && { discount: values.discount || '0' }), kind, photo },
      });
      if (!result.success || (result.data.action !== 'edit' && result.data.action !== 'add')) {
        throw new Error('Sahələri yoxlayın. Məbləğlər üçün 2, miqdar üçün 3 onluq rəqəmə qədər yazın.');
      }
      const { requestId: _requestId, ...command } = result.data;
      await send(command);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Qeyd saxlanmadı.');
    } finally {
      setBusy(false);
    }
  }

  const generalPrice = kind === 'receipt' && general ? draft.price ?? (row ? String(Number(row.price) / 100) : '') : '';
  const previewInput = kind === 'receipt' && general ? null : entrySchema.safeParse({
    kind, day, productId: product, quantity: draft.quantity ?? (row ? String(Number(row.quantity) / 1000) : ''),
    price: draft.price ?? (row ? String(Number(row.price) / 100) : ''),
    discount: draft.discount === '' ? '0' : draft.discount ?? (row ? String(Number(row.discount) / 100) : '0'),
    category: draft.category ?? row?.category, supplier: draft.supplier,
  });
  let preview: bigint | null = null;
  let previewError = '';
  let previewDiscount = 0n;
  if (kind === 'receipt' && general && generalPrice) {
    try { preview = fixed(String(generalPrice), 2); } catch { previewError = 'Məbləği düzgün yazın.'; }
  } else if (!addingProduct && previewInput?.success && kind !== 'expense' && (kind !== 'damage' || basis.data)) {
    const values = previewInput.data;
    try {
      const quantity = 'quantity' in values && values.quantity ? fixed(values.quantity, 3) : 0n;
      if (quantity > 0n || kind === 'stock') {
        const stock = basis.data ? { quantity: BigInt(basis.data.quantity), value: BigInt(basis.data.value) } : undefined;
        const movement = {
          kind, quantity, price: 'price' in values && values.price ? fixed(values.price, 2) : 0n,
          discount: values.kind === 'sale' ? fixed(values.discount, 2) : 0n,
        };
        // A sale preview only needs the entered price and discount.
        const next = applyMovement(movement, kind === 'sale' ? { quantity, value: 0n } : stock);
        preview = kind === 'damage' ? next.cost : next.amount;
        previewDiscount = movement.discount;
      }
    } catch (err) {
      previewError = err instanceof Error ? err.message : '';
    }
  }

  const min = lockedThrough ? new Date(Date.parse(lockedThrough) + 86_400_000).toISOString().slice(0, 10) : undefined;
  const category = kind === 'expense' ? expenseCategories : damageReasons;
  return <dialog ref={dialog} className="retail-editor" aria-labelledby="retail-editor-title" onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <header><div><h2 id="retail-editor-title">{addingProduct ? 'Yeni məhsul' : row ? 'Qeydi düzəlt' : kindLabels[kind]}</h2></div>
      <button type="button" className="retail-icon-button" onClick={close} disabled={busy} aria-label="Formu bağla"><X size={20}/></button>
    </header>
    <form key={String(addingProduct)} onSubmit={save} onChange={event => setDraft(Object.fromEntries(new FormData(event.currentTarget)))}>
      {addingProduct ? <>
        <label>Məhsulun adı<input name="name" maxLength={120} required /></label>
        <label>Məhsul kateqoriyası<input name="productCategory" maxLength={120} required /></label>
        <label>Ölçü vahidi<select name="unit">{units.map(unit => <option key={unit}>{unit}</option>)}</select></label>
        <label>Minimum stok<input name="minimum" inputMode="decimal" defaultValue="0" required /></label>
      </> : <>
        <label>Tarix<input type="date" name="day" min={min} max={today} defaultValue={day} required /></label>
        {kind === 'receipt' && <label className="retail-checkbox retail-general-toggle">
          <input type="checkbox" checked={general} onChange={event => setGeneral(event.target.checked)} />
          Ümumi alış — məhsul göstərmədən cəmi məbləğ
        </label>}
        {kind !== 'expense' && !(kind === 'receipt' && general) && <>
          <label>Məhsul<select name="productId" defaultValue={product} required>
            <option value="" disabled>Məhsul seçin</option>{products.map(product => <option value={product.id} key={product.id}>{product.name} · {product.unit}</option>)}
          </select></label>
          {(kind === 'receipt' || kind === 'stock') && <button className="retail-secondary" type="button" onClick={() => { setEntryDraft(draft); setAddingProduct(true); }}>Yeni məhsul yarat</button>}
          <label>Miqdar<input name="quantity" inputMode="decimal" placeholder="0" defaultValue={String(draft.quantity ?? (row ? Number(row.quantity) / 1000 : ''))} required /></label>
        </>}
        {kind !== 'damage' && <label>{kind === 'expense' || (kind === 'receipt' && general) ? 'Ümumi məbləğ (₼)' : kind === 'sale' ? 'Vahid satış qiyməti (₼)' : 'Vahid maya dəyəri (₼)'}<input name="price" inputMode="decimal" placeholder="0,00" defaultValue={String(draft.price ?? (row ? Number(row.price) / 100 : ''))} required /></label>}
        {kind === 'receipt' && <label>{general ? 'Kimdən alındı (təchizatçı)' : 'Təchizatçı'}<input name="supplier" maxLength={120} defaultValue={String(draft.supplier ?? row?.supplier ?? '')} /></label>}
        {kind === 'sale' && <label>Ümumi endirim (₼)<input name="discount" inputMode="decimal" defaultValue={String(draft.discount ?? (row ? Number(row.discount) / 100 : 0))} /></label>}
        {(kind === 'expense' || kind === 'damage') && <label>{kind === 'expense' ? 'Kateqoriya' : 'Səbəb'}
          <select name="category" defaultValue={row?.category ?? ''} required><option disabled value="">Seçin</option>
            {Object.entries(category).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select></label>}
        {kind === 'damage' && <label>Şəkil · maksimum 1 MB<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" /></label>}
        {kind === 'damage' && row?.has_photo && <label className="retail-checkbox"><input type="checkbox" name="removePhoto"/>Əvvəlki şəkli sil</label>}
        <label>Qeyd<textarea name="note" maxLength={500} rows={3} defaultValue={String(draft.note ?? row?.note ?? '')} /></label>
      </>}
      {preview !== null && <output aria-live="polite" className="retail-preview">{kind === 'sale' ? 'Xalis satış' : kind === 'damage' ? 'Xarab itkisi' : 'Ümumi dəyər'} <strong>{formatMoney(preview)}</strong>
        {kind === 'sale' && <small>Endirimsiz {formatMoney(preview + previewDiscount)}</small>}</output>}
      {(previewError || (!addingProduct && basis.error?.message)) && <p role="status" className="retail-error">{previewError || basis.error?.message}</p>}
      {error && <p role="alert" className="retail-error">{error}</p>}
      <div className="retail-form-actions">
        {addingProduct && <button type="button" className="retail-secondary" onClick={() => { setDraft(entryDraft); setAddingProduct(false); }} disabled={busy}>Geri</button>}
        <button className="retail-primary" disabled={busy}>{busy ? 'Saxlanır…' : 'Saxla'}</button>
      </div>
    </form>
  </dialog>;
}
