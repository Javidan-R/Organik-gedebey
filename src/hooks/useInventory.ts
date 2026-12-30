// src/hooks/useInventory.ts
'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';
import { invalidateCommerce } from '@/lib/commerce/query-invalidation';

export type InventoryItem = {
  productId: string;
  productName: string;
  slug: string;
  categoryName: string | null;
  totalStock: number;
  minStock: number;
  status: 'ok' | 'low' | 'critical';
  lowBy: number;
  ageDays: number;
  tags: string[];
  isOrganic: boolean;
  isSeasonal: boolean;
  variants: Array<{
    id: string;
    name: string;
    stock: number;
    minStock: number;
  }>;
};

export function useInventory() {
  return useQuery<InventoryItem[]>({
    queryKey: ['admin-inventory'],
    queryFn: ({ signal }) => adminFetch('/api/admin/inventory', { signal }),
    staleTime: 30_000, // 30 saniyə
  });
}

export function useAdjustStock() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { productId: string; variantId?: string; newVariant?: { name: string; unit?: string; basePrice?: string; minStock?: number; weight?: string }; delta: number; measuredQuantity?: string; notes?: string; operationId?: string; unitCost?: string; salePrice?: string; expectedPrice?: string; type?: 'PURCHASE' | 'SPOILAGE' }) =>
      adminFetch<{ success: boolean; newStock: number; logId: string }>('/api/admin/inventory/stock', {
        method: 'POST',
        body: payload,
      }),
    onSuccess: () => {
      return invalidateCommerce(queryClient);
    },
  });
}