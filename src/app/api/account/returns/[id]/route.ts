import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { orderReturns } from '@/lib/db/schema';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';

const headers = { 'Cache-Control': 'private, no-store' };

/** DELETE /api/account/returns/[id] — müştəri gözləyən sorğusunu ləğv edir. */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(request);
  const { allowed, retryAfterSec } = checkRateLimit('account:return-cancel', ip, 20, 60 * 60 * 1000);
  if (!allowed) {
    const { body, status, headers: rl } = rateLimitResponse('Çox sayda cəhd. Bir saat sonra yenidən cəhd edin.', retryAfterSec);
    return NextResponse.json(body, { status, headers: { ...headers, ...rl } });
  }
  try {
    const { user } = await requireCustomerAuth(request);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Sorğu tapılmadı' }, { status: 404, headers });
    }
    const updated = await db
      .update(orderReturns)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(and(eq(orderReturns.id, id), eq(orderReturns.userId, user.id), eq(orderReturns.status, 'REQUESTED')))
      .returning({ id: orderReturns.id });
    if (!updated.length) {
      return NextResponse.json({ error: 'Yalnız gözləyən vəziyyətindəki sorğu ləğv oluna bilər' }, { status: 400, headers });
    }
    return NextResponse.json({ success: true }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    return NextResponse.json({ error: 'Sorğu ləğv edilə bilmədi' }, { status: 503, headers });
  }
}
