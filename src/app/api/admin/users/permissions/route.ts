import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { auditLogs, settings } from '@/lib/db/schema';
import { rolePolicySchema, ROLE_POLICY_KEY, LEGACY_ROLE_POLICY_KEY, PREVIOUS_ROLE_POLICY_KEY, defaultRolePolicy, upgradeRolePolicy, policyRevision, policyChanges } from '@/lib/auth/role-policy';
import { loadRolePolicy } from '@/lib/auth/role-policy-server';
import { eq, desc, sql } from 'drizzle-orm';
import { z } from 'zod';
import { logger } from '@/lib/logger';

const bodySchema = z.object({ policy: rolePolicySchema, reason: z.string().trim().min(3).max(500), revision: z.string().max(8192) });
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['SUPERADMIN', 'ADMIN', 'MANAGER', 'SELLER', 'COURIER', 'WAREHOUSE_STAFF']);
    const policy = await loadRolePolicy();
    const history = user.role === 'SUPERADMIN' ? await db.select({ id: auditLogs.id, createdAt: auditLogs.createdAt, details: auditLogs.details, userEmail: auditLogs.userEmail }).from(auditLogs).where(eq(auditLogs.action, 'ROLE_POLICY_UPDATE')).orderBy(desc(auditLogs.createdAt)).limit(20) : [];
    return NextResponse.json({ policy, revision: policyRevision(policy), history }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) { return failure(error); }
}
export async function PATCH(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['SUPERADMIN']);
    await requireCsrf(request);
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    const { policy, reason, revision } = parsed.data;
    const saved = await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(20261230, 71)`);
      const [current] = await tx.select({ value: settings.value }).from(settings).where(eq(settings.key, ROLE_POLICY_KEY)).limit(1);
      const [previous] = current ? [] : await tx.select({ value: settings.value }).from(settings).where(eq(settings.key, PREVIOUS_ROLE_POLICY_KEY)).limit(1);
      const [legacy] = current || previous ? [] : await tx.select({ value: settings.value }).from(settings).where(eq(settings.key, LEGACY_ROLE_POLICY_KEY)).limit(1);
      const before = current ? rolePolicySchema.parse(current.value) : previous ? upgradeRolePolicy(previous.value, 11) : legacy ? upgradeRolePolicy(legacy.value) : defaultRolePolicy();
      if (policyRevision(before) !== revision) return false;
      const changes = policyChanges(before, policy);
      if (!changes.length) return true;
      await tx.insert(settings).values({ key: ROLE_POLICY_KEY, value: policy }).onConflictDoUpdate({ target: settings.key, set: { value: policy, updatedAt: new Date() } });
      await tx.insert(auditLogs).values({ userId: user.id, userEmail: user.email, userRole: user.role, action: 'ROLE_POLICY_UPDATE', resource: 'SYSTEM', details: { before, policy, reason, changes }, success: true });
      return true;
    });
    if (!saved) return NextResponse.json({ error: 'İcazələr başqa sessiyada dəyişdirilib. Yeniləyin.' }, { status: 409 });
    return NextResponse.json({ policy, revision: policyRevision(policy) });
  } catch (error) { return failure(error); }
}
function failure(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  logger.error('Role policy request failed', { error });
  return NextResponse.json({ error: 'İcazə konfiqurasiyası saxlanmadı' }, { status: 500 });
}
