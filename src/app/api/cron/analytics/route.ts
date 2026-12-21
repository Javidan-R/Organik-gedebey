// ============================================================
// src/app/api/cron/analytics/route.ts
// PHASE 2 — Gündəlik snapshot hesablama cron endpoint-i
// ============================================================
//
// Vercel Cron hər gün 00:10-da (Bakı vaxtı üçün UTC+4 nəzərə alınıb)
// bu endpoint-i çağırır və DÜNƏNKİ günün snapshot-unu hesablayır.
// Həmçinin admin panelindən konkret tarix üçün manual POST edilə bilər.

import { NextRequest, NextResponse } from 'next/server';
import { recomputeDaySnapshot } from '@/lib/db/repositories/analyticsRepository';
import { invalidateDashboardCache } from '@/lib/cache/dashboardCache';
import { requireAuth, AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { requireCsrf } from '@/lib/csrf';
import { resolveDashboardRange } from '@/lib/dashboard/dateRanges';
import { isBusinessDate } from '@/lib/commerce/reporting';
 
function yesterdayStr(): string {
  return resolveDashboardRange('yesterday').startDate;
}

// ─── Vercel Cron çağırışı (GET, CRON_SECRET ilə qorunur) ───────────────────
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const dateStr = yesterdayStr();
    const result = await recomputeDaySnapshot(dateStr);
    await invalidateDashboardCache();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    logger.error('[cron/analytics] GET error:', error);
    return NextResponse.json({ error: 'Snapshot hesablanmadı' }, { status: 500 });
  }
}

// ─── Admin panelindən manual "Yenidən hesabla" düyməsi (POST) ──────────────
export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await requireCsrf(request);

    const body = await request.json().catch(() => ({}));
    const dateStr: string = body.date ?? yesterdayStr();

    if (typeof dateStr !== 'string' || !isBusinessDate(dateStr)) {
      return NextResponse.json({ error: 'Tarix formatı YYYY-MM-DD olmalıdır' }, { status: 400 });
    }

    const result = await recomputeDaySnapshot(dateStr);
    await invalidateDashboardCache();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[cron/analytics] POST error:', error);
    return NextResponse.json({ error: 'Snapshot hesablanmadı' }, { status: 500 });
  }
}
