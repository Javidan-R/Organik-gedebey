'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { adminFetch } from '@/lib/fetch-admin';
import { expenseContract } from '@/lib/commerce/finance-contracts';

export const financeExpensesKey = ['finance', 'expenses'] as const;
const summaryContract = z.object({
  rows: z.array(z.object({
    date: z.iso.date(),
    category: z.string(),
    amount: z.coerce.number().finite(),
  })),
});
const pageContract = z.object({
  expenses: z.array(expenseContract),
  pagination: z.object({ page: z.number().int(), total: z.number().int(), totalPages: z.number().int() }),
});

export type ExpenseSummaryRow = z.infer<typeof summaryContract>['rows'][number];
const endpoint = '/api/admin/finance/expenses';

export function useFinanceExpenseSummary() {
  return useQuery({
    queryKey: [...financeExpensesKey, 'summary'],
    queryFn: async ({ signal }) => summaryContract.parse(
      await adminFetch(endpoint + '?view=summary', { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) })
    ).rows,
    staleTime: 30_000,
    retry: false,
  });
}

export function useFinanceExpensePage(page: number, category: string) {
  return useQuery({
    queryKey: [...financeExpensesKey, 'page', page, category],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: String(page), limit: '25', includeTotals: 'false' });
      if (category) params.set('category', category);
      return pageContract.parse(await adminFetch(endpoint + '?' + params, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
      }));
    },
    placeholderData: keepPreviousData,
    retry: false,
  });
}
