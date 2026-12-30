'use client';

import type { ReactNode } from 'react';
import { usePermissions } from '@/hooks/usePermissions';
import type { Permission } from '@/lib/auth/permissions';

/** Permission guard — icazə yoxdursa heç nə render etmir.
    <Can permission="products:write">...</Can> */
export function Can({ permission, children, fallback = null }: {
  permission: Permission | '*';
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { can, loading } = usePermissions();
  if (loading) return null;
  return can(permission) ? <>{children}</> : <>{fallback}</>;
}

/** Səhifə-səviyyəli guard — icazəsiz istifadəçini access-denied göstərir.
    <RequirePermission permission="users:manage">...</RequirePermission> */
export function RequirePermission({ permission, children }: {
  permission: Permission | '*';
  children: ReactNode;
}) {
  const { can, loading, role } = usePermissions();
  if (loading) {
    return <div className="grid min-h-[40vh] place-items-center text-sm text-slate-500">Yoxlanılır…</div>;
  }
  if (!can(permission)) {
    return (
      <div role="alert" className="mx-auto my-16 max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
        <h1 className="text-lg font-black text-red-800">Giriş qadağandır</h1>
        <p className="mt-2 text-sm text-red-700">
          Bu bölmə üçün tələb olunan icazəniz yoxdur{role ? ` (rol: ${role})` : ''}.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
