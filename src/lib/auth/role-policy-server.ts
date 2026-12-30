import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { AuthError } from '@/lib/auth';
import { defaultRolePolicy, ROLE_POLICY_KEY, LEGACY_ROLE_POLICY_KEY, PREVIOUS_ROLE_POLICY_KEY, upgradeRolePolicy, rolePolicySchema, policyAllows, type ManagedPermission } from './role-policy';

export async function loadRolePolicy() {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, ROLE_POLICY_KEY)).limit(1);
  if (!row) {
    const [previous] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, PREVIOUS_ROLE_POLICY_KEY)).limit(1);
    if (previous) return upgradeRolePolicy(previous.value, 11);
    const [legacy] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, LEGACY_ROLE_POLICY_KEY)).limit(1);
    return legacy ? upgradeRolePolicy(legacy.value) : defaultRolePolicy();
  }
  return rolePolicySchema.parse(row.value);
}
export async function assertManagedPermission(role: string, permission: ManagedPermission) {
  if (role === 'SUPERADMIN') return;
  if (!policyAllows(role, permission, await loadRolePolicy())) throw new AuthError('Sahib bu əməliyyata icazə verməyib', 403);
}
