// src/hooks/useDailyMetrics.ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';

export type DailyMetrics = {
  date: string;
  revenue: number;
  orderCount: number;
  expenses: number;
  profit: number;
};

export function useDailyMetrics(date: string) {
  return useQuery<DailyMetrics>({
    queryKey: ['daily-stats', date],
    queryFn: async ({ signal }) => {
      const data = await adminFetch<{ date: string; summary: { totalSales: number; totalExpenses: number; profit: number; orderCount: number } }>(`/api/daily/stats?date=${encodeURIComponent(date)}`, { signal });
      return { date: data.date, revenue: data.summary.totalSales, expenses: data.summary.totalExpenses, profit: data.summary.profit, orderCount: data.summary.orderCount };
    },
    staleTime: 1000 * 60 * 5, // 5 minutes cache
    enabled: !!date,
    retry: 1,
  });
}