import { isBusinessDate } from '@/lib/commerce/reporting';

export type DashboardRangeKey = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'custom';
export interface ResolvedRange { key: DashboardRangeKey; startDate: string; endDate: string; label: string; }
export class DashboardRangeError extends Error { readonly status = 400; }
const format = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);

/** Calendar-only UTC arithmetic on Baku's local date avoids server timezone and DST differences. */
export function resolveDashboardRange(key: string | null, customStart?: string | null, customEnd?: string | null, now = new Date()): ResolvedRange {
  const today = new Date(new Date(now.getTime() + 4 * 3_600_000).toISOString().slice(0, 10) + 'T00:00:00Z');
  const tomorrow = addDays(today, 1);
  const range = (value: DashboardRangeKey, start: Date, end: Date, label: string) => ({ key: value, startDate: format(start), endDate: format(end), label });
  switch (key) {
    case null: case '': case 'today': return range('today', today, tomorrow, 'Bu gün');
    case 'yesterday': return range('yesterday', addDays(today, -1), today, 'Dünən');
    case 'last7': return range('last7', addDays(today, -6), tomorrow, 'Son 7 gün');
    case 'last30': return range('last30', addDays(today, -29), tomorrow, 'Son 30 gün');
    case 'thisMonth': return range('thisMonth', new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)), tomorrow, 'Bu ay');
    case 'lastMonth': return range('lastMonth', new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)), new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)), 'Keçən ay');
    case 'thisYear': return range('thisYear', new Date(Date.UTC(today.getUTCFullYear(), 0, 1)), tomorrow, 'Bu il');
    case 'custom': {
      if (!customStart || !customEnd || !isBusinessDate(customStart) || !isBusinessDate(customEnd)) throw new DashboardRangeError('Etibarlı başlanğıc və son tarix tələb olunur');
      const start = new Date(`${customStart}T00:00:00Z`), end = new Date(`${customEnd}T00:00:00Z`);
      if (start > end || end.getTime() - start.getTime() > 366 * 86_400_000) throw new DashboardRangeError('Tarix aralığı 1–367 gün olmalıdır');
      return range('custom', start, addDays(end, 1), 'Seçilmiş aralıq');
    }
    default: throw new DashboardRangeError('Hesabat aralığı düzgün deyil');
  }
}
export function resolveDashboardRangeFromSearchParams(params: URLSearchParams) {
  return resolveDashboardRange(params.get('range'), params.get('startDate'), params.get('endDate'));
}
