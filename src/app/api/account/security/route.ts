import { NextRequest, NextResponse } from 'next/server';
import { AuthError, requireCustomerAuth, invalidateUserCache } from '@/lib/auth';
import { COOKIE_CUSTOMER } from '@/lib/auth/jwt';
import { passwordSchema, validationFields } from '@/lib/auth/schemas';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';
const schema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }).strict();
function failure(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  logger.error('Account security failed', { error });
  return NextResponse.json({ error: 'Təhlükəsizlik məlumatları yenilənmədi' }, { status: 500 });
}
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const [security] = await db.select({ email: users.email, phone: users.phone, lastLoginAt: users.lastLoginAt }).from(users).where(eq(users.id, user.id)).limit(1);
    return NextResponse.json({ security }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const limit = checkRateLimit('account:security', getClientIp(request), 5, 3_600_000);
    if (!limit.allowed) { const response = rateLimitResponse('Bir az sonra yenidən cəhd edin', limit.retryAfterSec); return NextResponse.json(response.body, { status: response.status, headers: response.headers }); }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Şifrə tələblərini yoxlayın', fields: validationFields(parsed.error.issues) }, { status: 400 });
    const { currentPassword, newPassword } = parsed.data;
    if (currentPassword === newPassword) return NextResponse.json({ error: 'Yeni şifrə cari şifrədən fərqli olmalıdır' }, { status: 400 });
    const [account] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
    if (!account || !await bcrypt.compare(currentPassword, account.passwordHash)) return NextResponse.json({ error: 'Cari şifrə yanlışdır', fields: { currentPassword: 'Cari şifrə yanlışdır' } }, { status: 400 });
    const hash = await bcrypt.hash(newPassword, 12);
    const changed = await db.update(users).set({ passwordHash: hash, tokenVersion: sql`${users.tokenVersion} + 1`, updatedAt: new Date() }).where(and(eq(users.id, user.id), eq(users.passwordHash, account.passwordHash))).returning({ id: users.id });
    if (!changed.length) return NextResponse.json({ error: 'Hesab dəyişib. Yenidən giriş edin.' }, { status: 409 });
    invalidateUserCache(user.id);
    const response = NextResponse.json({ success: true, requiresLogin: true });
    response.cookies.delete(COOKIE_CUSTOMER);
    return response;
  } catch (error) { return failure(error); }
}

/** Revoke every issued customer session after checking the current password. */
export async function DELETE(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const limit = checkRateLimit('account:revoke-sessions', getClientIp(request), 5, 3_600_000);
    if (!limit.allowed) { const response = rateLimitResponse('Bir az sonra yenidən cəhd edin', limit.retryAfterSec); return NextResponse.json(response.body, { status: response.status, headers: response.headers }); }
    const parsed = z.object({ currentPassword: z.string().min(1).max(128) }).strict().safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Cari şifrəni daxil edin', fields: { currentPassword: 'Cari şifrə tələb olunur' } }, { status: 400 });
    const [account] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
    if (!account || !await bcrypt.compare(parsed.data.currentPassword, account.passwordHash)) return NextResponse.json({ error: 'Cari şifrə yanlışdır', fields: { currentPassword: 'Cari şifrə yanlışdır' } }, { status: 400 });
    const changed = await db.update(users).set({ tokenVersion: sql`${users.tokenVersion} + 1`, updatedAt: new Date() }).where(and(eq(users.id, user.id), eq(users.passwordHash, account.passwordHash))).returning({ id: users.id });
    if (!changed.length) return NextResponse.json({ error: 'Hesab dəyişib. Yenidən giriş edin.' }, { status: 409 });
    invalidateUserCache(user.id);
    const response = NextResponse.json({ success: true, requiresLogin: true }, { headers: { 'Cache-Control': 'private, no-store' } });
    response.cookies.delete(COOKIE_CUSTOMER);
    return response;
  } catch (error) { return failure(error); }
}
