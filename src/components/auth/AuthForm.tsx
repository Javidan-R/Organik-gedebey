'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/atoms/input';
import { Button } from '@/components/atoms/button';
import { useAuth } from '@/lib/auth-store';
import { RequestError } from '@/lib/api/client';
import { loginSchema, signupSchema, validationFields } from '@/lib/auth/schemas';
import { safeReturnPath } from '@/lib/auth/contracts';
import { useAuthCooldown } from '@/hooks/useAuthCooldown';
import { AuthExperience, PasswordChecklist } from './AuthExperience';
import { PasswordTools } from './PasswordTools';

const emptyForm = { firstName: '', lastName: '', phone: '', email: '', password: '', confirmPassword: '' };
type Field = keyof typeof emptyForm;

/** One form contract for client validation, API field errors and password managers. */
export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const { remaining, startCooldown } = useAuthCooldown();
  const signupMode = mode === 'signup';
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const { login, signup, fetchMe, isAuthenticated, hasHydrated } = useAuth();
  const router = useRouter();
  const [values, setValues] = useState(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [rememberEmail, setRememberEmail] = useState(false);
  useEffect(() => {
    if (signupMode) return;
    try { const saved = localStorage.getItem('yaylaq.customer.email'); if (saved) { setValues(previous => ({ ...previous, email: saved })); setRememberEmail(true); } } catch {}
  }, [signupMode]);
  const [capsLock, setCapsLock] = useState(false);
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setReturnTo(safeReturnPath(params.get('next') || params.get('callbackUrl')));
    if (params.get('sessions') === 'revoked') setNotice('Bütün cihazlardakı girişləriniz ləğv edildi. Yenidən daxil ola bilərsiniz.');
    if (params.get('password') === 'changed') setNotice('Şifrəniz yeniləndi. Yeni şifrənizlə daxil olun.');
  }, []);
  useEffect(() => {
    if (hasHydrated && isAuthenticated && returnTo && !pending) router.replace(returnTo);
  }, [hasHydrated, isAuthenticated, returnTo, router, pending]);

  const update = (field: Field) => (value: string) => {
    setValues(previous => ({ ...previous, [field]: value }));
    setErrors(previous => { const next = { ...previous }; delete next[field]; return next; });
    setMessage('');
  };
  const showErrors = (fields: Record<string, string>) => {
    setErrors(fields);
    requestAnimationFrame(() => {
      const first = Object.keys(fields)[0];
      if (first) formRef.current?.querySelector<HTMLInputElement>(`[name="${CSS.escape(first)}"]`)?.focus();
    });
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting.current || remaining > 0) return;
    setMessage('');
    const parsed = (signupMode ? signupSchema : loginSchema).safeParse(values);
    const fields = parsed.success ? {} : validationFields(parsed.error.issues);
    if (signupMode && values.password !== values.confirmPassword) fields.confirmPassword = 'Şifrələr uyğun gəlmir';
    if (Object.keys(fields).length) { showErrors(fields); return; }
    submitting.current = true; setPending(true); setErrors({});
    try {
      if (signupMode) {
        const data = signupSchema.parse(values);
        await signup(data);
      } else {
        const data = loginSchema.parse(values);
        await login(data.email, data.password);
      }
      if (!signupMode) {
        try { if (rememberEmail) localStorage.setItem('yaylaq.customer.email', loginSchema.parse(values).email); else localStorage.removeItem('yaylaq.customer.email'); } catch {}
      }
      await fetchMe();
      router.replace(returnTo ?? '/account'); router.refresh();
    } catch (error) {
      startCooldown(error);
      if (error instanceof RequestError && Object.keys(error.fields).length) showErrors(error.fields);
      setMessage(error instanceof Error ? error.message : 'Bağlantını yoxlayıb yenidən cəhd edin.');
    } finally { submitting.current = false; setPending(false); }
  };

  return (
    <AuthExperience kind={signupMode ? 'signup' : 'login'}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">{signupMode ? 'İlk addım' : 'Yenidən xoş gördük'}</p>
          <h2 className="text-3xl font-semibold tracking-tight text-slate-900">{signupMode ? 'Hesabınızı yaradın' : 'Hesabınıza daxil olun'}</h2>
          <p className="mb-8 mt-3 text-sm leading-6 text-slate-500">{signupMode ? 'Yalnız lazım olan məlumatlar. Bir neçə addımda hazırdır.' : 'Sifarişlərinizə və yadda saxladığınız seçimlərə davam edin.'}</p>
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-[#dbe4d3] bg-[#f0f4e9] p-1" aria-label="Giriş və qeydiyyat"><Link href={`/login?next=${encodeURIComponent(returnTo ?? '/account')}`} aria-current={!signupMode ? 'page' : undefined} className={`min-h-11 rounded-lg p-3 text-center text-xs font-bold ${!signupMode ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-500'}`}>Hesaba giriş</Link><Link href={`/signup?next=${encodeURIComponent(returnTo ?? '/account')}`} aria-current={signupMode ? 'page' : undefined} className={`min-h-11 rounded-lg p-3 text-center text-xs font-bold ${signupMode ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-500'}`}>Yeni hesab</Link></div>
          {returnTo && returnTo !== '/account' && <div className="auth-journey-note">Girişdən sonra başladığınız səhifəyə qayıdacaqsınız.</div>}
          {notice && <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}
          {message && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800">{message}</div>}
          {remaining > 0 && <p role="status" className="auth-cooldown">Yenidən cəhd üçün {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')} gözləyin.</p>}
          <form ref={formRef} onSubmit={submit} onKeyUp={event => setCapsLock(event.getModifierState('CapsLock'))} noValidate aria-busy={pending} className="space-y-4">
            <fieldset disabled={pending || !ready} className="space-y-4 disabled:opacity-70">
              <legend className="sr-only">{signupMode ? 'Qeydiyyat məlumatları' : 'Giriş məlumatları'}</legend>
              {signupMode && <>
                <div className="auth-form-section-label">01 · Şəxsi məlumatlar</div>
                <div className="grid gap-4 sm:grid-cols-2"><Input name="firstName" label="Ad" autoComplete="given-name" value={values.firstName} onChange={update('firstName')} error={errors.firstName} maxLength={50} required /><Input name="lastName" label="Soyad" autoComplete="family-name" value={values.lastName} onChange={update('lastName')} error={errors.lastName} maxLength={50} required /></div>
                <Input name="phone" label="Telefon (istəyə görə)" type="tel" autoComplete="tel" inputMode="tel" placeholder="+994 50 123 45 67" value={values.phone} onChange={update('phone')} error={errors.phone} maxLength={24} />
              </>}
              {signupMode && <div className="auth-form-section-label">02 · Giriş məlumatları</div>}
              <Input name="email" label="Email" type="email" autoComplete={signupMode ? "email" : "username"} autoCapitalize="none" spellCheck={false} value={values.email} onChange={update('email')} error={errors.email} maxLength={254} required />
              <Input name="password" label="Şifrə" type={showPassword ? 'text' : 'password'} autoComplete={signupMode ? 'new-password' : 'current-password'} value={values.password} onChange={update('password')} error={errors.password} maxLength={signupMode ? 72 : 128} required
                className="pr-12" suffix={<button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Şifrəni gizlət' : 'Şifrəni göstər'} aria-pressed={showPassword} className="rounded-lg p-2.5 text-slate-500 hover:bg-slate-100">{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>} />
              {capsLock && <p role="status" className="text-xs text-amber-700">Caps Lock aktivdir.</p>}
              {signupMode ? <>
                <PasswordTools onGenerate={password => { setValues(previous => ({ ...previous, password, confirmPassword: password })); setErrors(previous => ({ ...previous, password: '', confirmPassword: '' })); }} />
                <PasswordChecklist value={values.password} />
                <Input name="confirmPassword" label="Şifrəni təkrarlayın" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={values.confirmPassword} onChange={update('confirmPassword')} error={errors.confirmPassword} maxLength={72} required />
              </> : <div className="text-right"><Link href="/forgot-password" className="text-sm font-medium text-emerald-700 hover:underline">Şifrəni unutmusunuz?</Link></div>}
              {!signupMode && <label className="auth-remember"><input type="checkbox" checked={rememberEmail} onChange={event => { setRememberEmail(event.target.checked); if (!event.target.checked) { try { localStorage.removeItem('yaylaq.customer.email'); } catch {} } }} /><span>Emaili bu cihazda yadda saxla<small>Şifrə yadda saxlanılmır. Ortaq cihazda seçməyin.</small></span></label>}
              <Button type="submit" fullWidth loading={pending} disabled={pending || !ready || remaining > 0} loadingText={signupMode ? 'Hesab yaradılır…' : 'Giriş edilir…'} className="!rounded-xl !bg-[#193e32] !py-3.5 !text-white">{signupMode ? 'Hesab yarat' : 'Daxil ol'}<ArrowRight className="ml-2 h-4 w-4" /></Button>
            </fieldset>
          </form>
          <p className="mt-7 border-t border-slate-200 pt-6 text-center text-sm text-slate-500">{signupMode ? 'Artıq hesabınız var?' : 'Hələ hesabınız yoxdur?'}{' '}<Link href={`${signupMode ? '/login' : '/signup'}?next=${encodeURIComponent(returnTo ?? '/account')}`} className="font-semibold text-emerald-800 hover:underline">{signupMode ? 'Daxil olun' : 'Qeydiyyatdan keçin'}</Link></p>
    </AuthExperience>
  );
}
