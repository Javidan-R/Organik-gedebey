// src/app/api/daily/report/route.ts
// Dövr hesabatı: GET ?from=YYYY-MM-DD&to=YYYY-MM-DD
// POST { settings: {...} } — yalnız ADMIN/SUPERADMIN (büdcə %, limitlər settings-də saxlanır)
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { logger } from '@/lib/logger';
import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { dailyRangeReport, dailyReportSettingsSchema, readDailySettings, DEFAULT_DAILY_SETTINGS } from '@/lib/reporting/daily';

const headers = { 'Cache-Control': 'private, no-store' };
const READ_ROLES = ['ADMIN', 'SUPERADMIN', 'MANAGER'] as const;
const WRITE_ROLES = ['ADMIN', 'SUPERADMIN'] as const;

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, [...READ_ROLES]);
    const params = new URL(request.url).searchParams;
    const report = await dailyRangeReport(params.get('from') ?? '', params.get('to') ?? '');
    return NextResponse.json(report, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 400 });
    logger.error('[daily/report] GET error:', error);
    return NextResponse.json({ error: 'Hesabat yüklənmədi. Yenidən cəhd edin.' }, { status: 500 });
  }
}

const postSchema = z.object({ settings: dailyReportSettingsSchema });

export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, [...WRITE_ROLES]);
    await requireCsrf(request);
    const body = postSchema.parse(await request.json());
    const current = await readDailySettings();
    const merged = { ...current, ...body.settings };
    // Limitləri yenidən yoxla (partial schema default-ları silə bilər)
    const validated = dailyReportSettingsSchema.parse(merged);
    await db.insert(settings).values({ key: 'dailyReport', value: validated, updatedAt: new Date() })
      .onConflictDoUpdate({ target: settings.key, set: { value: sql`excluded.value`, updatedAt: new Date() } });
    return NextResponse.json({ settings: { ...DEFAULT_DAILY_SETTINGS, ...validated } }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Ayarlar düzgün deyil', details: error.issues }, { status: 400 });
    logger.error('[daily/report] POST error:', error);
    return NextResponse.json({ error: 'Ayarlar saxlanılmadı.' }, { status: 500 });
  }
}
