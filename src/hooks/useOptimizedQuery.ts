'use client';
import { useQueries, useQuery, type UseQueryOptions } from '@tanstack/react-query';

export interface UseOptimizedQueryOptions<T> extends Omit<UseQueryOptions<T>, 'queryFn' | 'queryKey'> {
  cacheConfig?: { ttl?: number; tags?: string[] };
  /** React Query deduplicates requests by query key automatically. */
  deduplicateRequests?: boolean;
}
function queryOptions<T>(key: string[], fn: () => Promise<T>, options: UseOptimizedQueryOptions<T> = {}) {
  const { cacheConfig, deduplicateRequests: _deduplicate, ...rest } = options;
  void _deduplicate;
  const ttl = cacheConfig?.ttl ?? 60_000;
  return { queryKey: key, queryFn: fn, staleTime: ttl, gcTime: ttl * 2, ...rest };
}
export function useOptimizedQuery<T>(key: string[], fn: () => Promise<T>, options?: UseOptimizedQueryOptions<T>) {
  return useQuery(queryOptions(key, fn, options));
}
/** useQueries supports a changing list without changing React's hook call order. */
export function useOptimizedQueries<T>(queries: Array<{ key: string[]; fn: () => Promise<T>; options?: UseOptimizedQueryOptions<T> }>) {
  return useQueries({ queries: queries.map(query => queryOptions(query.key, query.fn, query.options)) });
}
