'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { MapPin, Save } from 'lucide-react';
import { Input } from '@/components/atoms/input';
import { PendingChangesGuard } from '@/components/common/PendingChangesGuard';
import { addressSchema, type AddressDraft } from '@/lib/account/addresses';
import { requestJson, RequestError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth-store';
import { validationFields } from '@/lib/auth/schemas';

const empty: AddressDraft = { type: 'HOME', label: '', fullName: '', phone: '', city: 'Bakı', district: '', street: '', building: '', apartment: '', notes: '', isDefault: false };
export function AddressEditor({ id }: { id?: string }) {
  const router = useRouter();
  const { user, fetchMe } = useAuth();
  const query = useQuery({
    queryKey: ['account-address', user?.id, id],
    enabled: Boolean(user?.id && id),
    queryFn: ({ signal }) => requestJson<{ address: AddressDraft }>(
      `/api/account/addresses/${id}`, { signal, cache: 'no-store' },
    ),
    retry: false,
  });
  const ready = Boolean(user && (!id || query.data));
  const [savedDraft, setBaseline] = useState<AddressDraft>();
  const source = id ? query.data?.address : { fullName: user?.name, phone: user?.phone };
  const baseline = savedDraft ?? Object.fromEntries(
    Object.entries(empty).map(([key, fallback]) => [key, (source as Partial<AddressDraft> | undefined)?.[key as keyof AddressDraft] ?? fallback]),
  ) as AddressDraft;
  const [override, setDraft] = useState<Partial<AddressDraft>>({});
  const draft = { ...baseline, ...override };
  const [submitError, setError] = useState('');
  const error = submitError || (query.error instanceof Error ? query.error.message : '');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const dirty = ready && JSON.stringify(draft) !== JSON.stringify(baseline);
  const change = (key: keyof AddressDraft, value: string | boolean) => { setDraft(previous => ({ ...previous, [key]: value })); setFields(previous => ({ ...previous, [key]: '' })); };
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (locked.current) return;
    const parsed = addressSchema.safeParse(draft);
    if (!parsed.success) { setFields(validationFields(parsed.error.issues)); requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()); return; }
    locked.current = true; setSaving(true); setError('');
    try {
      await requestJson(id ? `/api/account/addresses/${id}` : '/api/account/addresses', { method: id ? 'PATCH' : 'POST', body: parsed.data });
      setBaseline(draft); await fetchMe(); router.replace('/account/addresses');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Ünvan saxlanmadı'); if (failure instanceof RequestError) setFields(failure.fields); }
    finally { locked.current = false; setSaving(false); }
  }
  return <>
    <PendingChangesGuard dirty={dirty && !saving} onDiscard={() => setDraft({})}/>
    <header className="account-page-heading"><span className="account-eyebrow">ÇATDIRILMA MƏLUMATLARI</span><h1>{id ? 'Ünvanı redaktə edin' : 'Yeni ünvan'}</h1><p>Sifarişinizin sizə rahat çatması üçün dəqiq məlumat daxil edin.</p></header>
    {error && <div className="account-alert error" role="alert">{error}{!ready && <button onClick={() => void query.refetch()}>Yenidən cəhd et</button>}</div>}
    {!ready ? <div className="account-panel" role="status">Ünvan hazırlanır…</div> : <form ref={form} onSubmit={save} noValidate><fieldset disabled={saving} className="account-form-sections">
      <section className="account-panel"><div className="account-section-label"><MapPin size={22}/><div><h2>Çatdırılma ünvanı</h2><p>Şəxsi ünvanlarınızı yalnız hesabınızdan idarə edə bilərsiniz.</p></div></div><div className="account-form-grid">
        <label className="address-select">Ünvan növü<select value={draft.type} onChange={event => change('type', event.target.value)}><option value="HOME">Ev</option><option value="WORK">İş</option><option value="OTHER">Digər</option></select></label>
        <Input label="Ünvan adı" value={draft.label} onChange={value => change('label', value)} maxLength={100} placeholder="Məsələn: Evim" error={fields.label}/>
        <Input label="Ad və soyad" autoComplete="name" value={draft.fullName} onChange={value => change('fullName', value)} required error={fields.fullName} maxLength={200}/>
        <Input label="Telefon" type="tel" autoComplete="tel" value={draft.phone} onChange={value => change('phone', value)} required error={fields.phone} maxLength={24}/>
        <Input label="Şəhər" autoComplete="address-level2" value={draft.city} onChange={value => change('city', value)} required error={fields.city} maxLength={100}/>
        <Input label="Rayon / qəsəbə" value={draft.district} onChange={value => change('district', value)} maxLength={100}/>
        <Input label="Küçə və dəqiq ünvan" autoComplete="address-line1" value={draft.street} onChange={value => change('street', value)} required error={fields.street} maxLength={255}/>
        <Input label="Bina" value={draft.building} onChange={value => change('building', value)} maxLength={50}/>
        <Input label="Mənzil" value={draft.apartment} onChange={value => change('apartment', value)} maxLength={50}/>
        <Input label="Çatdırılma qeydi" value={draft.notes} onChange={value => change('notes', value)} maxLength={1000}/>
      </div><label className="account-toggle-row"><span><strong>Əsas ünvan</strong><small>Növbəti sifarişlər üçün əsas seçim kimi saxla</small></span><input type="checkbox" role="switch" checked={draft.isDefault} onChange={event => change('isDefault', event.target.checked)}/><i aria-hidden="true"/></label></section>
      <div className="account-save-bar"><Link href="/account/addresses" className="account-secondary">Ünvanlara qayıt</Link><button className="account-primary" type="submit" disabled={saving || (!!id && !dirty)}><Save size={16}/>{saving ? 'Saxlanılır…' : 'Ünvanı yadda saxla'}</button></div>
    </fieldset></form>}
  </>;
}
