'use client';

import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { collectCatalogPages, progressiveCatalogStaleTime, storefrontCatalogKey, storefrontProductsPageSize } from '@/lib/data/catalog-client';
import { requestJson } from '@/lib/api/client';

type CatalogData = { products: Array<{ id: string }>; categories: unknown[]; pagination?: { page: number; hasMore: boolean } };

function storefrontCatalogOptions<T extends CatalogData>(limit: number) {
  return queryOptions({
    queryKey: storefrontCatalogKey(limit),
    queryFn: ({ signal }) => collectCatalogPages(
      page => requestJson<T>(`/api/products?limit=${limit}&page=${page}`, { signal, cache: 'no-store' }),
      limit === 100,
    ),
    staleTime: 60_000,
    // Global default false-dur — override etmə: hər window focus-da kataloqu
    // refetch edib CategoryStrip skeleton-unu/səhifəni boş-boşuna yeniləyirdi
    refetchOnWindowFocus: false,
  });
}

export function useStorefrontCatalog<T extends CatalogData>(initialData: T, limit = 100) {
  return useQuery({
    ...storefrontCatalogOptions<T>(limit),
    initialData,
    initialDataUpdatedAt: initialData.products.length && !(limit === 100 && initialData.pagination?.hasMore) ? undefined : 0,
  });
}

export function useStorefrontCatalogSnapshot<T extends CatalogData>(limit: number) {
  return useQuery({ ...storefrontCatalogOptions<T>(limit), enabled: false });
}


export function useProgressiveStorefrontCatalog<T extends CatalogData>(initialData: T) {
  const cache = useQueryClient();
  const limit = storefrontProductsPageSize;
  const queryKey = storefrontCatalogKey(limit);
  const options = storefrontCatalogOptions<T>(limit);
  return useQuery({
    ...options,
    staleTime: query => progressiveCatalogStaleTime(query.state.data?.pagination),
    initialData,
    initialDataUpdatedAt: initialData.pagination?.hasMore || !initialData.products.length ? 0 : undefined,
    queryFn: ({ signal }) => collectCatalogPages(
      page => {
        const pageSignal = typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : signal;
        return requestJson<T>(`/api/products?limit=${limit}&page=${page}${page > 1 ? '&includeCategories=false' : ''}`, {
          signal: pageSignal, cache: 'no-store',
        });
      },
      true,
      preview => {
        if (signal.aborted) return;
        const cached = cache.getQueryData<T>(queryKey);
        if (cached?.products.length && (!cached.pagination?.hasMore || cached.products.length >= preview.products.length)) return;
        cache.setQueryData(queryKey, preview);
      },
    ),
    refetchOnWindowFocus: false,
  });
}
