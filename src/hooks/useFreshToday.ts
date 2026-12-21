 'use client';
import { useState, useCallback, useMemo } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { requestJson } from '@/lib/api/client';
import type { Product } from '@/types/products';
export { useLocalStorage } from './useLocalStorage';

export interface FreshProductsResponse {
  products: Product[];
  pagination: { hasMore: boolean; nextOffset: number; total: number; offset: number; limit: number };
}
export interface UpcomingProductsResponse {
  products: Product[];
  pagination: { hasMore: boolean };
}

export function useFreshProducts(days = 7, limit = 20) {
  const query = useInfiniteQuery({
    queryKey: ['catalog', 'fresh', days, limit], initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => requestJson<FreshProductsResponse>(`/api/products/fresh?days=${days}&limit=${limit}&offset=${pageParam}`, { signal, cache: 'no-store' }),
    getNextPageParam: (page, _pages, previousOffset) => page.pagination.hasMore && page.pagination.nextOffset > previousOffset
      ? page.pagination.nextOffset : undefined,
    staleTime: 60_000,
  });
  const data = useMemo(() => {
    if (!query.data?.pages.length) return null;
    const products = new Map(query.data.pages.flatMap(page => page.products).map(product => [product.id, product]));
    return { ...query.data.pages[query.data.pages.length - 1], products: [...products.values()] };
  }, [query.data]);
  return { data, loading: query.isPending || query.isFetchingNextPage, error: query.error?.message ?? null,
    loadMore: () => { if (query.hasNextPage && !query.isFetching) void query.fetchNextPage(); },
    refresh: query.refetch, hasMore: query.hasNextPage };
}
export function useUpcomingProducts(limit = 20) {
  const query = useQuery({
    queryKey: ['catalog', 'upcoming', limit],
    queryFn: ({ signal }) => requestJson<UpcomingProductsResponse>(`/api/products/upcoming?limit=${limit}`, { signal, cache: 'no-store' }),
    staleTime: 60_000,
  });
  return { data: query.data ?? null, loading: query.isPending, error: query.error?.message ?? null };
}

/**
 * Hook to filter products by category
 */
export function useFilteredProducts(products: Product[], categories: ReadonlyArray<{ id: string; slug?: string | null }>, activeFilter: string) {
  return useMemo(() => {
    if (activeFilter === 'all') return products;
    
    const category = categories.find(c => c.id === activeFilter || c.slug === activeFilter);
    if (!category) return products;
    
    return products.filter(p => p.categoryId === category.id);
  }, [products, categories, activeFilter]);
}

/**
 * Hook for managing story viewer state
 */
export interface StoryViewerState {
  open: boolean;
  startIndex: number;
  current: number;
  progress: number;
  paused: boolean;
}

export function useStoryViewer(products: Product[]) {
  const [state, setState] = useState<StoryViewerState>({
    open: false,
    startIndex: 0,
    current: 0,
    progress: 0,
    paused: false
  });

  const openStory = useCallback((index: number) => {
    setState(prev => ({ ...prev, open: true, startIndex: index, current: index, progress: 0, paused: false }));
  }, []);

  const closeStory = useCallback(() => {
    setState(prev => ({ ...prev, open: false, progress: 0 }));
  }, []);

  const nextStory = useCallback(() => {
    setState(prev => {
      if (prev.current < products.length - 1) {
        return { ...prev, current: prev.current + 1, progress: 0 };
      }
      return { ...prev, open: false };
    });
  }, [products.length]);

  const prevStory = useCallback(() => {
    setState(prev => {
      if (prev.current > 0) {
        return { ...prev, current: prev.current - 1, progress: 0 };
      }
      return prev;
    });
  }, []);

  const togglePause = useCallback(() => {
    setState(prev => ({ ...prev, paused: !prev.paused }));
  }, []);

  return { ...state, openStory, closeStory, nextStory, prevStory, togglePause };
}
