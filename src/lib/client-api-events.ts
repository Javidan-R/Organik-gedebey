// Instrument only local API requests, excluding navigation cancellations.
export type ApiResultDetail = {
  ok: boolean;
  status: number;
  url: string;
  durationMs: number;
};

const MARK = '__yaylaqApiInstrumented';

export function installApiResultEvents() {
  if (typeof window === 'undefined') return;
  const marker = window as unknown as Record<string, unknown>;
  if (marker[MARK]) return;
  marker[MARK] = true;

  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const started = performance.now();
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    let localApi = false;
    try {
      const target = new URL(url, window.location.href);
      localApi = target.origin === window.location.origin && target.pathname.startsWith('/api/');
    } catch { /* Let native fetch handle invalid URLs. */ }

    const report = (ok: boolean, status: number) => {
      if (!localApi) return;
      window.dispatchEvent(new CustomEvent<ApiResultDetail>('yaylaq:api-result', {
        detail: { ok, status, url, durationMs: Math.round(performance.now() - started) },
      }));
    };
    try {
      const response = await original(input, init);
      report(response.ok, response.status);
      return response;
    } catch (error) {
      const signal = init?.signal ?? (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);
      const cancelled = error instanceof DOMException && error.name === 'AbortError'
        || signal?.aborted && signal.reason?.name !== 'TimeoutError';
      if (!cancelled) report(false, 0);
      throw error;
    }
  };
}
