'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requestJson } from '@/lib/api/client';
import { useAuth } from '@/hooks/useAuth';
import type { FreshCampaign, FreshMe } from '@/lib/fresh/types';
export function useFreshPlans() {
  const { user } = useAuth();
  const client = useQueryClient();
  const campaigns = useQuery({ queryKey: ['fresh-plans'], queryFn: ({ signal }) => requestJson<{ campaigns: FreshCampaign[] }>('/api/fresh-plans', { signal }), staleTime: 15000, refetchInterval: 30000 });
  const me = useQuery({ queryKey: ['fresh-plans-me', user?.id], queryFn: ({ signal }) => requestJson<FreshMe>('/api/fresh-plans/me', { signal }), enabled: Boolean(user), staleTime: 0, refetchInterval: user ? 30000 : false });
  const mutation = useMutation({ mutationFn: async (body: unknown) => {
    const { token } = await requestJson<{ token: string }>('/api/fresh-plans/token', { cache: 'no-store' });
    return requestJson('/api/fresh-plans/me', { method: 'POST', headers: { 'x-csrf-token': token }, body });
  }, onError: () => { void client.invalidateQueries({ queryKey: ['fresh-plans'] }); void client.invalidateQueries({ queryKey: ['fresh-plans-me', user?.id] }); }, onSuccess: async () => {
    await Promise.all([client.invalidateQueries({ queryKey: ['fresh-plans'] }), client.invalidateQueries({ queryKey: ['fresh-plans-me', user?.id] })]);
  } });
  return { user, campaigns, me, mutation };
}
