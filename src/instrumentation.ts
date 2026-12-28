import type { Instrumentation } from 'next';

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || !process.env.SENTRY_DSN) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend(event) {
      delete event.request;
      delete event.user;
      delete event.breadcrumbs;
      return event;
    },
  });
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  /* VACIB: node-only import-lar birbaşa `if` branch-INƏ qoyuruq.
     `if (...) return;` sonrası kursən webpack asılılıqları yenə də
     browser/edge compilation-ə salır → postgres-in "net"/"stream"
     built-in-ləri həll olunmur və BÜTÜN sayt 500 verirdi.
     `process.env.NEXT_RUNTIME` hər runtime üçün build-time define-dır;
     branch yalnız nodejs-də qalır, qalan compilation-lərdə skipped olur. */
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { recordServerError } = await import('@/lib/services/errorLogs');
    void recordServerError({
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      path: request.path,
      method: request.method,
      digest: context.routePath,
    });
    if (process.env.SENTRY_DSN) {
      const Sentry = await import('@sentry/nextjs');
      Sentry.captureException(error, { tags: { route: context.routePath } });
    }
  }
};
