import { reserveLoginAttempt } from '@/lib/auth/login-protection';
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';
// src/app/api/auth/login/route.ts
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { loginSchema, validationFields } from '@/lib/auth/schemas';
import { customerSession } from '@/lib/auth/contracts';
import { signCustomerToken, COOKIE_CUSTOMER } from '@/lib/auth/jwt';
import { customerCookieOptions } from '@/lib/auth/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';
 
export async function POST(req: NextRequest) {
  if (!isTrustedMutationOrigin(req)) return NextResponse.json({ error: 'Sorğunun mənbəyi etibarsızdır' }, { status: 403 });
  const ip = getClientIp(req);
  const limit = checkRateLimit('auth:customer-login', ip, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Çox sayda uğursuz cəhd. 15 dəqiqə sonra yenidən cəhd edin.',
      limit.retryAfterSec
    );
    return NextResponse.json(body, { status, headers });
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Email və şifrə tələb olunur', details: parsed.error.issues, fields: validationFields(parsed.error.issues) },
      { status: 400 }
    );
  }
  const { email, password } = parsed.data;
  const accountKey = email.toLowerCase().trim();

  // Hesab-əsaslı limit: IP-ni dəyişən credential-stuffing cəhdlərini saxlayır.
  // Uğurlu giriş bu sayğacı sıfırlamır — 15 dəq pəncərədə 10 cəhddən çoxu bloklanır.
  try {
  const accountLimit = await reserveLoginAttempt('customer', accountKey);
  if (!accountLimit.allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Bu hesab üçün çox sayda cəhd. 15 dəqiqə sonra yenidən cəhd edin.',
      accountLimit.retryAfterSec
    );
    return NextResponse.json(body, { status, headers });
  }

    const { db } = await import('@/lib/db');
    const { users } = await import('@/lib/db/schema');
    const { eq } = await import('drizzle-orm');

    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
        passwordHash: users.passwordHash,
        role: users.role,
        isActive: users.isActive,
        isBlocked: users.isBlocked,
        avatarUrl: users.avatarUrl,
        loyaltyPoints: users.loyaltyPoints,
        totalOrders: users.totalOrders,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.email, accountKey))
      .limit(1);

    const invalidHash = '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewFkWFfKqjBmr.f';
    const hash = user?.passwordHash ?? invalidHash;
    const valid = await bcrypt.compare(password, hash);

    if (!user?.passwordHash || !valid || !user.isActive || user.isBlocked || !['CUSTOMER', 'COURIER'].includes(user.role)) {
      if (user && (!user.isActive || user.isBlocked)) {
        logger.warn('Blocked/inactive account login attempt', { userId: user.id, ip });
      }
      return NextResponse.json({ error: 'Email və ya şifrə yanlışdır' }, { status: 401 });
    }

    // lastLoginAt güncellemesi (başarısız olsa bile login başarılı)
    try {
      await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    } catch (updateError) {
      logger.warn('Failed to update lastLoginAt', { userId: user.id, error: updateError });
    }

    logger.info('User logged in (customer)', {
      userId: user.id,
      ip,
      userAgent: req.headers.get('user-agent') ?? 'unknown',
      timestamp: new Date().toISOString(),
    });

    const customerRole = user.role === 'COURIER' ? 'COURIER' : 'CUSTOMER';
    const name = `${user.firstName} ${user.lastName}`.trim();

    const token = await signCustomerToken({
      sub: user.id,
      email: user.email,
      name,
      role: customerRole,
      tokenVersion: user.tokenVersion,
    });

    const response = NextResponse.json({
      success: true,
      user: customerSession({ ...user, role: customerRole }),
    });

    response.headers.set('Cache-Control', 'private, no-store');
    response.cookies.set(COOKIE_CUSTOMER, token, customerCookieOptions);
    return response;
  } catch (err) {
    logger.error('[customer/login] error:', { error: err });
    return NextResponse.json({ error: 'Server xətası baş verdi' }, { status: 500 });
  }
}