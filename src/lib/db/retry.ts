// src/lib/db/retry.ts
// Neon serverless (postgres.js) soyuq başlayanda CONNECT_TIMEOUT atır —
// ilk sorğu timeout ola bilər, amma 200-500ms sonra işləyir.
// Bütün oxuma sorğuları üçün vahid transient-xəta aşkarlanması + retry.

export type DbRetryOptions = {
  /** Cəhd sayı (defolt 3 — cəmi 1 + retries sorğu) */
  retries?: number;
  /** İlk gözləmə ms (hər cəhddə 2x artır) */
  baseDelayMs?: number;
  /** Ümumi max gözləmə ms */
  maxDelayMs?: number;
  /** Yalnız transient xətalarda retry et (defolt true) */
  onlyTransient?: number | boolean;
};

const TRANSIENT_CODES = new Set([
  'CONNECT_TIMEOUT',
  'CONNECTION_TIMEOUT',
  'CONNECT_END_TIMEOUT',
  'CONNECTION_CLOSED',
  'CONNECTION_DESTROYED',
  'CONNECTION_ENDED',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
  'EPIPE',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  '53300', // too_many_connections
]);

const TRANSIENT_MESSAGES = [
  'connect_timeout',
  'connection terminated',
  'connection closed',
  'server closed the connection',
  'terminating connection',
  'too many connections',
  'the database system is starting up',
  'can\'t reach database server',
];

/** Xəta zəncirində (cause/errors) transient DB kodu axtarır. */
export function isTransientDbError(error: unknown, depth = 0): boolean {
  if (depth > 4 || error == null) return false;
  if (typeof error !== 'object') return false;

  const code = (error as { code?: unknown }).code;
  if (typeof code === 'string' && TRANSIENT_CODES.has(code)) return true;

  const message = (error as { message?: unknown }).message;
  if (typeof message === 'string') {
    const lower = message.toLowerCase();
    if (TRANSIENT_MESSAGES.some(m => lower.includes(m))) return true;
  }

  // drizzle "Failed query" wrapper-i real səbəbi `cause`-da saxlayır
  const cause = (error as { cause?: unknown }).cause;
  if (cause && cause !== error) return isTransientDbError(cause, depth + 1);

  const errors = (error as { errors?: unknown }).errors;
  if (Array.isArray(errors)) {
    return errors.some(e => isTransientDbError(e, depth + 1));
  }

  return false;
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * DB sorğusunu transient xətalarda avtomatik retry ilə icra edir.
 * Qeyri-transient xətalar (məs. validasiya, NOT NULL) dərhal atılır.
 */
export async function withDbRetry<T>(
  fn: () => Promise<T>,
  options: DbRetryOptions = {},
): Promise<T> {
  const retries = options.retries ?? 3;
  const baseDelay = options.baseDelayMs ?? 250;
  const maxDelay = options.maxDelayMs ?? 2500;
  const onlyTransient = options.onlyTransient !== false;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const transient = isTransientDbError(error);
      if (attempt >= retries || (onlyTransient && !transient)) throw error;
      const delay = Math.min(maxDelay, baseDelay * 2 ** attempt);
      await sleep(delay + Math.random() * 120); // jitter — eyni anda reconnect storm-u önləyir
    }
  }
  throw lastError;
}

/**
 * Bütün catalog sorğularını bir sorğuda "isındırır" —
 * server start-da və ya ilk sorğudan əvvəl çağırılarsa
 * Neon soyuq başlanğıc timeout-u aradan qalxır.
 */
export async function warmDatabase(): Promise<boolean> {
  try {
    const { sql } = await import('drizzle-orm');
    const { db } = await import('@/lib/db');
    await withDbRetry(() => db.execute(sql`select 1`), { retries: 2, baseDelayMs: 300 });
    return true;
  } catch {
    return false;
  }
}
