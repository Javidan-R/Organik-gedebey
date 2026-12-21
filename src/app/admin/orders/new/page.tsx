'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { adminFetch } from '@/lib/fetch-admin';

type Row = { id: number; productName: string; quantity: string; price: string };
const blankRow = (id: number): Row => ({ id, productName: '', quantity: '1', price: '' });

export default function NewOrderPage() {
  const router = useRouter();
  const [rows, setRows] = useState([blankRow(0)]);
  const [method, setMethod] = useState<'pickup' | 'delivery'>('pickup');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const nextId = useRef(1);
  const total = rows.reduce((sum, row) => sum + (Math.round((Number(row.price) || 0) * 100) * (Number(row.quantity) || 0)), 0);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    setError('');
    const fields = new FormData(event.currentTarget);
    try {
      const { order } = await adminFetch<{ order: { id: string } }>('/api/admin/orders/custom', {
        method: 'POST',
        body: {
          customerName: fields.get('name'), customerPhone: fields.get('phone'), deliveryMethod: method,
          address: fields.get('address') || undefined, note: fields.get('notes') || undefined,
          items: rows.map(row => ({ productName: row.productName, quantity: Number(row.quantity), price: Number(row.price) })),
        },
      });
      router.push(`/admin/orders/${order.id}`);
    } catch (problem) {
      lock.current = false;
      setSaving(false);
      setError(problem instanceof Error ? problem.message : 'Sifariş saxlanmadı.');
    }
  }

  function update(id: number, patch: Partial<Row>) {
    setRows(current => current.map(row => row.id === id ? { ...row, ...patch } : row));
  }

  const field = 'grid gap-1 text-sm font-semibold [&>input]:rounded-lg [&>input]:border [&>input]:p-2 [&>select]:rounded-lg [&>select]:border [&>select]:p-2';
  return <section className="admin-page-enter mx-auto max-w-4xl space-y-4">
    <header className="rounded-2xl bg-slate-950 p-4 text-white sm:p-6">
      <Link href="/admin/orders" className="text-sm text-emerald-200 underline">Sifarişlərə qayıt</Link>
      <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Əl ilə sifariş yarat</h1>
      <p className="mt-2 text-sm text-slate-300">Bu formadakı xüsusi məhsul sətirlərinin qiymətini özünüz qeyd edirsiniz. Kataloq stoku dəyişmir.</p>
    </header>
    <form onSubmit={save} className="rounded-ui border bg-ui-surface p-4 sm:p-5">
      <fieldset disabled={saving} className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={field}>Müştərinin adı<input name="name" autoComplete="off" required maxLength={200} /></label>
          <label className={field}>Telefon<input name="phone" type="tel" required maxLength={20} /></label>
          <label className={field}>Təhvil üsulu<select value={method} onChange={event => setMethod(event.target.value === 'delivery' ? 'delivery' : 'pickup')}><option value="pickup">Mağazadan götürmə</option><option value="delivery">Ünvana çatdırılma</option></select></label>
          {method === 'delivery' && <label className={field}>Ünvan<input name="address" required minLength={5} maxLength={1000} /></label>}
          <label className={field}>Qeyd<input name="notes" maxLength={1000} /></label>
        </div>
        <h2 className="text-lg font-bold">Məhsullar</h2>
        {rows.map((row, index) => <div key={row.id} className="grid items-end gap-3 rounded-ui-sm bg-ui-tint p-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
          <label className={field}>Məhsulun adı<input value={row.productName} required maxLength={200} onChange={event => update(row.id, { productName: event.target.value })} /></label>
          <label className={field}>Say<input type="number" required min={1} max={100} step={1} value={row.quantity} onChange={event => update(row.id, { quantity: event.target.value })} /></label>
          <label className={field}>Vahid qiyməti (₼)<input type="number" required min={0} max={99999999.99} step=".01" value={row.price} onChange={event => update(row.id, { price: event.target.value })} /></label>
          <button type="button" disabled={rows.length === 1} aria-label={`${index + 1}-ci sətri çıxar`} className="rounded-lg border px-3 py-2 disabled:opacity-40" onClick={() => setRows(current => current.filter(item => item.id !== row.id))}>Çıxar</button>
        </div>)}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" disabled={rows.length >= 50} className="underline disabled:opacity-40" onClick={() => { const id = nextId.current++; setRows(current => [...current, blankRow(id)]); }}>Məhsul sətri əlavə et</button>
          <strong>Cəmi {(total / 100).toFixed(2)} ₼</strong>
        </div>
        <button type="submit" className="rounded-xl bg-emerald-800 px-4 py-3 font-semibold text-white">{saving ? 'Saxlanılır…' : 'Sifarişi yarat'}</button>
      </fieldset>
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    </form>
  </section>;
}
