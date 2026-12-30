'use client';

import { useStoredText } from '@/hooks/useBrowserValue';
import { useHydrated } from '@/hooks/useHydrated';
import { adminRoleHome, requirePermissionPage } from '@/lib/auth/page-permissions';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from 'lucide-react';
import { AuthExperience } from '@/components/auth/AuthExperience';
import { Input } from '@/components/atoms/input';
import { requestJson, RequestError } from '@/lib/api/client';
import { loginSchema, validationFields } from '@/lib/auth/schemas';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useAuthCooldown } from '@/hooks/useAuthCooldown';
import { safeReturnPath } from '@/lib/auth/contracts';

function AdminLoginForm() {
  const { remaining, startCooldown } = useAuthCooldown();
  const { user: existingAdmin, checking } = useAdminAuth({ fresh: true });
  const params = useSearchParams();
  const ready = useHydrated();
  const storedEmail = useStoredText('yaylaq.admin.email');
  const [emailOverride, setEmail] = useState<string>();
  const email = emailOverride ?? storedEmail;
  const [password, setPassword] = useState('');
  const [rememberOverride, setRememberEmail] = useState<boolean>();
  const rememberEmail = rememberOverride ?? Boolean(storedEmail);
  const [show, setShow] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [caps, setCaps] = useState(false);
  const locked = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const focusInvalid = () => requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus());
  useEffect(() => { if (existingAdmin && !checking) { const next = safeReturnPath(params.get('next') || params.get('callbackUrl'), adminRoleHome(existingAdmin.role), true); window.location.replace(requirePermissionPage(existingAdmin.role, new URL(next, window.location.origin).pathname) ? next : adminRoleHome(existingAdmin.role)); } }, [existingAdmin, checking, params]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current || remaining > 0) return;
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) { setFields(validationFields(parsed.error.issues)); focusInvalid(); return; }
    locked.current = true; setPending(true); setError(''); setFields({});
    try {
      const response = await requestJson<{ success: boolean; user?: { role: string } }>('/api/admin/login', { method: 'POST', body: parsed.data });
      if (!response.success) throw new Error('Daxil olmaq mümkün olmadı');
      try { if (rememberEmail) localStorage.setItem('yaylaq.admin.email', parsed.data.email); else localStorage.removeItem('yaylaq.admin.email'); } catch {}
      const next = safeReturnPath(params.get('next') || params.get('callbackUrl'), adminRoleHome(response.user?.role), true);
      window.location.replace(requirePermissionPage(response.user?.role, new URL(next, window.location.origin).pathname) ? next : adminRoleHome(response.user?.role));
    } catch (failure) {
      startCooldown(failure);
      setError(failure instanceof Error ? failure.message : 'Bağlantı xətası');
      if (failure instanceof RequestError) { setFields(failure.fields); focusInvalid(); }
      locked.current = false; setPending(false);
    }
  }
  return <main className="auth-admin-page"><AuthExperience kind="admin">
    <span className="auth-eyebrow">İŞ GÜNÜNÜZƏ XOŞ GƏLDİNİZ</span><h2>İdarəetməyə giriş</h2><p className="auth-form-description">Səlahiyyətli hesabınızla mağazanızın iş məkanına daxil olun.</p>
    <div className="auth-security-note"><LockKeyhole size={16}/>Müştəri və idarəetmə girişləri ayrı saxlanılır.</div>
    {params.get('password') === 'changed' && <p role="status" className="auth-notice">Şifrəniz yeniləndi. Yeni şifrənizlə daxil olun.</p>}
    {error && <div role="alert" className="auth-notice auth-notice-error">{error}</div>}
    {remaining > 0 && <p role="status" className="auth-cooldown">Yenidən cəhd üçün {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')} gözləyin.</p>}
    <form ref={form} onSubmit={submit} noValidate aria-busy={pending} onKeyUp={event => setCaps(event.getModifierState('CapsLock'))}><fieldset disabled={pending || !ready} className="space-y-5">
      <Input name="email" label="İş emailiniz" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={value => { setEmail(value); setFields(p => ({ ...p, email: '' })); setError(''); }} error={fields.email} maxLength={254} required/>
      <Input name="password" label="Şifrə" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={value => { setPassword(value); setFields(p => ({ ...p, password: '' })); setError(''); }} error={fields.password} maxLength={128} required className="pr-12" suffix={<button type="button" aria-pressed={show} aria-label={show ? 'Şifrəni gizlət' : 'Şifrəni göstər'} onClick={() => setShow(v => !v)} className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500">{show ? <EyeOff size={19}/> : <Eye size={19}/>}</button>}/>
      {caps && <p role="status" className="text-xs text-amber-700">Caps Lock aktivdir.</p>}
      <Link href="/forgot-password?context=admin" className="auth-text-link">Şifrəni unutmusunuz?</Link>
      <label className="auth-remember"><input type="checkbox" checked={rememberEmail} onChange={event => { setRememberEmail(event.target.checked); if (!event.target.checked) { try { localStorage.removeItem('yaylaq.admin.email'); } catch {} } }} /><span>İş emailini bu cihazda yadda saxla<small>Yalnız şəxsi iş cihazınızda seçin.</small></span></label>
      <button type="submit" disabled={pending || !ready || remaining > 0} className="auth-action"><ShieldCheck size={18}/>{pending ? 'Giriş yoxlanılır…' : 'İş məkanına daxil ol'}<ArrowRight size={18}/></button>
    </fieldset></form>
    <div className="auth-recovery-links"><Link href="/login" className="auth-text-link">Müştəri hesabına giriş <ArrowRight size={15}/></Link></div>
  </AuthExperience></main>;
}
export default function AdminLoginPage() { return <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#10271d] text-sm text-white" role="status">Giriş hazırlanır…</div>}><AdminLoginForm/></Suspense>; }
