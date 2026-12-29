'use client';

import { useHydrated } from '@/hooks/useHydrated';
import { useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Clock, Eye, EyeOff, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { Input } from '@/components/atoms/input';
import { requestJson, RequestError } from '@/lib/api/client';
import { emailSchema, passwordSchema, adminPasswordSchema, validationFields } from '@/lib/auth/schemas';
import { AuthExperience, PasswordChecklist } from './AuthExperience';
import { PasswordTools } from './PasswordTools';
import { useAuthCooldown } from '@/hooks/useAuthCooldown';

export function RecoveryForm({ mode }: { mode: 'forgot' | 'reset' }) {
  const params = useSearchParams();
  const { remaining, startCooldown } = useAuthCooldown();
  const ready = useHydrated();
  const reset = mode === 'reset';
  const token = params.get('token');
  const admin = params.get('context') === 'admin';
  const loginHref = admin ? '/admin/login' : '/login';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const locked = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const invalid = (errors: Record<string, string>) => {
    setFields(errors);
    requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current || remaining > 0) return;
    setError('');
    const result = reset ? (admin ? adminPasswordSchema : passwordSchema).safeParse(password) : emailSchema.safeParse(email);
    const errors = result.success ? {} : validationFields(result.error.issues.map(issue => ({ ...issue, path: [reset ? 'password' : 'email'] })));
    if (reset && password !== confirm) errors.confirm = 'Şifrələr uyğun gəlmir';
    if (Object.keys(errors).length) { invalid(errors); return; }
    if (reset && !token) { setError('Bərpa linki yoxdur. Yeni link tələb edin.'); return; }
    locked.current = true; setPending(true); setFields({});
    try {
      await requestJson(reset ? '/api/auth/reset-password' : '/api/auth/forgot-password', {
        method: 'POST', body: reset ? { token, password } : { email: emailSchema.parse(email) },
      });
      setSuccess(true); setPassword(''); setConfirm('');
    } catch (failure) {
      startCooldown(failure);
      setError(failure instanceof Error ? failure.message : 'Sorğu alınmadı. Yenidən cəhd edin.');
      if (failure instanceof RequestError && Object.keys(failure.fields).length) invalid(failure.fields);
    } finally { locked.current = false; setPending(false); }
  }
  return <AuthExperience kind="recovery">
    <span className="auth-eyebrow">{reset ? 'YENİ ŞİFRƏ, YENİ GİRİŞ' : 'HESABIN BƏRPASI'}</span>
    <h2>{success ? reset ? 'Şifrəniz yeniləndi' : 'Emailinizi yoxlayın' : reset ? 'Yeni şifrə seçin' : 'Şifrənizi unutmusunuz?'}</h2>
    <p className="auth-form-description">{reset ? 'Hesabınız üçün yeni, başqa yerdə istifadə etmədiyiniz şifrə seçin.' : 'Hesabınızla əlaqəli email ünvanını daxil edin.'}</p>
    {success ? <div className="auth-recovery-result"><span className="auth-result-mark">{reset ? <ShieldCheck size={28}/> : <Mail size={28}/>}</span><h3>{reset ? 'Yenidən daxil olmağa hazırsınız.' : 'Növbəti addım emailinizdədir.'}</h3>{reset ? <><p>Əvvəlki girişlər ləğv edildi. Yeni şifrənizlə hesabınıza daxil olun.</p><Link className="auth-action mt-6" href={`${loginHref}?password=changed`}>Hesaba daxil ol <ArrowRight size={18}/></Link><Link className="auth-text-link mt-3" href={`${admin ? '/login' : '/admin/login'}?password=changed`}>{admin ? 'Müştəri hesabına giriş' : 'Əməkdaş hesabına giriş'} <ArrowRight size={15}/></Link></> : <><p>Bu ünvanla aktiv hesab varsa, şifrə bərpası üçün email göndəriləcək.</p><strong className="auth-result-email">{emailSchema.parse(email)}</strong><p>Gələnlər və spam qovluğunu yoxlayın. Sorğunu təkrarlamazdan əvvəl bir qədər gözləyin.</p><p className="auth-result-time"><Clock size={16}/>Bərpa linki 15 dəqiqə ərzində etibarlıdır.</p><button type="button" className="auth-text-link" onClick={() => { setSuccess(false); setFields({}); }}>Başqa email ünvanı ilə yoxla <ArrowRight size={15}/></button></>}</div> : reset && !token ? <div className="auth-recovery-result"><span className="auth-result-mark"><KeyRound size={27}/></span><h3>Bərpa linki tələb olunur</h3><p>Emailinizdəki linkdən daxil olun və ya yenisini tələb edin.</p><Link className="auth-action mt-6" href="/forgot-password">Yeni bərpa linki al <ArrowRight size={17}/></Link></div> : <>
      {error && <div className="auth-notice auth-notice-error" role="alert">{error}</div>}
      {remaining > 0 && <p role="status" className="auth-cooldown">Yeni cəhd üçün {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')} gözləyin.</p>}
      <form ref={form} onSubmit={submit} noValidate aria-busy={pending}><fieldset disabled={pending || !ready || remaining > 0} className="space-y-4">
        {reset ? <><Input name="password" label="Yeni şifrə" type={visible ? 'text' : 'password'} autoComplete="new-password" required maxLength={72} value={password} onChange={value => { setPassword(value); setFields(p => ({ ...p, password: '' })); setError(''); }} error={fields.password} className="pr-12" suffix={<button type="button" className="flex h-11 w-11 items-center justify-center text-slate-500" onClick={() => setVisible(v => !v)} aria-pressed={visible} aria-label={visible ? 'Şifrəni gizlət' : 'Şifrəni göstər'}>{visible ? <EyeOff size={19}/> : <Eye size={19}/>}</button>}/><PasswordTools onGenerate={value => { setPassword(value); setConfirm(value); setFields({}); }} /><PasswordChecklist admin={admin} value={password}/><Input name="confirm" label="Yeni şifrəni təkrarlayın" type={visible ? 'text' : 'password'} autoComplete="new-password" maxLength={72} required value={confirm} onChange={value => { setConfirm(value); setFields(p => ({ ...p, confirm: '' })); }} error={fields.confirm}/></> : <Input name="email" label="Email ünvanı" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required value={email} onChange={value => { setEmail(value); setFields({}); setError(''); }} error={fields.email} placeholder="adiniz@example.com" icon={<Mail size={18}/>}/>}
        <button className="auth-action" type="submit" disabled={pending || !ready || remaining > 0}>{pending ? 'Sorğu göndərilir…' : reset ? 'Yeni şifrəni yadda saxla' : 'Bərpa linki göndər'}{success ? <Check size={18}/> : <ArrowRight size={18}/>}</button>
      </fieldset></form></>}
    <div className="auth-recovery-links"><Link href={loginHref} className="auth-text-link"><ArrowLeft size={15}/>Girişə qayıt</Link>{reset && !success && <Link href="/forgot-password" className="auth-text-link">Yeni link tələb et</Link>}</div>
  </AuthExperience>;
}
