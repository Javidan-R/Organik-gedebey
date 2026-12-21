/**
 * Optimized React Query Configuration
 * Production-ready settings for maximum caching and performance
 */

import {
  QueryClient,
  DefaultOptions,
} from '@tanstack/react-query'

/**
 * Production-optimized default options
 * - Longer stale times to reduce redundant requests
 * - Aggressive retry logic for transient failures
 * - Smart garbage collection
 */
export const defaultOptions: DefaultOptions = {
  queries: {
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    retry: (failureCount, error) => {
      const status = 'status' in error ? Number(error.status) : undefined;
      if (status && status >= 400 && status < 500) return false;
      return failureCount < 2;
    },
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000),
    refetchOnWindowFocus: false,
    refetchOnMount: true,
    refetchOnReconnect: true,
  },
  // Retrying writes can create duplicate orders or payments.
  mutations: { retry: false },
};

export function createOptimizedQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions });
}

