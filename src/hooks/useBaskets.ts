// src/hooks/useBaskets.ts
import { requestJson, RequestError } from '@/lib/api/client';
import { adminRequest } from '@/lib/fetch-admin';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Basket } from '@/types/basket';

export const BASKETS_QUERY_KEY = ['baskets'] as const;
export const ADMIN_BASKETS_QUERY_KEY = ['baskets', 'admin'] as const;

// ════════════════════════════════════════════════════════════════════════════
// 1. PUBLIC FETCH (Vitrin üçün)
// ════════════════════════════════════════════════════════════════════════════

export interface FetchPublicBasketsParams {
  type?: string;
  source?: 'catalog' | 'custom' | 'all';
  limit?: number;
  offset?: number;
  allPages?: boolean;
}

async function fetchPublicBaskets(params: FetchPublicBasketsParams | undefined, signal: AbortSignal): Promise<Basket[]> {
  const searchParams = new URLSearchParams();
  if (params?.type && params.type !== 'all') searchParams.set('type', params.type);
  if (params?.source && params.source !== 'all') searchParams.set('source', params.source);
  if (params?.limit) searchParams.set('limit', String(params.limit));
  if (params?.offset) searchParams.set('offset', String(params.offset));

  const query = searchParams.toString();
  const url = `/api/baskets${query ? `?${query}` : ''}`;

  const data = await requestJson<{ baskets: Basket[]; pagination?: { total: number; limit: number; offset: number } } | Basket[]>(url, { cache: 'no-store', signal });
  const rows = Array.isArray(data) ? data : data?.baskets;
  if (!Array.isArray(rows)) throw new Error('Səbət kataloqunun cavabı düzgün deyil');
  if (!params?.allPages || Array.isArray(data) || !data.pagination) return rows;
  const byId = new Map(rows.map(row => [row.id, row]));
  const { limit, offset, total } = data.pagination;
  for (let next = offset + limit; next < total && limit > 0; next += limit) {
    const page = await fetchPublicBaskets({ ...params, allPages: false, limit, offset: next }, signal);
    for (const row of page) byId.set(row.id, row);
    if (page.length < limit) break;
  }
  return [...byId.values()];
}

export function useBaskets(params?: FetchPublicBasketsParams, initialData?: Basket[]) {
  return useQuery({
    queryKey: [...BASKETS_QUERY_KEY, 'public', params],
    queryFn: ({ signal }) => fetchPublicBaskets(params, signal),
    initialData,
    initialDataUpdatedAt: params?.allPages ? 0 : undefined,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: retryPublicBasketRead,
  });
}

function retryPublicBasketRead(attempt: number, error: unknown) {
  return attempt < 1 && !(error instanceof RequestError && error.status < 500);
}

export function useBasketBySlug(slug: string) {
  return useQuery({
    queryKey: [...BASKETS_QUERY_KEY, 'public', 'by-slug', slug],
    queryFn: ({ signal }) => requestJson<{ basket: Basket }>(
      `/api/baskets/by-slug?slug=${encodeURIComponent(slug)}`, { cache: 'no-store', signal },
    ),
    enabled: Boolean(slug && slug !== 'build'),
    staleTime: 30_000,
    retry: retryPublicBasketRead,
  });
}

export function useBasketById(id: string) {
  return useQuery({
    queryKey: [...BASKETS_QUERY_KEY, 'public', 'by-id', id],
    queryFn: ({ signal }) => requestJson<{ basket: Basket }>(
      `/api/baskets/${encodeURIComponent(id)}`, { cache: 'no-store', signal },
    ),
    enabled: Boolean(id),
    staleTime: 30_000,
    retry: retryPublicBasketRead,
  });
}

// ════════════════════════════════════════════════════════════════════════════
// 3. ADMIN FETCH & MUTATIONS (Kataloq & Review İdarəetməsi)
// ════════════════════════════════════════════════════════════════════════════

export interface AdminBasketFilters {
  searchTerm: string;
  type: string;
  showArchived: boolean;
  source?: string;
  status?: string;
}

interface AdminBasketsPage {
  baskets: Basket[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

async function fetchAdminBasketsPage(filters: AdminBasketFilters, page: number, signal?: AbortSignal): Promise<AdminBasketsPage> {
  const params = new URLSearchParams({
    search: filters.searchTerm,
    type: filters.type,
    showArchived: String(filters.showArchived),
    limit: '100',
    page: String(page),
  });
  if (filters.source) params.set('source', filters.source);
  if (filters.status) params.set('status', filters.status);

  const res = await adminRequest(`/api/admin/baskets?${params}`, {
    signal,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Səbətlər yüklənərkən xəta baş verdi');
  }
  return res.json();
}

async function fetchAdminBaskets(filters: AdminBasketFilters, signal?: AbortSignal): Promise<AdminBasketsPage> {
  const first = await fetchAdminBasketsPage(filters, 1, signal);
  const { totalPages } = first.pagination;
  if (totalPages <= 1) return first;
  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) => fetchAdminBasketsPage(filters, index + 2, signal)),
  );
  return {
    baskets: [first, ...rest].flatMap(page => page.baskets),
    pagination: { ...first.pagination, page: 1, totalPages: 1 },
  };
}

export function useAdminBaskets(filters: AdminBasketFilters) {
  return useQuery({
    queryKey: [...ADMIN_BASKETS_QUERY_KEY, filters],
    queryFn: ({ signal }) => fetchAdminBaskets(filters, signal),
    staleTime: 1000 * 60 * 2,
    retry: 2,
  });
}

export function useCreateBasket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<Basket>) => {
      const res = await adminRequest('/api/admin/baskets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Səbət yaradılmadı');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BASKETS_QUERY_KEY });
    },
  });
}

export function useUpdateBasket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Basket> }) => {
      const res = await adminRequest(`/api/admin/baskets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Səbət yenilənmədi');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BASKETS_QUERY_KEY });
    },
  });
}

export function useArchiveBasket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await adminRequest(`/api/admin/baskets/${id}/archive`, {
        method: 'POST',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Arxivləşdirmə alınmadı');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BASKETS_QUERY_KEY });
    },
  });
}

export function useUnarchiveBasket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await adminRequest(`/api/admin/baskets/${id}/unarchive`, {
        method: 'POST',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Arxivdən çıxarma alınmadı');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BASKETS_QUERY_KEY });
    },
  });
}

export function useDeleteBasket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await adminRequest(`/api/admin/baskets/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Silinmə alınmadı');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BASKETS_QUERY_KEY });
    },
  });
}