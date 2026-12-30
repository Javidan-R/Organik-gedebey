import { reserveLoginAttempt } from '@/lib/auth/login-protection';
import { STAFF_LOGIN_ROLES } from '@/lib/auth/staff-roles';
// src/app/api/admin/login/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcryptjs';
import { loginSchema, validationFields } from '@/lib/auth/schemas';
import { signAdminToken, COOKIE_ADMIN, type AdminRole } from '@/lib/auth/jwt';
import { adminCookieOptions } from '@/lib/auth/server';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';
import { logAudit } from '@/lib/audit';
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';

const ADMIN_ROLES: AdminRole[] = [...STAFF_LOGIN_ROLES];
const isProd = process.env.NODE_ENV === 'production';

// Cookie sazlamaları — Redirect zamanı itməməsi üçün 'lax' zəruridir
const cookieOptions = {
  ...adminCookieOptions,
  secure: isProd,
  sameSite: 'lax' as const,
  path: '/',
  httpOnly: true,
  maxAge: 8 * 60 * 60, // Match the JWT expiration
};

export async function POST(req: NextRequest) {
  if (!isTrustedMutationOrigin(req)) return NextResponse.json({ error: 'Sorğunun mənbəyi etibarsızdır' }, { status: 403 });
  const ip = getClientIp(req);
  const { allowed, remaining, retryAfterSec } = checkRateLimit('auth:admin-login', ip, 10, 15 * 60 * 1000);

  if (!allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Çox sayda uğursuz cəhd edildi. 15 dəqiqə sonra yenidən cəhd edin.',
      retryAfterSec
    );
    return NextResponse.json(body, { status, headers });
  }

  const ct = req.headers.get('content-type') ?? '';
  if (!ct.includes('application/json')) {
    return NextResponse.json({ error: 'Yanlış Content-Type' }, { status: 415 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Yanlış JSON formatı' }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Validasiya xətası', fields: validationFields(parsed.error.issues) },
      { status: 400 }
    );
  }

  const { email, password } = parsed.data;
  const normalizedEmail = email.toLowerCase().trim();

  // Hesab-əsaslı limit: IP-ni dəyişən brute-force cəhdlərini saxlayır.
  try {
  const accountLimit = await reserveLoginAttempt('admin', normalizedEmail);
  if (!accountLimit.allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Bu hesab üçün çox sayda cəhd edildi. 15 dəqiqə sonra yenidən cəhd edin.',
      accountLimit.retryAfterSec
    );
    return NextResponse.json(body, { status, headers });
  }

  // ── 2. Real Verilənlər Bazasından Giriş ──────────────────────────────
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        passwordHash: users.passwordHash,
        tokenVersion: users.tokenVersion,
        role: users.role,
        isActive: users.isActive,
        isBlocked: users.isBlocked,
      })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    async function failed(reason: string) {
      await logAudit({ user: { id: user?.id ?? null, email: normalizedEmail, role: user?.role ?? 'UNKNOWN' }, action: 'LOGIN_FAILURE', resource: 'AUTH', resourceId: user?.id, details: { reason, method: 'email_password' }, ipAddress: ip, userAgent: req.headers.get('user-agent') ?? undefined, success: false });
    }
    const FAKE_HASH = '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewFkWFfKqjBmr.f';

    // Mövcud olmayan hesab və şifrəsiz hesab — eyni cavab (istifadəçi enumeration qarşısı)
    if (!user || !user.passwordHash) {
      await bcrypt.compare(password, FAKE_HASH);
      await failed('invalid_credentials');
      return NextResponse.json(
        { error: 'Email və ya şifrə yanlışdır' },
        { status: 401, headers: { 'X-RateLimit-Remaining': String(remaining) } }
      );
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      await failed('invalid_credentials');
      return NextResponse.json(
        { error: 'Email və ya şifrə yanlışdır' },
        { status: 401, headers: { 'X-RateLimit-Remaining': String(remaining) } }
      );
    }

    // Şifrə doğrudur, amma hesabın admin səlahiyyəti yoxdur —
    // parol sübut olunduğu üçün açıq mesaj təhlükəsizlik riski yaratmır,
    // əks halda istifadəçi "niyə girə bilmirəm" vəziyyətində ilişib qalır.
    if (!ADMIN_ROLES.includes(user.role as AdminRole)) {
      await failed('role_denied');
      return NextResponse.json(
        { error: 'Bu hesabın idarəetmə giriş icazəsi yoxdur. Müştəri girişi üçün adi "Giriş" səhifəsini istifadə edin.' },
        { status: 403, headers: { 'X-RateLimit-Remaining': String(remaining) } }
      );
    }

    if (user.isBlocked) {
      await failed('blocked');
      return NextResponse.json(
        { error: 'Hesabınız bloklanmışdır. Sistem administratoru ilə əlaqə saxlayın.' },
        { status: 403 }
      );
    }

    if (!user.isActive) {
      await failed('inactive');
      return NextResponse.json({ error: 'Hesabınız aktiv deyil.' }, { status: 403 });
    }

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

    const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;
    const role = user.role as AdminRole;

    const token = await signAdminToken({
      sub: user.id,
      email: user.email,
      name: fullName,
      role,
      tokenVersion: user.tokenVersion,
    });

    const response = NextResponse.json({
      success: true,
      user: { id: user.id, email: user.email, name: fullName, role, type: 'admin' as const },
    });

    response.headers.set('Cache-Control', 'private, no-store');
    response.cookies.set(COOKIE_ADMIN, token, cookieOptions);
    response.cookies.delete('og_admin');
    response.cookies.delete('og_auth');

    await logAudit({
      user: { id: user.id, email: user.email, name: fullName, role: user.role, type: 'admin' },
      action: 'USER_LOGIN',
      resource: 'AUTH',
      resourceId: user.id,
      details: { method: 'email_password' },
      ipAddress: ip,
      userAgent: req.headers.get('user-agent') || undefined,
      success: true,
    }).catch(() => {});

    return response;
  } catch (err) {
    logger.error('[admin/login] error:', { error: err });
    return NextResponse.json({ error: 'Server daxili xətası baş verdi.' }, { status: 500 });
  }
}

export function GET() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
}