'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';

type Event = { id: string; action: string; ip: string | null; userAgent: string | null; success: boolean | null; createdAt: string | null; details: { reason?: string } | null };
const names: Record<string, string> = { USER_LOGIN: 'Uğurlu giriş', LOGIN_FAILURE: 'Uğursuz giriş', USER_LOGOUT: 'Çıxış', SESSION_INVALIDATED: 'Sessiyalar ləğv edildi', PASSWORD_CHANGE: 'Şifrə dəyişdi' };
export function UserSecurityHistory({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const endpoint = `/api/admin/users/${userId}/security`;
  const query = useQuery({ queryKey: ['user-security', userId], queryFn: () => adminFetch<{ lastLoginAt: string | null; history: Event[] }>(endpoint), enabled: open });
  async function revoke() {
    if (pending || reason.trim().length < 3) return;
    setPending(true); setFeedback('');
    try { await adminFetch(endpoint, { method: 'POST', body: { reason } }); setReason(''); setFeedback('Bütün əvvəlki sessiyalar etibarsızlaşdırıldı.'); await query.refetch(); }
    catch (error) { setFeedback(error instanceof Error ? error.message : 'Əməliyyat alınmadı'); }
    finally { setPending(false); }
  }
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-bold" aria-expanded={open} onClick={() => setOpen(value => !value)}>Giriş tarixçəsi və sessiyalar <span className="text-sm text-emerald-800">{open ? 'Bağla' : 'Bax'}</span></button>
    {open && <div className="mt-3 space-y-3">
      {query.isPending && <p role="status">Yüklənir…</p>}
      {query.isError && <p role="alert" className="text-red-800">{query.error.message}</p>}
      {query.data && <><p className="text-sm">Son giriş {query.data.lastLoginAt ? new Date(query.data.lastLoginAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' }) : '—'}</p>
        <ol className="max-h-96 space-y-2 overflow-y-auto">{query.data.history.map(event => <li key={event.id} className="rounded-xl border p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong className={event.success === false ? 'text-red-800' : 'text-emerald-900'}>{names[event.action] ?? event.action}</strong><time className="text-xs text-slate-500">{event.createdAt ? new Date(event.createdAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' }) : '—'}</time></div><p className="break-all text-xs">{event.ip ?? '—'}</p><p className="mt-1 break-words text-xs text-slate-600">{event.userAgent}</p>{event.details?.reason && <p className="mt-1 break-words">{event.details.reason}</p>}</li>)}</ol>
        {!query.data.history.length && <p className="text-sm text-slate-500">Giriş qeydi yoxdur.</p>}
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><h3 className="font-bold">Bütün sessiyaları ləğv et</h3><p className="mt-1 text-xs">Hesab bütün cihazlarda yenidən giriş etməli olacaq.</p><label className="mt-3 grid gap-1 text-sm">Səbəb<textarea className="rounded-xl border bg-white p-2" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label><button type="button" disabled={pending || reason.trim().length < 3} onClick={() => void revoke()} className="mt-2 min-h-11 rounded-xl bg-red-800 px-4 text-sm font-bold text-white disabled:opacity-50">{pending ? 'İcra olunur…' : 'Sessiyaları ləğv et'}</button></div>
      </>}
      {feedback && <p role="status" className="text-sm">{feedback}</p>}
    </div>}
  </section>;
}
