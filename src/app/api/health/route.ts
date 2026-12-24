// src/app/api/health/route.ts
// İctimai health-check: DB bağlantısını ölçür, latency qaytarır.
// Monitoring/uptime alətləri və manual diaqnostika üçün.
// Heç bir daxili məlumat sızdırmır — yalnız status + ms.
import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { withDbRetry } from '@/lib/db/retry';

export const dynamic = 'force-dynamic';

export async function GET() {
  const started = Date.now();
  try {
    /* Bir sorğu ilə real round-trip ölçülür; retry qoşulub
       soyuq başlanğıc timeout-u sağlam ölçü verməyə imkan yaradır. */
    await withDbRetry(() => db.execute(sql`select 1`), {
      retries: 2,
      baseDelayMs: 250,
      maxDelayMs: 1500,
    });
    const latencyMs = Date.now() - started;
    return NextResponse.json(
      {
        status: 'ok',
        db: 'up',
        latencyMs,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          // proxy-lər bir az keşləyə bilər — health-check həmişə canlı qalmalı
          'CDN-Cache-Control': 'no-store',
        },
      },
    );
  } catch {
    const latencyMs = Date.now() - started;
    return NextResponse.json(
      {
        status: 'degraded',
        db: 'down',
        latencyMs,
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
