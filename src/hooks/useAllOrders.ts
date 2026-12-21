'use client';

import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';

export type FinanceOrderItem = {
  productId: string;
  qty: number;
  priceAtOrder: string | number | null;
  costAtOrder?: string | number | null;
};

export type FinanceOrder = {
  id: string;
  orderNumber: string;
  createdAt: string;
  status: string;
  paymentStatus: string;
  total: string | number;
  items: FinanceOrderItem[];
};

type OrdersPage = {
  orders: FinanceOrder[];
  pagination: { page: number; totalPages: number; total: number };
};

const MAX_PAGES = 50; // 50 × 100 = 5000 sifariş

/** Maliyyə hesabatları üçün bütün sifarişləri səhifə-səhifə yükləyir. */
export function useAllOrders() {
  return useQuery({
    queryKey: ['finance', 'all-orders'],
    queryFn: async ({ signal }) => {
      const all: FinanceOrder[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const data = await adminFetch<OrdersPage>(`/api/orders?limit=100&page=${page}`, { signal });
        all.push(...(data.orders ?? []));
        totalPages = Math.min(MAX_PAGES, Math.max(1, Number(data.pagination?.totalPages) || 1));
        page += 1;
      } while (page <= totalPages);
      return all;
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
