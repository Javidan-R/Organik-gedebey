'use client';

import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { RevokeSessions } from '@/components/account/RevokeSessions';
import { Input } from '@/components/atoms/input';
import { PasswordChecklist } from '@/components/auth/AuthExperience';
import { PasswordTools } from '@/components/auth/PasswordTools';
import { requestJson, RequestError } from '@/lib/api/client';
import { passwordSchema, validationFields } from '@/lib/auth/schemas';
type SecurityDetails = { email: string; phone: string | null; lastLoginAt: string | null };

export default function AccountSecurityPage() {
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [visible, setVisible] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [details, setDetails] = useState<SecurityDetails | null>(null);
  const [detailsError, setDetailsError] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const locked = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    requestJson<{ security: SecurityDetails }>('/api/account/security', { signal: controller.signal, cache: 'no-store' }).then(data => { if (!controller.signal.aborted) { setDetails(data.security); setDetailsError(false); } }).catch(() => { if (!controller.signal.aborted) setDetailsError(true); });
    return () => controller.abort();
  }, [loadKey]);
  const update = (key: keyof typeof values) => (value: string) => { setValues(previous => ({ ...previous, [key]: value })); setFields(previous => ({ ...previous, [key]: '' })); setMessage(''); };
  const focusInvalid = () => requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    const parsed = passwordSchema.safeParse(values.newPassword);
    const errors = parsed.success ? {} : validationFields(parsed.error.issues.map(issue => ({ ...issue, path: ['newPassword'] })));
    if (!values.currentPassword) errors.currentPassword = 'Cari şifrəni daxil edin';
    if (values.confirmPassword !== values.newPassword) errors.confirmPassword = 'Şifrələr uyğun gəlmir';
    if (values.currentPassword === values.newPassword && values.newPassword) errors.newPassword = 'Yeni şifrə fərqli olmalıdır';
    if (Object.keys(errors).length) { setFields(errors); focusInvalid(); return; }
    locked.current = true; setPending(true); setMessage('');
    try {
      await requestJson('/api/account/security', { method: 'POST', body: { currentPassword: values.currentPassword, newPassword: values.newPassword } });
      window.location.replace('/login?password=changed');
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : 'Şifrə dəyişmədi');
      if (failure instanceof RequestError) { setFields(failure.fields); focusInvalid(); }
      setPending(false); locked.current = false;
    }
  }
  const lastLogin = details?.lastLoginAt && Number.isFinite(new Date(details.lastLoginAt).getTime()) ? new Date(details.lastLoginAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku', dateStyle: 'medium', timeStyle: 'short' }) : null;
  return <>
    <header className="account-page-heading"><span className="account-eyebrow"><ShieldCheck size={14}/> HESABINIZA NƏZARƏT</span><h1>Şifrə və təhlükəsizlik</h1><p>Giriş məlumatlarınızı yoxlayın və şifrənizi bir yerdən yeniləyin.</p></header>
    <div className="account-security-banner"><ShieldCheck size={32}/><div><strong>Sizə məxsus hesab, sizə məxsus giriş.</strong><p>Şifrə dəyişdikdə mövcud girişlər ləğv edilir və yenidən giriş tələb olunur.</p></div></div>
    {detailsError ? <div className="account-alert error" role="status">Giriş xülasəsi yüklənmədi.<button onClick={() => { setDetailsError(false); setLoadKey(k => k + 1); }}>Yenidən cəhd et</button></div> : <div className="account-security-meta"><div><small>HESABIN EMAILİ</small><strong>{details?.email || 'Yüklənir…'}</strong></div><div><small>SON QEYDƏ ALINMIŞ GİRİŞ · BAKI VAXTI</small><strong>{details ? lastLogin || 'Giriş vaxtı qeydə alınmayıb' : 'Yüklənir…'}</strong></div></div>}
    <section className="account-panel"><div className="account-section-label"><KeyRound size={21}/><div><h2>Şifrəni dəyişin</h2><p>Cari şifrənizi təsdiqləyərək yeni şifrə seçin.</p></div></div>{message && <p role="alert" className="account-alert error">{message}</p>}<form ref={form} onSubmit={submit} noValidate aria-busy={pending}><fieldset disabled={pending} className="account-password-form"><Input name="currentPassword" label="Cari şifrə" type={visible ? 'text' : 'password'} autoComplete="current-password" value={values.currentPassword} onChange={update('currentPassword')} error={fields.currentPassword} maxLength={128} required/><Input name="newPassword" label="Yeni şifrə" type={visible ? 'text' : 'password'} autoComplete="new-password" value={values.newPassword} onChange={update('newPassword')} error={fields.newPassword} maxLength={72} required/><PasswordTools onGenerate={password => { setValues(previous => ({ ...previous, newPassword: password, confirmPassword: password })); setFields({}); }} /><PasswordChecklist value={values.newPassword}/><Input name="confirmPassword" label="Yeni şifrəni təkrarlayın" type={visible ? 'text' : 'password'} autoComplete="new-password" value={values.confirmPassword} onChange={update('confirmPassword')} error={fields.confirmPassword} maxLength={72} required/><button type="button" className="account-show-password" aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>} {visible ? 'Şifrələri gizlət' : 'Şifrələri göstər'}</button><button className="account-primary" type="submit" disabled={pending}><LockKeyhole size={17}/>{pending ? 'Şifrə yenilənir…' : 'Şifrəni yenilə'}</button></fieldset></form></section>
    <RevokeSessions/>
    <div className="account-security-tips"><span>01<strong>Fərqli şifrə seçin</strong><small>Başqa hesablarda istifadə etmədiyiniz şifrə olsun.</small></span><span>02<strong>Şifrə menecerindən istifadə edin</strong><small>Etibarlı menecer güclü şifrə yaratmağa kömək edir.</small></span><span>03<strong>Giriş məlumatlarını paylaşmayın</strong><small>Şifrənizi yalnız özünüz bilin.</small></span></div>
  </>;
}
