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
      // Əvvəlcə 1-ci səhifədən ümumi səhifə sayını öyrənirik.
      const first = await adminFetch<OrdersPage>(`/api/orders?limit=100&page=1`, { signal });
      const totalPages = Math.min(MAX_PAGES, Math.max(1, Number(first.pagination?.totalPages) || 1));
      const pages = [first.orders ?? []];
      // Qalan səhifələri 4-lüqlə paralel yükləyirik — 50 ardıcıl sorğu əvəzinə.
      for (let start = 2; start <= totalPages; start += 4) {
        const batch = await Promise.all(
          Array.from({ length: Math.min(4, totalPages - start + 1) }, (_, i) =>
            adminFetch<OrdersPage>(`/api/orders?limit=100&page=${start + i}`, { signal })
              .then(data => data.orders ?? [])),
        );
        pages.push(...batch);
      }
      return pages.flat();
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
