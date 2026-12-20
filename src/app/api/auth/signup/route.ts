import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';
// src/app/api/auth/signup/route.ts
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { signupSchema, validationFields } from '@/lib/auth/schemas';
import { customerSession } from '@/lib/auth/contracts';
import { getSecret, signCustomerToken, COOKIE_CUSTOMER } from '@/lib/auth/jwt';
import { customerCookieOptions } from '@/lib/auth/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';

export async function POST(req: NextRequest) {
  if (!isTrustedMutationOrigin(req)) return NextResponse.json({ error: 'Sorğunun mənbəyi etibarsızdır' }, { status: 403 });
  const ip = getClientIp(req);
  const limit = checkRateLimit('auth:customer-signup', ip, 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Çox sayda uğursuz cəhd. 15 dəqiqə sonra yenidən cəhd edin.',
      limit.retryAfterSec
    );
    return NextResponse.json(body, { status, headers });
  }

  const body = await req.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validasiya xətası', details: parsed.error.issues, fields: validationFields(parsed.error.issues) },
      { status: 400 }
    );
  }

  const { email, password, firstName, lastName, phone } = parsed.data;

  try {
    const { db } = await import('@/lib/db');
    const { users } = await import('@/lib/db/schema');
    const { eq } = await import('drizzle-orm');

    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingUser) {
      return NextResponse.json(
        { error: 'Bu email artıq qeydiyyatdan keçib' },
        { status: 409 }
      );
    }

    getSecret();
    const passwordHash = await bcrypt.hash(password, 12); // Consistent salt rounds
    const [newUser] = await db
      .insert(users)
      .values({
        email,
        firstName,
        lastName,
        phone: phone || null,
        passwordHash,
        role: 'CUSTOMER',
        isActive: true,
        isBlocked: false,
        loyaltyPoints: 0,
        totalOrders: 0,
      })
      .returning();

    if (!newUser) {
      return NextResponse.json(
        { error: 'İstifadəçi yaradıla bilmədi' },
        { status: 500 }
      );
    }

    const name = `${newUser.firstName} ${newUser.lastName}`.trim();
    const token = await signCustomerToken({
      sub: newUser.id,
      email: newUser.email,
      name,
      role: 'CUSTOMER',
      tokenVersion: newUser.tokenVersion,
    });

    const response = NextResponse.json({
      success: true,
      user: customerSession({ ...newUser, role: 'CUSTOMER' }),
    });

    response.headers.set('Cache-Control', 'private, no-store');
    response.cookies.set(COOKIE_CUSTOMER, token, customerCookieOptions);
    return response;
  } catch (err) {
    if (err && typeof err === 'object' && ('code' in err || 'cause' in err)) {
      const dbError = err as { code?: string; cause?: { code?: string } };
      if ((dbError.code || dbError.cause?.code) === '23505') {
        return NextResponse.json({ error: 'Email və ya telefon artıq istifadə olunur' }, { status: 409 });
      }
    }
    logger.error('[customer/signup] error:', { error: err });
    return NextResponse.json({ error: 'Server xətası baş verdi' }, { status: 500 });
  }
}