'use client';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useApp } from '@/lib/store';
import { useBasketStore } from '@/stores/basketStore';
import { requestJson, RequestError } from '@/lib/api/client';
import type { Product } from '@/types/products';
import type { Basket } from '@/types/basket';

/** Refresh exactly the selected products/baskets, including items outside the home preview. */
export function useCartAvailability(enabled = true) {
  const cart = useApp(state => state.cart);
  const baskets = useBasketStore(state => state.items);
  const upsert = useApp(state => state.upsertProducts);
  const ids = [...new Set([...cart.map(item => item.productId), ...baskets.flatMap(item => item.customConfig?.products?.map(p => p.productId) ?? [])])].sort();
  const basketIds = [...new Set(baskets.filter(item => !item.basketId.startsWith('custom-')).map(item => item.basketId))].sort();
  const query = useQuery({
    queryKey: ['cart-availability', ids, basketIds],
    enabled,
    queryFn: async ({ signal }) => {
      const productsRequest = Promise.all(Array.from({ length: Math.ceil(ids.length / 50) }, (_, index) =>
        requestJson<{ products: Product[] }>(`/api/products?ids=${ids.slice(index * 50, index * 50 + 50).join(',')}&limit=100&includeCategories=false`, { signal, cache: 'no-store' })));
      const basketsRequest = Promise.all(basketIds.map(async id => {
        try { return (await requestJson<{ basket: Basket }>(`/api/baskets/${encodeURIComponent(id)}`, { signal, cache: 'no-store' })).basket; }
        catch (error) { if (error instanceof RequestError && error.status === 404) return null; throw error; }
      }));
      const [pages, selectedBaskets] = await Promise.all([productsRequest, basketsRequest]);
      return { products: pages.flatMap(page => page.products), baskets: selectedBaskets.filter((basket): basket is Basket => basket !== null) };
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    retry: 1,
  });
  useEffect(() => {
    if (!query.data) return;
    upsert(query.data.products);
    useBasketStore.getState().refreshCatalogItems(query.data.baskets, query.data.products);
  }, [query.data, upsert]);
  // Reading every field via a spread defeats React Query's tracked-property subscriptions.
  return { data: query.data, isSuccess: query.isSuccess, isPending: query.isPending,
    isFetching: query.isFetching, isError: query.isError, refetch: query.refetch,
    missingProductIds: query.data ? ids.filter(id => !query.data.products.some(p => p.id === id)) : [],
    missingBasketIds: query.data ? basketIds.filter(id => !query.data.baskets.some(b => b.id === id)) : [] };
}
