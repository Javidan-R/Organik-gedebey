'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { managedRoles, defaultRolePolicy, policyChanges, type RolePolicy, type ManagedPermission } from '@/lib/auth/role-policy';

type PolicyResponse = { policy: RolePolicy; revision: string; history?: { id: string; createdAt: string | null; userEmail: string; details: { reason?: string; changes?: { role: string; permission: ManagedPermission; enabled: boolean }[] } | null }[] };

const labels: Record<ManagedPermission, string> = {
  'users:manage': 'Əməkdaşları idarə etmək', 'users:assign-role': 'Rol təyin etmək',
  'inventory:read': 'Stok məlumatlarına baxmaq', 'inventory:intake': 'Mal qəbul etmək',
  'inventory:spoilage': 'Xarab malı çıxarmaq', 'inventory:write': 'Stok düzəlişi etmək', 'reports:export': 'Kassa hesabatına baxmaq',
  'products:write': 'Məhsul yaratmaq və redaktə etmək', 'products:archive': 'Məhsulu arxivləşdirmək', 'categories:write': 'Kateqoriyaları idarə etmək', 'baskets:write': 'Səbət əlaqələrini idarə etmək',
  'delivery:read': 'Çatdırılmalara baxmaq', 'delivery:update-status': 'Çatdırılma statusunu dəyişmək', 'delivery:note': 'Çatdırılma qeydi yazmaq', 'orders:read:assigned': 'Təyin edilmiş sifarişlərə baxmaq', 'orders:read': 'Sifarişlərə baxmaq', 'orders:update-status': 'Sifariş statusunu dəyişmək', 'orders:cancel': 'Sifarişi ləğv etmək', 'orders:create': 'Kassada satış yaratmaq',
};
export function RolePolicyEditor() {
  const { user } = useAdminAuth();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['role-policy'], queryFn: () => adminFetch<PolicyResponse>('/api/admin/users/permissions'), enabled: user?.role === 'SUPERADMIN' });
  const [draft, setDraft] = useState<RolePolicy | null>(null);
  const [revision, setRevision] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  if (user?.role !== 'SUPERADMIN') return null;
  const policy = draft ?? query.data?.policy;
  const baseline = defaultRolePolicy();
  const changes = policy && query.data ? policyChanges(query.data.policy, policy) : [];
  function edit(next: RolePolicy) {
    if (!draft) setRevision(query.data?.revision ?? null);
    setDraft(next);
  }
  async function save() {
    if (!policy || pending || reason.trim().length < 3) return;
    setPending(true); setMessage('');
    try {
      const result = await adminFetch<PolicyResponse>('/api/admin/users/permissions', { method: 'PATCH', body: { policy, reason, revision: revision ?? query.data?.revision } });
      client.setQueryData(['role-policy'], result); setDraft(null); setRevision(null); setReason(''); void client.invalidateQueries({ queryKey: ['role-policy'] }); setMessage('İcazələr saxlanıldı.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Xəta baş verdi'); }
    finally { setPending(false); }
  }
  return <section className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-6">
    <h2 className="text-lg font-bold text-emerald-950">Sahibin idarə etdiyi icazələr</h2>
    <p className="mt-1 text-sm text-slate-600">Aşağıdakı server tərəfindən yoxlanılan əməliyyatları aktiv və ya passiv edin.</p>
    {query.isError && <p role="alert">İcazələr yüklənmədi. <button onClick={() => void query.refetch()}>Yenilə</button></p>}
    {policy && <fieldset disabled={pending} className="mt-4 grid gap-3">
      {managedRoles.map(role => <section key={role} className="rounded-xl border p-3"><h3 className="font-bold">{({ MANAGER: 'Menecer', CASHIER: 'Kassir', DELIVERY: 'Kuryer' })[role]}</h3>
        {baseline[role].length === 0 && <p className="mt-2 text-sm text-slate-600">Bu əməliyyatlar rolun səlahiyyətlərinə daxil deyil.</p>}
        {baseline[role].map(permission => <label key={permission} className="flex min-h-12 items-center justify-between gap-3 border-b border-slate-100 text-sm"><span>{labels[permission]}</span><input type="checkbox" role="switch" className="size-5 accent-emerald-700" checked={policy[role].includes(permission)} onChange={e => edit({ ...policy, [role]: e.target.checked ? [...policy[role], permission] : policy[role].filter(p => p !== permission) })} /></label>)}
      </section>)}
      {changes.length > 0 && <div className="rounded-xl bg-amber-50 p-3 text-sm"><h3 className="font-bold">Saxlanılacaq dəyişikliklər ({changes.length})</h3><ul className="mt-2 space-y-1">{changes.map(change => <li key={`${change.role}:${change.permission}`}>{change.role} · {labels[change.permission]} · {change.enabled ? 'Aktiv' : 'Passiv'}</li>)}</ul><button type="button" className="mt-2 min-h-11 underline" onClick={() => { setDraft(null); setRevision(null); void query.refetch(); }}>Dəyişiklikləri ləğv et və yenilə</button></div>}
      <label className="grid gap-2 text-sm font-semibold">Dəyişiklik səbəbi<textarea maxLength={500} value={reason} onChange={e => setReason(e.target.value)} className="rounded-xl border p-3" /></label>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={() => edit(baseline)} className="min-h-11 rounded-xl border px-4">Standart icazələr</button><button type="button" disabled={!changes.length || reason.trim().length < 3 || pending} onClick={() => void save()} className="min-h-11 rounded-xl bg-emerald-900 px-4 font-bold text-white disabled:opacity-50">{pending ? 'Saxlanılır…' : 'Saxla'}</button></div>
    </fieldset>}
    {!!query.data?.history?.length && <details className="mt-5 rounded-xl border p-3"><summary className="min-h-11 cursor-pointer font-bold">Son icazə dəyişiklikləri</summary><ol className="space-y-3">{query.data.history.map(entry => <li key={entry.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="break-all font-semibold">{entry.userEmail}</p><time className="text-xs text-slate-500">{entry.createdAt ? new Date(entry.createdAt).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' }) : '—'}</time><p className="mt-2 break-words">{entry.details?.reason}</p>{entry.details?.changes?.map((change, index) => <p key={index} className="mt-1 text-xs">{change.role} · {labels[change.permission]} · {change.enabled ? 'Aktiv' : 'Passiv'}</p>)}</li>)}</ol></details>}
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </section>;
}
