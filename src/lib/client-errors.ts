// Brauzer xətalarını admin xəta jurnalına ötürür. Session başına eyni xəta bir dəfə.
const reported = new Set<string>();
const MAX_TRACKED = 200;

export function reportClientError(error: unknown, context?: { componentStack?: string | null; digest?: string }) {
  if (typeof window === 'undefined') return;
  try {
    const err = error instanceof Error ? error : new Error(String(error));
    const key = `${err.name}|${err.message}|${window.location.pathname}`;
    if (reported.has(key)) return;
    if (reported.size >= MAX_TRACKED) reported.clear();
    reported.add(key);

    const body = JSON.stringify({
      message: err.message || err.name || 'Naməlum xəta',
      stack: [err.stack, context?.componentStack].filter(Boolean).join('\n').slice(0, 6000) || undefined,
      path: window.location.pathname + window.location.search,
      digest: context?.digest,
    });
    void fetch('/api/errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* Hesabatın özü xəta verməməlidir */
  }
}
