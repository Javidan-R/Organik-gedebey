'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { storefrontSettingsChangedKey } from '@/lib/storefront/palette';
import { useQuery } from '@tanstack/react-query';
import { useApp } from '@/lib/store';
import { requestJson } from '@/lib/api/client';
import type { StorefrontConfig } from '@/lib/types';

export function StoreRehydrator({ onSettings }: { onSettings?: (data: Partial<StorefrontConfig>) => void }) {
  const router = useRouter();
  const update = useApp(state => state.updateStorefrontConfig);
  const { data, refetch } = useQuery({
    queryKey: ['storefront-settings'],
    queryFn: ({ signal }) => requestJson<Partial<StorefrontConfig>>('/api/settings', { signal, cache: 'no-store' }),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  useEffect(() => {
    if (!data) return;
    update(data);
    onSettings?.(data);
  }, [data, update, onSettings]);
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key !== storefrontSettingsChangedKey) return;
      void refetch();
      router.refresh();
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [refetch, router]);
  return null;
}
