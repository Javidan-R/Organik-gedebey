'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';

export interface AdminUser {
  id: string; email: string; name: string; firstName: string; lastName: string;
  role: string; isActive: boolean; isBlocked: boolean;
  avatarUrl?: string | null; lastLoginAt?: string | null;
}
const key = ['admin', 'session'] as const;

/** Shared by the layout and navigation: a single current-session request. */
export function useAdminAuth({ fresh = false }: { fresh?: boolean } = {}) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => (await adminFetch<{ user: AdminUser }>('/api/admin/me', { signal, cache: 'no-store' })).user,
    staleTime: fresh ? 0 : 60_000, refetchOnMount: fresh ? 'always' : true, retry: (count, error) => count < 1 && (!error || !('status' in error) || Number(error.status) >= 500), refetchOnWindowFocus: false,
  });
  const logout = async () => {
    await adminFetch('/api/admin/logout', { method: 'POST' });
    await client.cancelQueries();
    client.clear();
    window.location.replace('/admin/login');
  };
  const status = query.error && 'status' in query.error ? Number(query.error.status) : undefined;
  return { user: status === 401 || status === 403 ? null : query.data ?? null,
    loading: query.isPending, checking: query.isFetching, status, error: query.error?.message ?? null, logout, refetch: query.refetch };
}
