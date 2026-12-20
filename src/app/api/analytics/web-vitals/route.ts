import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { webVitals } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { webVitalInput } from '@/lib/performance/vitals';

const MAX_BODY_BYTES = 2048;

async function readPayload(request: NextRequest) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return { status: 413 } as const;
  const reader = request.body?.getReader();
  if (!reader) return { status: 400 } as const;

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let bytes = 0;
    let body = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { status: 413 } as const;
      }
      body += decoder.decode(value, { stream: true });
    }
    const parsed = webVitalInput.safeParse(JSON.parse(body + decoder.decode()));
    return parsed.success ? { status: 200, data: parsed.data } as const : { status: 400 } as const;
  } catch {
    return { status: 400 } as const;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: NextRequest) {
  const rate = checkRateLimit('web-vitals', getClientIp(request), 90, 60_000);
  if (!rate.allowed) {
    const { body, ...init } = rateLimitResponse('Çox sayda ölçüm göndərilib', rate.retryAfterSec);
    return NextResponse.json(body, init);
  }

  const parsed = await readPayload(request);
  if (parsed.status !== 200) {
    return NextResponse.json({ error: 'Ölçüm məlumatı qəbul edilmədi' }, { status: parsed.status });
  }

  const { name, value, rating, url, deviceType, connectionType } = parsed.data;
  try {
    await db.insert(webVitals).values({
      metricName: name,
      value: value.toFixed(3),
      rating,
      url,
      deviceType,
      connectionType,
    });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    logger.error('[web-vitals] Məlumat yazılmadı', { error });
    return NextResponse.json({ error: 'Ölçüm saxlanmadı' }, { status: 503 });
  }
}
