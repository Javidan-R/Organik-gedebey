'use client';

import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import { isManagedPermission, type RolePolicy } from '@/lib/auth/role-policy';
import { Fragment, useState } from 'react';
import { RolePolicyEditor } from '@/components/auth/RolePolicyEditor';
import Link from 'next/link';
import { PERMISSIONS, ROLE_PERMISSIONS, ROLE_DESCRIPTIONS, DB_ROLE_PROFILES, type RbacRole, type Permission } from '@/lib/auth/permissions';
import { Crown, UserCog, ShoppingCart, Truck, Check, X, ArrowLeft, ShieldCheck } from 'lucide-react';

const ROLE_META: Record<RbacRole, { label: string; icon: typeof Crown; cls: string }> = {
  OWNER: { label: 'Owner — Sahib', icon: Crown, cls: 'border-amber-300 bg-amber-50 text-amber-900' },
  MANAGER: { label: 'Manager — Menecer', icon: UserCog, cls: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
  CASHIER: { label: 'Cashier — Kassir', icon: ShoppingCart, cls: 'border-blue-300 bg-blue-50 text-blue-900' },
  DELIVERY: { label: 'Delivery — Kuryer', icon: Truck, cls: 'border-violet-300 bg-violet-50 text-violet-900' },
};

const PERMISSION_GROUPS: { title: string; items: Permission[] }[] = [
  { title: 'Dashboard & analitika', items: ['dashboard:read', 'analytics:read', 'reports:export'] },
  { title: 'Sifarişlər', items: ['orders:read', 'orders:read:assigned', 'orders:create', 'orders:update-status', 'orders:update-status:delivery', 'orders:cancel', 'orders:refund', 'orders:assign-courier', 'orders:read-notes'] },
  { title: 'Çatdırılma', items: ['delivery:read', 'delivery:update-status', 'delivery:note'] },
  { title: 'Məhsul & kataloq', items: ['products:read', 'products:write', 'products:archive', 'categories:read', 'categories:write'] },
  { title: 'Stok & anbar', items: ['inventory:read', 'inventory:write', 'inventory:intake', 'inventory:spoilage'] },
  { title: 'Səbətlər & kampaniyalar', items: ['baskets:read', 'baskets:write', 'baskets:config', 'coupons:read', 'coupons:write', 'promotions:write'] },
  { title: 'Müştəri & istifadəçi', items: ['customers:read', 'customers:write', 'users:read', 'users:manage', 'users:assign-role'] },
  { title: 'Maliyyə', items: ['finance:read', 'finance:write', 'finance:expenses', 'finance:daily-summary'] },
  { title: 'Əlaqə & sistem', items: ['whatsapp:read', 'whatsapp:write', 'chat:read', 'chat:write', 'notifications:read', 'notifications:write', 'settings:read', 'settings:write', 'audit:read'] },
];

const ACTION_LABELS: Record<string, string> = {
  read: 'Baxmaq', write: 'Yaratmaq və redaktə etmək', assigned: 'Təyin edilmiş sifarişlərə baxmaq',
  create: 'Yaratmaq', 'update-status': 'Statusu yeniləmək', delivery: 'Çatdırılma statusunu yeniləmək',
  cancel: 'Ləğv etmək', refund: 'Ödənişi qaytarmaq', 'assign-courier': 'Kuryer təyin etmək',
  'read-notes': 'Qeydləri oxumaq', note: 'Qeyd yazmaq', archive: 'Arxivləşdirmək',
  intake: 'Mal qəbul etmək', spoilage: 'İtki qeyd etmək', config: 'Konfiqurasiya etmək',
  manage: 'İdarə etmək', 'assign-role': 'Rol təyin etmək', expenses: 'Xərcləri idarə etmək',
  'daily-summary': 'Günlük yekuna baxmaq', export: 'İxrac etmək',
};
const permLabel = (p: string) => ACTION_LABELS[p.split(':').at(-1)!] ?? p;
export default function RolesPage() {
  const policy = useQuery({ queryKey: ['role-policy'], queryFn: () => adminFetch<{ policy: RolePolicy }>('/api/admin/users/permissions'), staleTime: 15000, refetchInterval: 30000 });
  const grantedTo = (role: RbacRole, permission: Permission) => {
    const granted = ROLE_PERMISSIONS[role];
    return granted === '*' || (granted.includes(permission) && (!isManagedPermission(permission) || Boolean(policy.data?.policy && role !== 'OWNER' && policy.data.policy[role].includes(permission))));
  };
  const [selected, setSelected] = useState<RbacRole>('MANAGER');
  const [onlyAllowed, setOnlyAllowed] = useState(false);
  const [search, setSearch] = useState('');
  const [comparison, setComparison] = useState(false);
  const visible = PERMISSION_GROUPS.map(group => ({ ...group, items: group.items.filter(permission => (!onlyAllowed || grantedTo(selected, permission)) && `${permission} ${permLabel(permission)} ${group.title}`.toLocaleLowerCase('az').includes(search.trim().toLocaleLowerCase('az'))) })).filter(group => group.items.length > 0);
  const roles = Object.keys(ROLE_PERMISSIONS) as RbacRole[];
  return (
    <div className="admin-page-enter mx-auto max-w-6xl space-y-5 p-4 pb-24 sm:p-6">
      <header className="rounded-2xl bg-gradient-to-br from-slate-900 to-emerald-950 p-5 text-white shadow-lg">
        <Link href="/admin/users" className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-white/70 hover:text-white">
          <ArrowLeft className="size-3.5" /> İstifadəçilər
        </Link>
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-white/10"><ShieldCheck className="size-6" /></span>
          <div>
            <h1 className="text-xl font-black">Rol & icazə matrisi</h1>
            <p className="text-xs text-white/70">Hər rolun nə edə biləcəyinin tam sxematik görünüşü — yalnız oxuma üçündür.</p>
          </div>
        </div>
      </header>

      {policy.isError && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm">Cari icazə konfiqurasiyası yüklənmədi.</p>}
      <RolePolicyEditor />
      {/* Rol kartları */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {roles.map(role => {
          const meta = ROLE_META[role];
          const Icon = meta.icon;
          const dbRoles = Object.entries(DB_ROLE_PROFILES).filter(([, p]) => p === role).map(([r]) => r);
          const count = PERMISSIONS.filter(permission => grantedTo(role, permission)).length;
          return (
            <button type="button" key={role} aria-pressed={selected === role} onClick={() => setSelected(role)} className={`rounded-2xl border-2 p-4 text-left transition-shadow ${meta.cls} ${selected === role ? 'ring-2 ring-slate-800 ring-offset-2' : ''}`}>
              <div className="flex items-center gap-2">
                <Icon className="size-5" />
                <h2 className="text-sm font-black">{meta.label}</h2>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed opacity-80">{ROLE_DESCRIPTIONS[role]}</p>
              <p className="mt-2 text-[10px] font-bold uppercase tracking-wide opacity-70">
                {count === PERMISSIONS.length ? 'Bütün icazələr' : `${count} icazə`} · DB: {dbRoles.join(', ')}
              </p>
            </button>
          );
        })}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold text-slate-900">{ROLE_META[selected].label} — vəzifələr və icazələr</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-semibold">İcazə axtar<input className="min-h-11 rounded-xl border px-3" value={search} onChange={e => setSearch(e.target.value)} placeholder="Məs. stok, sifariş" /></label>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={onlyAllowed} onChange={e => setOnlyAllowed(e.target.checked)} /> Yalnız verilmiş icazələr</label>
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {visible.map(group => <section key={group.title} className="rounded-xl border border-slate-100 p-3"><h3 className="mb-2 font-semibold">{group.title}</h3><ul className="divide-y divide-slate-100">{group.items.map(permission => <li key={permission} className="flex min-h-11 items-center justify-between gap-2 py-2 text-sm"><div><span className="block font-medium">{permLabel(permission)}</span><code className="break-all text-xs text-slate-500">{permission}</code></div><span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-semibold ${grantedTo(selected, permission) ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-600'}`}>{grantedTo(selected, permission) ? 'İcazəli' : 'Məhdud'}</span></li>)}</ul></section>)}
        </div>
        {!visible.length && <p className="mt-4 text-sm text-slate-600">Uyğun icazə tapılmadı.</p>}
        <button type="button" aria-expanded={comparison} onClick={() => setComparison(value => !value)} className="mt-4 min-h-11 rounded-xl border px-4 text-sm font-bold">{comparison ? 'Müqayisəni bağla' : 'Dörd rolu müqayisə et'}</button>
      </section>
      {/* Matris */}
      {comparison &&
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="px-4 py-3 font-black text-slate-700">İcazə</th>
              {roles.map(r => (
                <th key={r} className="px-3 py-3 text-center font-black text-slate-700">{ROLE_META[r].label.split('—')[0].trim()}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_GROUPS.map(group => (
              <Fragment key={group.title}>
                <tr className="bg-slate-100/70">
                  <td colSpan={5} className="px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">{group.title}</td>
                </tr>
                {group.items.map(perm => (
                  <tr key={perm} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-2 font-semibold text-slate-700">{permLabel(perm)}</td>
                    {roles.map(r => {
                      const ok = grantedTo(r, perm);
                      return (
                        <td key={r} className="px-3 py-2 text-center">
                          {ok
                            ? <Check className="mx-auto size-4 text-emerald-600" aria-label="icazəli" />
                            : <X className="mx-auto size-4 text-slate-300" aria-label="icazəsiz" />}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>}

      <p className="text-[11px] leading-relaxed text-slate-500">
        <strong>Qeyd:</strong> İcazə kataloqu rol profillərinin səlahiyyətlərini göstərir. API giriş yoxlamaları ayrıca tətbiq edilir.
        DELIVERY (COURIER) məlumat səviyyəsində yalnız ona təyin olunmuş sifarişləri görür; sifariş statusları state machine ilə məhdudlaşdırılıb.
        İcazələri dəyişmək üçün <code>src/lib/auth/permissions.ts</code> faylını redaktə edin.
      </p>
    </div>
  );
}
