'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, Check, Mail, RotateCcw, Save, ShieldCheck, UserRound } from 'lucide-react';
import { PendingChangesGuard } from '@/components/common/PendingChangesGuard';
import { Input } from '@/components/atoms/input';
import { AccountDataExport } from '@/components/account/AccountDataExport';
import { useAuth } from '@/lib/auth-store';
import { requestJson, RequestError } from '@/lib/api/client';
import { DEFAULT_NOTIFICATIONS, profileUpdateSchema, type AccountPreferences } from '@/lib/account/contracts';
import { validationFields } from '@/lib/auth/schemas';
const NOTIFICATIONS = [
  { key: 'orderUpdates', title: 'Sifariş yenilikləri', text: 'Sifarişinizin vəziyyəti ilə bağlı məlumatlar', label: 'Sifariş' },
  { key: 'promotions', title: 'Kampaniya və təkliflər', text: 'Endirimlər və xüsusi kənd seçimləri', label: 'Təkliflər' },
  { key: 'newProducts', title: 'Yeni kənd nemətləri', text: 'Kataloqa yeni əlavə olunan məhsullar', label: 'Yeniliklər' },
  { key: 'newsletter', title: 'Süfrə məktubları', text: 'Mövsümi seçimlər və süfrə ideyaları', label: 'Məktublar' },
] as const;

export default function AccountSettingsPage() {
  const { user, fetchMe } = useAuth();
  const [draft, setDraft] = useState<AccountPreferences | null>(null);
  const [baseline, setBaseline] = useState<AccountPreferences | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const [version, setVersion] = useState<string>();
  const [conflict, setConflict] = useState(false);
  const locked = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    requestJson<{ preferences: AccountPreferences; version?: string }>('/api/account/preferences', { cache: 'no-store', signal: controller.signal }).then(({ preferences, version }) => {
      if (controller.signal.aborted) return;
      setError(''); setVersion(version); setConflict(false);
      const value = { ...preferences, phone: preferences.phone ?? '', notifications: preferences.notifications ?? DEFAULT_NOTIFICATIONS };
      setDraft(value); setBaseline(value);
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message || 'Ayarlar yüklənmədi'); });
    return () => controller.abort();
  }, [userId, loadKey]);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(baseline);
  useEffect(() => {
    if (!dirty) return;
    const handle = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', handle);
    return () => window.removeEventListener('beforeunload', handle);
  }, [dirty]);
  const update = (key: 'firstName' | 'lastName' | 'phone') => (value: string) => {
    setDraft(previous => previous ? { ...previous, [key]: value } : previous); setNotice(''); setFields(previous => ({ ...previous, [key]: '' }));
  };
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current || !draft) return;
    const parsed = profileUpdateSchema.safeParse(draft);
    if (!parsed.success) { setFields(validationFields(parsed.error.issues)); requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()); return; }
    locked.current = true; setSaving(true); setError(''); setNotice('');
    try {
      const { preferences, version: savedVersion } = await requestJson<{ preferences: AccountPreferences; version?: string }>('/api/account/preferences', { method: 'PUT', body: parsed.data, headers: version ? { 'If-Match': JSON.stringify(version) } : undefined });
      const value = { ...preferences, phone: preferences.phone ?? '', notifications: preferences.notifications ?? draft.notifications };
      setVersion(savedVersion); setConflict(false);
      setDraft(value); setBaseline(value); setNotice('Dəyişikliklər hesabınızda yadda saxlanıldı.'); await fetchMe();
    } catch (failure) {
      if (failure instanceof RequestError && failure.status === 412) setConflict(true);
      setError(failure instanceof Error ? failure.message : 'Dəyişikliklər saxlanmadı');
      if (failure instanceof RequestError) { setFields(failure.fields); requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()); }
    } finally { locked.current = false; setSaving(false); }
  }
  return <>
    <PendingChangesGuard dirty={dirty} onDiscard={() => { setDraft(baseline); setFields({}); }} />
    <header className="account-page-heading"><span className="account-eyebrow">ÖZÜNÜZƏ UYĞUNLAŞDIRIN</span><h1>Profil və seçimlər</h1><p>Şəxsi məlumatlarınız, bildirişləriniz və hesabınızın görünüşü bir yerdə.</p></header>
    {error && <div role="alert" className="account-alert error">{error}{!draft && <button onClick={() => setLoadKey(k => k + 1)}>Yenidən cəhd et</button>}</div>}
    {conflict && <div className="account-conflict" role="alert"><ShieldCheck size={21}/><div><strong>Başqa pəncərədə dəyişiklik edilib</strong><p>Dəyişiklikləriniz formadadır, serverdə saxlanılmayıb. Son versiyanı yükləmək formadakı məlumatları əvəz edəcək.</p></div><button type="button" onClick={() => { if (window.confirm('Bu formadakı dəyişikliklər silinsin və son versiya yüklənsin?')) setLoadKey(key => key + 1); }}>Son versiyanı yüklə</button></div>}
    {notice && <div role="status" className="account-alert success"><Check size={17}/>{notice}</div>}
    {!draft ? <div className="account-panel account-settings-loading" role="status"><UserRound size={25}/>{error ? 'Məlumatlar hazır deyil.' : 'Şəxsi ayarlarınız yüklənir…'}</div> : <>
      <section className="account-profile-preview"><span className="account-profile-monogram">{draft.firstName[0]}{draft.lastName[0]}</span><div><span className="account-eyebrow">SİZİN HESABINIZ</span><h2>{draft.firstName || 'Adınız'} {draft.lastName}</h2><p>{user?.email}</p></div><span className="account-profile-status"><Check size={13}/>{dirty ? 'Redaktə edilir' : 'Yadda saxlanılıb'}</span></section>
      <nav className="account-section-nav" aria-label="Ayar bölmələri"><a href="#profile-details"><UserRound size={15}/>Şəxsi məlumatlar</a><a href="#notification-details"><Bell size={15}/>Bildirişlər</a><a href="#privacy-details"><ShieldCheck size={15}/>Təhlükəsizlik</a></nav>
      <form ref={form} onSubmit={save} noValidate aria-busy={saving}><fieldset disabled={saving} className="account-form-sections">
        <section id="profile-details" className="account-panel"><div className="account-section-label"><UserRound size={20}/><div><h2>Şəxsi məlumatlar</h2><p>Sifariş zamanı sizinlə əlaqə üçün istifadə olunur.</p></div></div><div className="account-form-grid"><Input label="Ad" name="firstName" autoComplete="given-name" value={draft.firstName} onChange={update('firstName')} error={fields.firstName} maxLength={50} required/><Input label="Soyad" name="lastName" autoComplete="family-name" value={draft.lastName} onChange={update('lastName')} error={fields.lastName} maxLength={50} required/><Input label="Telefon" name="phone" type="tel" autoComplete="tel" value={draft.phone ?? ''} onChange={update('phone')} error={fields.phone} placeholder="+994 50 123 45 67" maxLength={24}/><Input label="Email" value={user?.email ?? ''} readOnly icon={<Mail size={17}/>} helper="Email hesabınıza giriş ünvanıdır."/></div></section>
        <section id="notification-details" className="account-panel"><div className="account-section-label"><Bell size={20}/><div><h2>Bildiriş seçimləri</h2><p>Hansı yeniliklərdən xəbər tutmaq istədiyinizi seçin.</p></div></div><div className="account-notification-summary"><span>{Object.values(draft.notifications).filter(Boolean).length} / {NOTIFICATIONS.length} seçim aktivdir</span><button type="button" onClick={() => { setDraft({ ...draft, notifications: { ...DEFAULT_NOTIFICATIONS } }); setNotice(''); }}>Standart seçimlərə qaytar</button></div>{NOTIFICATIONS.map(item => <label key={item.key} className="account-toggle-row"><span><strong>{item.title}</strong><small>{item.text}</small></span><input type="checkbox" role="switch" checked={draft.notifications[item.key]} onChange={event => { setDraft({ ...draft, notifications: { ...draft.notifications, [item.key]: event.target.checked } }); setNotice(''); }}/><i aria-hidden="true"/></label>)}<div className="account-settings-helper"><ShieldCheck size={15}/><p>Bu seçimlər yalnız “Yadda saxla” düyməsindən sonra hesabınızda tətbiq olunur.</p></div></section>
        <AccountDataExport />
        <section id="privacy-details" className="account-panel account-security-link"><ShieldCheck size={23}/><div><h2>Giriş məlumatlarınız sizə aiddir</h2><p>Şifrənizi ayrıca təhlükəsizlik bölməsindən yeniləyə bilərsiniz.</p></div><Link href="/account/security">Şifrə və təhlükəsizlik ↗</Link></section>
        <div className="account-save-bar"><span>{saving ? 'Saxlanılır…' : dirty ? 'Yadda saxlanmamış dəyişikliklər var' : 'Məlumatlarınız aktualdır'}</span><div><button type="button" className="account-secondary" disabled={!dirty} onClick={() => { setDraft(baseline); setNotice(''); setFields({}); setError(''); }}><RotateCcw size={15}/>Geri al</button><button className="account-primary" type="submit" disabled={!dirty || saving}><Save size={16}/>{saving ? 'Saxlanılır…' : 'Yadda saxla'}</button></div></div>
      </fieldset></form>
    </>}
  </>;
}
