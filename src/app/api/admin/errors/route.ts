import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, gte, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuthError, requireAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { errorLogs } from '@/lib/db/schema/errors';
import { logger } from '@/lib/logger';
import { parsePaginationParams } from '@/lib/validation';

const headers = { 'Cache-Control': 'private, no-store' };
const periods = { '1h': 1, '24h': 24, '7d': 168, '30d': 720 } as const;
const filters = z.object({
  search: z.string().trim().max(150).default(''),
  level: z.enum(['all', 'ERROR', 'WARNING', 'INFO', 'DEBUG']).default('all'),
  status: z.enum(['all', 'resolved', 'unresolved']).default('all'),
  timeRange: z.enum(['all', '1h', '24h', '7d', '30d']).default('all'),
});

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    const query = request.nextUrl.searchParams;
    const parsed = filters.safeParse(Object.fromEntries(query));
    if (!parsed.success) return NextResponse.json({ error: 'Jurnal filtri düzgün deyil' }, { status: 400, headers });
    const { search, level, status, timeRange } = parsed.data;
    const { limit, offset } = parsePaginationParams(query);
    const now = Date.now();
    const since = (hours: number) => new Date(now - hours * 3_600_000);
    const term = search ? `%${search.replace(/[\\%_]/g, '\\$&')}%` : null;

    const conditions = and(
      term ? or(ilike(errorLogs.message, term), ilike(errorLogs.context, term), ilike(errorLogs.path, term)) : undefined,
      level === 'all' ? undefined : eq(errorLogs.level, level),
      status === 'all' ? undefined : eq(errorLogs.resolved, status === 'resolved'),
      timeRange === 'all' ? undefined : gte(errorLogs.timestamp, since(periods[timeRange])),
    );
    const [errors, [statistics]] = await Promise.all([
      db.select().from(errorLogs).where(conditions)
        .orderBy(desc(errorLogs.timestamp), desc(errorLogs.id)).limit(limit).offset(offset),
      db.select({
        total: sql<number>`count(*)`.mapWith(Number),
        errors: sql<number>`count(*) filter (where level = 'ERROR')`.mapWith(Number),
        warnings: sql<number>`count(*) filter (where level = 'WARNING')`.mapWith(Number),
        info: sql<number>`count(*) filter (where level = 'INFO')`.mapWith(Number),
        debug: sql<number>`count(*) filter (where level = 'DEBUG')`.mapWith(Number),
        resolved: sql<number>`count(*) filter (where resolved)`.mapWith(Number),
        unresolved: sql<number>`count(*) filter (where not resolved)`.mapWith(Number),
        critical: sql<number>`count(*) filter (where level = 'ERROR' and not resolved)`.mapWith(Number),
        last24h: sql<number>`count(*) filter (where ${gte(errorLogs.timestamp, since(24))})`.mapWith(Number),
        last7d: sql<number>`count(*) filter (where ${gte(errorLogs.timestamp, since(168))})`.mapWith(Number),
        last30d: sql<number>`count(*) filter (where ${gte(errorLogs.timestamp, since(720))})`.mapWith(Number),
      }).from(errorLogs),
    ]);
    return NextResponse.json({ errors, statistics }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('[error-logs] Siyahı yüklənmədi', { error });
    return NextResponse.json({ error: 'Jurnal yüklənmədi' }, { status: 503, headers });
  }
}
