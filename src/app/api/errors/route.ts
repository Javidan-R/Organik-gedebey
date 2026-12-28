import { NextRequest, NextResponse } from 'next/server';
import { AuthError, optionalAuth } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { clientErrorInput, recordClientError } from '@/lib/services/errorLogs';

const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: NextRequest) {
  try {
    const { user } = await optionalAuth(request);
    const rate = checkRateLimit('client-errors', user?.id ?? getClientIp(request), 20, 60_000);
    if (!rate.allowed) {
      const { body, ...init } = rateLimitResponse('Çox sayda xəta hesabatı göndərilib', rate.retryAfterSec);
      return NextResponse.json(body, { ...init, headers });
    }

    const parsed = clientErrorInput.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Xəta məlumatı düzgün deyil' }, { status: 400, headers });
    }
    await recordClientError(parsed.data);
    return new NextResponse(null, { status: 204, headers });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers });
    }
    logger.error('[client-errors] Qəbul olunmadı', { error });
    return NextResponse.json({ error: 'Xəta hesabatı qəbul olunmadı' }, { status: 503, headers });
  }
}
