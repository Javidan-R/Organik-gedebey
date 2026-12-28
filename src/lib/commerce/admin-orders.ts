/** Build admin filters using an exclusive Baku calendar boundary, on every server timezone. */
export function buildOrderSearch(filters: { search: string; status: string; paymentStatus: string; dateRange: string; page: number; from?: string; to?: string; attention?: string }, now = new Date()) {
  const params = new URLSearchParams({ search: filters.search.trim(), status: filters.status, paymentStatus: filters.paymentStatus, page: String(filters.page), limit: '50' });
  if (filters.attention && filters.attention !== 'all') params.set('attention', filters.attention);
  if (filters.dateRange === 'custom') {
    if (filters.from) params.set('dateFrom', filters.from);
    if (filters.to) params.set('dateTo', filters.to);
  } else if (['today', 'week', 'month'].includes(filters.dateRange)) {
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

export function parseOrderListFilters(params: Pick<URLSearchParams, 'get'>) {
  const pick = (key: string, choices: readonly string[]) => {
    const value = params.get(key);
    return value && choices.includes(value) ? value : 'all';
  };
  return {
    search: params.get('search')?.slice(0, 100) ?? '',
    status: pick('status', ['PENDING','CONFIRMED','PREPARING','READY_FOR_DELIVERY','OUT_FOR_DELIVERY','DELIVERED','CANCELLED','REFUNDED']),
    paymentStatus: pick('paymentStatus', ['UNPAID','PAID','PARTIALLY_REFUNDED','REFUNDED']),
    fulfillment: pick('fulfillment', ['pickup','delivery','pos']),
    attention: pick('attention', ['stale','unassigned','unpaid']),
    from: params.get('from') ?? '', to: params.get('to') ?? '',
    dateRange: params.get('from') || params.get('to') ? 'custom' : pick('dateRange', ['today','week','month','custom']),
  };
}

export function validOrderDateInterval(from: string | null, to: string | null) {
  try {
    const start = from ? orderDateBoundary(from) : undefined;
    const end = to ? orderDateBoundary(to, true) : undefined;
    return !start || !end || start < end;
  } catch { return false; }
}
