// src/lib/client-api-events.ts
// Eyni domain-ə gedən /api/ fetch-lərin nəticəsini pəncərəyə
// "yaylaq:api-result" hadisəsi kimi yayır — OfflineBanner və
// gələcək monitoring komponentləri bunu dinləyir.
// fetch bir dəfə wrap olunur (idempotent).

export type ApiResultDetail = {
  ok: boolean;
  status: number;
  url: string;
  durationMs: number;
};

const MARK = '__yaylaqApiInstrumented';

export function installApiResultEvents() {
  if (typeof window === 'undefined') return;
  const w = window as unknown as Record<string, unknown>;
  if (w[MARK]) return;
  w[MARK] = true;

  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const started = performance.now();
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    try {
      const response = await original(input, init);
      /* Yalnız eyni-domain API sorğuları sayılır —
         shape/images/3rd-party noise-u filtrləyir. */
      if (url.includes('/api/')) {
        window.dispatchEvent(new CustomEvent<ApiResultDetail>('yaylaq:api-result', {
          detail: {
            ok: response.ok,
            status: response.status,
            url,
            durationMs: Math.round(performance.now() - started),
          },
        }));
      }
      return response;
    } catch (error) {
      if (url.includes('/api/')) {
        window.dispatchEvent(new CustomEvent<ApiResultDetail>('yaylaq:api-result', {
          detail: { ok: false, status: 0, url, durationMs: Math.round(performance.now() - started) },
        }));
      }
      throw error;
    }
  };
}
