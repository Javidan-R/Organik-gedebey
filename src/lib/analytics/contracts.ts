/** Shared definitions keep dashboard labels and database calculations consistent. */
export const ANALYTICS_PERIODS = [
  { value: '1d', label: 'Son 24 saat' }, { value: '7d', label: 'Son 7 gün' },
  { value: '30d', label: 'Son 30 gün' }, { value: '90d', label: 'Son 90 gün' },
  { value: '1y', label: 'Son 365 gün' },
] as const;
export type AnalyticsPeriod = typeof ANALYTICS_PERIODS[number]['value'];
const DAYS: Record<string, number> = { '1d': 1, '7d': 7, '30d': 30, '90d': 90, '1y': 365, month: 30, year: 365 };
export function analyticsWindow(period: string, now = new Date()): { start: Date | undefined; end: Date } {
  if (period === 'all') return { start: undefined, end: new Date(now) };
  if (!Object.hasOwn(DAYS, period)) throw new RangeError('Statistika dövrü düzgün deyil');
  return { start: new Date(now.getTime() - DAYS[period] * 86_400_000), end: new Date(now) };
}
export function analyticsNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}
export const analyticsMoney = (value: number | string) => new Intl.NumberFormat('az-AZ', { style: 'currency', currency: 'AZN', maximumFractionDigits: 2 }).format(analyticsNumber(value));
export type AccountAnalytics = {
  totalOrders: number; deliveredOrders: number; activeOrders: number; cancelledOrders: number;
  totalSpent: number; averageOrderValue: number; loyaltyPoints: number; addressCount: number;
};
export type AccountAnalyticsResponse = { analytics: AccountAnalytics; period: string; measuredAt: string };
export type DashboardAnalytics = {
  period: AnalyticsPeriod; measuredAt: string; dateRange: { start: string; end: string };
  metrics: { totalRevenue: number; totalOrders: number; totalUsers: number; totalProducts: number; avgOrderValue: number; deliveredOrders: number; confirmedOrders: number; cancelledOrders: number };
  dailyRevenue: { date: string; revenue: number; orders: number }[];
  recentOrders: { id: string; orderNumber: string; customerName: string; total: string; status: string; createdAt: string }[];
  topProducts: { productId: string | null; productName: string; totalSold: number; totalRevenue: number }[];
  lowStockProducts: { id: string; name: string; variantName: string; stock: number; minStock: number }[];
  ordersByStatus: { status: string; count: number; total: number }[];
};

/** Azerbaijan has UTC+04:00 boundaries; these are independent of the server timezone. */
export function bakuCalendarBounds(now = new Date()) {
  const offset = 4 * 60 * 60 * 1000;
  const local = new Date(now.getTime() + offset);
  return {
    day: new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - offset),
    month: new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - offset),
  };
}
