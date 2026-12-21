'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requestJson } from '@/lib/api/client';

interface SavedProduct {
  id: string;
  productId: string;
  variantId: string | null;
  product: { name: string; slug: string; archived: boolean | null; images: { url: string }[] };
}

type WishlistResponse = { items: SavedProduct[] };
type WishlistChange = { productId: string; variantId?: string; saved: boolean };

export function useAccountWishlist(userId?: string) {
  const cache = useQueryClient();
  const queryKey = ['account-wishlist', userId];
  const query = useQuery({
    queryKey,
    enabled: Boolean(userId),
    queryFn: ({ signal }) => requestJson<WishlistResponse>('/api/account/wishlist', { signal, cache: 'no-store' }),
    staleTime: 30_000,
    retry: false,
  });
  const change = useMutation({
    mutationFn: ({ productId, variantId, saved }: WishlistChange) => saved
      ? requestJson<{ success: boolean }>('/api/account/wishlist', { method: 'POST', body: { productId, variantId } })
      : requestJson<{ success: boolean }>(`/api/account/wishlist?${new URLSearchParams({ productId })}`, { method: 'DELETE' }),
    onSuccess: (_response, { productId, saved }) => {
      if (!saved) {
        cache.setQueryData<WishlistResponse>(queryKey, data => data && ({ items: data.items.filter(item => item.productId !== productId) }));
      }
      return Promise.all([
        cache.invalidateQueries({ queryKey }),
        cache.invalidateQueries({ queryKey: ['account-offers', userId] }),
      ]);
    },
  });
  return { ...query, items: query.data?.items ?? [], change };
}
