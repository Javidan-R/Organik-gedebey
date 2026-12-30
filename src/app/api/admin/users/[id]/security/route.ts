import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { users, auditLogs } from '@/lib/db/schema';
import { requireAuth, AuthError, invalidateUserCache } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { canManageAccount } from '@/lib/auth/staff-roles';
import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { logger } from '@/lib/logger';

const noCache = { 'Cache-Control': 'private, no-store' };
type Context = { params: Promise<{ id: string }> };
async function authorize(request: NextRequest, context: Context) {
  const { user } = await requireAuth(request, ['SUPERADMIN', 'ADMIN', 'MANAGER', 'SELLER', 'COURIER', 'WAREHOUSE_STAFF']);
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) throw new AuthError('Hesab ID düzgün deyil', 400);
  const [target] = await db.select({ id: users.id, email: users.email, role: users.role, lastLoginAt: users.lastLoginAt }).from(users).where(eq(users.id, id)).limit(1);
  if (!target) throw new AuthError('Hesab tapılmadı', 404);
  if (user.id !== id) {
    await assertManagedPermission(user.role, 'users:manage');
    if (!canManageAccount(user.role, target.role)) throw new AuthError('Bu hesaba giriş icazəniz yoxdur', 403);
  }
  return { user, target };
}
export async function GET(request: NextRequest, context: Context) {
  try {
    const { target } = await authorize(request, context);
    const history = await db.select({ id: auditLogs.id, action: auditLogs.action, ip: auditLogs.ipAddress, userAgent: auditLogs.userAgent, success: auditLogs.success, details: auditLogs.details, createdAt: auditLogs.createdAt }).from(auditLogs).where(and(eq(auditLogs.resourceId, target.id), inArray(auditLogs.action, ['USER_LOGIN', 'LOGIN_FAILURE', 'USER_LOGOUT', 'SESSION_INVALIDATED', 'PASSWORD_CHANGE']))).orderBy(desc(auditLogs.createdAt)).limit(50);
    return NextResponse.json({ lastLoginAt: target.lastLoginAt, history }, { headers: noCache });
  } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest, context: Context) {
  try {
    await requireCsrf(request);
    const { user, target } = await authorize(request, context);
    const parsed = z.object({ reason: z.string().trim().min(3).max(500) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Səbəb yazılmalıdır' }, { status: 400 });
    const updated = await db.transaction(async tx => {
      const [row] = await tx.update(users).set({ tokenVersion: sql`${users.tokenVersion} + 1`, updatedAt: new Date() }).where(and(eq(users.id, target.id), eq(users.role, target.role))).returning({ id: users.id });
      if (!row) return false;
      await tx.insert(auditLogs).values({ userId: user.id, userEmail: user.email, userRole: user.role, action: 'SESSION_INVALIDATED', resource: 'AUTH', resourceId: target.id, details: { reason: parsed.data.reason }, success: true });
      return true;
    });
    if (!updated) return NextResponse.json({ error: 'Hesab dəyişdirilib. Yeniləyin.' }, { status: 409 });
    invalidateUserCache(target.id);
    return NextResponse.json({ success: true }, { headers: noCache });
  } catch (error) { return failure(error); }
}
function failure(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers: noCache });
  logger.error('Account security management failed', { error });
  return NextResponse.json({ error: 'Təhlükəsizlik əməliyyatı alınmadı' }, { status: 500, headers: noCache });
}
