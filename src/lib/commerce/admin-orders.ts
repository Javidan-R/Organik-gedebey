/** Build admin filters using an exclusive Baku calendar boundary, on every server timezone. */
export function buildOrderSearch(filters: { search: string; status: string; paymentStatus: string; dateRange: string; page: number }, now = new Date()) {
  const params = new URLSearchParams({ search: filters.search.trim(), status: filters.status, paymentStatus: filters.paymentStatus, page: String(filters.page), limit: '50' });
  if (filters.dateRange !== 'all') {
    const local = new Date(now.getTime() + 4 * 3_600_000);
    const today = local.toISOString().slice(0, 10);
    const start = new Date(`${today}T00:00:00Z`);
    if (filters.dateRange === 'week') start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
    if (filters.dateRange === 'month') start.setUTCDate(1);
    params.set('dateFrom', `${start.toISOString().slice(0, 10)}T00:00:00+04:00`);
    const end = new Date(`${today}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 1);
    params.set('dateTo', `${end.toISOString().slice(0, 10)}T00:00:00+04:00`);
  }
  return params;
}

/** Bound bulk writes so selecting a page cannot consume the entire database pool. */
export async function settleInBatches<T>(items: readonly T[], write: (item: T) => Promise<unknown>, concurrency = 4): Promise<PromiseSettledResult<unknown>[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('Invalid concurrency');
  const results: PromiseSettledResult<unknown>[] = [];
  for (let index = 0; index < items.length; index += concurrency) {
    results.push(...await Promise.allSettled(items.slice(index, index + concurrency).map(write)));
  }
  return results;
}

/** Date-only end filters include that Baku day; timestamp ends are already exclusive. */
export function orderDateBoundary(value: string, end = false): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const calendar = new Date(`${value}T00:00:00Z`);
    if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== value) throw new Error('Tarix düzgün deyil');
    const date = new Date(`${value}T00:00:00+04:00`);
    return end ? new Date(date.getTime() + 86_400_000) : date;
  }
  if (!/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) throw new Error('Saat qurşağı tələb olunur');
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('Tarix düzgün deyil');
  return date;
}
