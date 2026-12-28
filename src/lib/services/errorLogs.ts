import { z } from 'zod';
import { db } from '@/lib/db';
import { errorLogs } from '@/lib/db/schema/errors';
import { logger } from '@/lib/logger';

export function parseErrorLogId(raw: string): number | null {
  if (!/^[1-9]\d{0,9}$/.test(raw)) return null;
  const id = Number(raw);
  return id <= 2_147_483_647 ? id : null;
}

/** Public ingest contract — only what the admin journal needs, nothing sensitive. */
export const clientErrorInput = z.object({
  message: z.string().trim().min(1).max(500),
  stack: z.string().max(6000).optional(),
  path: z.string().max(300).optional(),
  digest: z.string().max(120).optional(),
});
export type ClientErrorInput = z.infer<typeof clientErrorInput>;

function safePath(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw, 'https://relative.invalid');
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    return url.pathname.slice(0, 300);
  } catch {
    return raw.startsWith('/') ? raw.slice(0, 300) : null;
  }
}

/* Eyni xəta selinin jurnalı basdırmasının qarşısı — qısa pəncərədə dedupe. */
const recent = new Map<string, number>();
const DEDUPE_MS = 5 * 60_000;
const DEDUPE_MAX = 500;

function isDuplicate(key: string, windowMs: number): boolean {
  const now = Date.now();
  const last = recent.get(key);
  if (last !== undefined && now - last < windowMs) return true;
  if (recent.size >= DEDUPE_MAX) {
    for (const [entry, at] of recent) if (now - at > windowMs) recent.delete(entry);
    if (recent.size >= DEDUPE_MAX) recent.clear();
  }
  recent.set(key, now);
  return false;
}

export async function recordClientError(input: ClientErrorInput): Promise<void> {
  const message = input.message.slice(0, 500);
  const path = safePath(input.path);
  if (isDuplicate(`client|${message}|${path ?? ''}`, DEDUPE_MS)) return;
  try {
    await db.insert(errorLogs).values({
      level: 'ERROR',
      message,
      context: 'client',
      path,
      stackTrace: input.stack?.slice(0, 6000) ?? null,
      metadata: input.digest ? { digest: input.digest } : undefined,
    });
  } catch (error) {
    logger.error('[error-logs] Müştəri xətası yazılmadı', { error });
  }
}

export async function recordServerError(entry: {
  message: string;
  stack?: string;
  path?: string;
  method?: string;
  digest?: string;
}): Promise<void> {
  const message = entry.message.slice(0, 500);
  const path = safePath(entry.path);
  if (isDuplicate(`server|${message}|${path ?? ''}`, 60_000)) return;
  try {
    await db.insert(errorLogs).values({
      level: 'ERROR',
      message,
      context: 'server',
      path,
      method: entry.method?.slice(0, 10) ?? null,
      stackTrace: entry.stack?.slice(0, 6000) ?? null,
      metadata: entry.digest ? { digest: entry.digest } : undefined,
    });
  } catch (error) {
    logger.error('[error-logs] Server xətası yazılmadı', { error });
  }
}
