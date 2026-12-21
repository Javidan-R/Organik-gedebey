// src/hooks/use-orders.ts
'use client';

import type { Order } from '@/types/orders';
import type { OrderStatusRequest } from '@/lib/commerce/admin-order-action';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import { invalidateCommerce } from '@/lib/commerce/query-invalidation';

const ORDERS_QUERY_KEY = ['orders'];

export function useOrders(filters?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: [...ORDERS_QUERY_KEY, filters],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (filters?.page) params.set('page', filters.page.toString());
      if (filters?.limit) params.set('limit', filters.limit.toString());
      if (filters?.status) params.set('status', filters.status);
      if (filters?.search) params.set('search', filters.search);
      if (filters?.dateFrom) params.set('dateFrom', filters.dateFrom);
      if (filters?.dateTo) params.set('dateTo', filters.dateTo);
      const queryString = params.toString();
      const url = `/api/orders${queryString ? `?${queryString}` : ''}`;
      return adminFetch<{
        orders: Order[];
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
        };
      }>(url, { signal });
    },
    staleTime: 1000 * 10,
    refetchOnWindowFocus: true,
    refetchInterval: 1000 * 30,
    refetchIntervalInBackground: false,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ORDERS_QUERY_KEY });
  };

  return { ...query, refresh };
}

export function useUpdateOrderStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...body }: OrderStatusRequest & { id: string }) =>
      adminFetch(`/api/orders/${id}/status`, {
        method: 'PATCH',
        body,
      }),
    onSuccess: () => {
      return invalidateCommerce(queryClient);
    },
    onError: (error) => {
      console.error('Failed to update order status:', error);
    },
  });
}