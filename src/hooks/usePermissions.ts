'use client';

import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import { isManagedPermission, policyAllows, type RolePolicy } from '@/lib/auth/role-policy';
import { useMemo } from 'react';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { hasPermission, profileForRole, type Permission, type RbacRole } from '@/lib/auth/permissions';

/** Admin sessiyasından RBAC icazələrini oxuyur.
    can('orders:read') — permission yoxlaması; isOwner/isDelivery — rol qısa yolları. */
export function usePermissions() {
  const { user, loading } = useAdminAuth();
  const policy = useQuery({ queryKey: ['role-policy', user?.id], queryFn: () => adminFetch<{ policy: RolePolicy }>('/api/admin/users/permissions'), enabled: !!user && user.role !== 'SUPERADMIN', staleTime: 15000, refetchInterval: 30000 });
  return useMemo(() => {
    const role = user?.role ?? null;
    const profile = profileForRole(role);
    return {
      role,
      profile,
      loading: loading || (Boolean(user) && role !== 'SUPERADMIN' && policy.isPending),
      can: (permission: Permission | '*') => hasPermission(role, permission) && (role === 'SUPERADMIN' || !isManagedPermission(permission) || !!(role && policy.data && policyAllows(role, permission, policy.data.policy))),
      isOwner: profile === 'OWNER',
      isManager: profile === 'MANAGER',
      isCashier: profile === 'CASHIER',
      isDelivery: profile === 'DELIVERY',
    };
  }, [user?.role, loading, policy.data, policy.isPending]);
}

export type Permissions = ReturnType<typeof usePermissions>;
export type { RbacRole };
