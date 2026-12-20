import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { AuthError, requireAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { webVitals } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { vitalNames, type VitalName, type VitalSummary } from '@/lib/performance/vitals';

export { POST } from '@/app/api/analytics/web-vitals/route';

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const filter = and(gte(webVitals.createdAt, since), inArray(webVitals.metricName, vitalNames));
    const [grouped, poor] = await Promise.all([
      db.select({
        name: webVitals.metricName,
        average: sql<number>`avg(${webVitals.value})`.mapWith(Number),
        samples: sql<number>`count(*)`.mapWith(Number),
        poor: sql<number>`count(*) filter (where ${webVitals.rating} = 'poor')`.mapWith(Number),
      }).from(webVitals).where(filter).groupBy(webVitals.metricName),
      db.select({
        id: webVitals.id,
        name: webVitals.metricName,
        value: webVitals.value,
        path: webVitals.url,
        timestamp: webVitals.createdAt,
      }).from(webVitals)
        .where(and(filter, eq(webVitals.rating, 'poor')))
        .orderBy(desc(webVitals.createdAt), desc(webVitals.id))
        .limit(20),
    ]);

    const summary: VitalSummary = {
      totalMetrics: grouped.reduce((total, row) => total + row.samples, 0),
      poorMetricsCount: grouped.reduce((total, row) => total + row.poor, 0),
      metrics: grouped.map(row => ({ ...row, name: row.name as VitalName })),
      alerts: poor.map(row => ({
        ...row,
        value: Number(row.value),
        path: sanitizeStoredPath(row.path),
        timestamp: row.timestamp.toISOString(),
      })),
    };
    return NextResponse.json(summary, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: PRIVATE_HEADERS });
    }
    logger.error('[web-vitals] Xülasə yüklənmədi', { error });
    return NextResponse.json({ error: 'Performans məlumatı yüklənmədi' }, { status: 503, headers: PRIVATE_HEADERS });
  }
}

function sanitizeStoredPath(value: string) {
  try {
    return new URL(value, 'https://relative.invalid').pathname;
  } catch {
    return '/';
  }
}
