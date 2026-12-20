// src/hooks/useDailyReport.ts
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminFetch } from '@/lib/fetch-admin';

export interface DailyKpi { value: number | null; previous: number | null; change: number | null }

export interface DailyReportDay {
  day: string; revenue: number; grossSales: number; discount: number; delivery: number; coupon: number;
  orders: number; customers: number; cogs: number; expenses: number; spoilage: number; purchases: number;
  ledgerIn: number; ledgerOut: number; salesReceived: number; refunds: number;
  avgTicket: number; netProfit: number; netMargin: number | null; grossMargin: number | null;
}

export interface DailyReportTotals extends Omit<DailyReportDay, 'day' | 'avgTicket' | 'netMargin' | 'grossMargin'> {
  avgTicket: number; grossProfit: number; netProfit: number; cashFlow: number;
  grossMargin: number | null; netMargin: number | null; expenseRatio: number | null; spoilageRatio: number | null;
}

export interface DailyReportSettings {
  budgetPercent: number; marginTarget: number; idleDays: number; monthlySalesTarget: number;
  expenseRatioLimit: number; marginFloor: number; spoilageLimit: number;
}

export interface DailyReportResponse {
  from: string; to: string; days: number; today: string;
  totals: DailyReportTotals;
  kpis: Record<'revenue' | 'orders' | 'netProfit' | 'avgTicket' | 'grossMargin' | 'netMargin' | 'expenses' | 'spoilage' | 'customers', DailyKpi>;
  daily: DailyReportDay[];
  comparison: { previousFrom: string; previousTo: string; totals: DailyReportTotals };
  alerts: { level: 'red' | 'yellow' | 'blue'; code: string; title: string; detail: string; tab: string }[];
  budget: { monthNet: number; percent: number; newStockBudget: number; reserve: number; isLoss: boolean };
  forecast: { daysInMonth: number; elapsed: number; remaining: number; avgDailyRevenue: number; mtdRevenue: number; projectedRevenue: number; trendSlope: number; target: number; targetProgress: number | null };
  settings: DailyReportSettings;
  lockedThrough: string | null;
  idleProducts: string[];
}

export function useDailyReport(from: string, to: string, enabled = true) {
  return useQuery<DailyReportResponse>({
    queryKey: ['daily-report', from, to],
    queryFn: ({ signal }) => adminFetch(`/api/daily/report?from=${from}&to=${to}`, { signal }),
    enabled: enabled && !!from && !!to,
    staleTime: 1000 * 30,
  });
}

export function useSaveDailySettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: Partial<DailyReportSettings>) =>
      adminFetch('/api/daily/report', { method: 'POST', body: { settings } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['daily-report'] }),
  });
}

export type DrillKind = 'sales' | 'cogs' | 'margin' | 'expense' | 'spoilage' | 'stock';
export interface DrillResponse { kind: DrillKind; rows: Record<string, unknown>[]; byCategory?: Record<string, unknown>[]; byProduct?: Record<string, unknown>[]; detail?: Record<string, unknown>[]; idleDays?: number }

export function useDrilldown(kind: DrillKind | null, from: string, to: string) {
  return useQuery<DrillResponse>({
    queryKey: ['daily-drilldown', kind, from, to],
    queryFn: ({ signal }) => adminFetch(`/api/daily/drilldown?kind=${kind}&from=${from}&to=${to}`, { signal }),
    enabled: !!kind && !!from && !!to,
    staleTime: 1000 * 60,
  });
}
