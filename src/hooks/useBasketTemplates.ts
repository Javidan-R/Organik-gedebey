// src/hooks/useBasketTemplates.ts
import { adminFetch } from '@/lib/fetch-admin';
import { requestJson } from '@/lib/api/client';
import type { TableTemplate } from '@/lib/validations/tableTemplate';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

const TEMPLATES_QUERY_KEY = ['basket-templates'];

// ═══════════════════════════════════════════════════════════
// Public fetch
// ═══════════════════════════════════════════════════════════
async function fetchPublicTemplates(params?: {
  type?: string;
  placement?: 'home-table';
  limit?: number;
}, signal?: AbortSignal): Promise<TableTemplate[]> {
  const searchParams = new URLSearchParams();
  if (params?.type) searchParams.set('type', params.type);
  if (params?.placement) searchParams.set('placement', params.placement);
  if (params?.limit) searchParams.set('limit', String(params.limit));

  const queryString = searchParams.toString();
  const url = `/api/basket-templates${queryString ? `?${queryString}` : ''}`;

  const boundedSignal = signal && typeof AbortSignal.any === 'function' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.any([signal, AbortSignal.timeout(10_000)]) : signal;
  const data = await requestJson<{ templates: TableTemplate[] }>(url, { signal: boundedSignal });
  return data.templates || [];
}

export function useBasketTemplates(params?: {
  type?: string;
  placement?: 'home-table';
  limit?: number;
}) {
  return useQuery({
    queryKey: [...TEMPLATES_QUERY_KEY, 'public', params],
    queryFn: ({ signal }) => fetchPublicTemplates(params, signal),
    staleTime: 60_000,
    retry: false,
  });
}

// ═══════════════════════════════════════════════════════════
// Admin fetch
// ═══════════════════════════════════════════════════════════
async function fetchAdminTemplates(filters?: {
  type?: string;
  isActive?: boolean;
  search?: string;
}, signal?: AbortSignal): Promise<TableTemplate[]> {
  const params = new URLSearchParams();
  if (filters?.type) params.set('type', filters.type);
  if (filters?.isActive !== undefined) params.set('isActive', String(filters.isActive));
  if (filters?.search) params.set('search', filters.search);

  const data = await adminFetch<{ templates: TableTemplate[] }>(`/api/admin/basket-templates?${params}`, { signal });
  return data.templates || [];
}

export function useAdminBasketTemplates(filters?: {
  type?: string;
  isActive?: boolean;
  search?: string;
}) {
  return useQuery({
    queryKey: [...TEMPLATES_QUERY_KEY, 'admin', filters],
    queryFn: ({ signal }) => fetchAdminTemplates(filters, signal),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
  });
}

// ═══════════════════════════════════════════════════════════
// Admin mutations
// ═══════════════════════════════════════════════════════════
async function createTemplate(data: unknown): Promise<TableTemplate> {
  const result = await adminFetch<{ template: TableTemplate }>('/api/admin/basket-templates', { method: 'POST', body: data });
  return result.template;
}

export function useCreateBasketTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createTemplate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TEMPLATES_QUERY_KEY });
    },
  });
}
