'use client';
import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import type { OperationsReport } from '@/lib/operations/contracts';
export function useOperations(from: string, to: string, live = false) {
  return useQuery({
    queryKey: ['admin-operations', from, to],
    queryFn: ({ signal }) => adminFetch<OperationsReport>(`/api/admin/operations?${new URLSearchParams({ from, to })}`, { signal, cache: 'no-store' }),
    staleTime: 30_000, refetchOnWindowFocus: true,
    refetchInterval: live ? 60_000 : false, refetchIntervalInBackground: false,
  });
}
