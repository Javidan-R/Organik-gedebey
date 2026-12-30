import { z } from 'zod';
import { ROLE_PERMISSIONS, profileForRole, hasPermission, type Permission } from './permissions';

export const MANAGED_PERMISSIONS = ['users:manage', 'users:assign-role', 'inventory:read', 'inventory:intake', 'inventory:spoilage', 'inventory:write', 'reports:export', 'products:write', 'products:archive', 'categories:write', 'baskets:write', 'delivery:read', 'delivery:update-status', 'delivery:note', 'orders:read:assigned', 'orders:read', 'orders:update-status', 'orders:cancel', 'orders:create'] as const satisfies readonly Permission[];
export const managedRoles = ['MANAGER', 'CASHIER', 'DELIVERY'] as const;
export const rolePolicySchema = z.object({
  MANAGER: z.array(z.enum(MANAGED_PERMISSIONS)),
  CASHIER: z.array(z.enum(MANAGED_PERMISSIONS)),
  DELIVERY: z.array(z.enum(MANAGED_PERMISSIONS)),
}).strict().superRefine((value, ctx) => {
  for (const role of managedRoles) {
    const allowed = ROLE_PERMISSIONS[role];
    if (allowed !== '*' && value[role].some(permission => !allowed.includes(permission))) ctx.addIssue({ code: 'custom', path: [role], message: 'Rolun əsas səlahiyyət həddi aşılıb' });
  }
});
export type RolePolicy = z.infer<typeof rolePolicySchema>;
export type ManagedPermission = typeof MANAGED_PERMISSIONS[number];
export const LEGACY_ROLE_POLICY_KEY = 'internal:role-policy:v1';
export const PREVIOUS_ROLE_POLICY_KEY = 'internal:role-policy:v2';
export const ROLE_POLICY_KEY = 'internal:role-policy:v3';
export function defaultRolePolicy(): RolePolicy {
  return Object.fromEntries(managedRoles.map(role => [role, MANAGED_PERMISSIONS.filter(permission => { const allowed = ROLE_PERMISSIONS[role]; return allowed === '*' || allowed.includes(permission); })])) as RolePolicy;
}
export function policyAllows(role: string, permission: ManagedPermission, policy: RolePolicy): boolean {
  const profile = profileForRole(role);
  return profile === 'OWNER' || Boolean(profile && hasPermission(role, permission) && policy[profile].includes(permission));
}

export function isManagedPermission(permission: Permission | '*'): permission is ManagedPermission {
  return MANAGED_PERMISSIONS.some(value => value === permission);
}
export function upgradeRolePolicy(legacy: unknown, previousCount = 7): RolePolicy {
  const parsed = rolePolicySchema.parse(legacy);
  const defaults = defaultRolePolicy();
  const original = MANAGED_PERMISSIONS.slice(0, previousCount);
  for (const role of managedRoles) parsed[role] = [...new Set([...parsed[role], ...defaults[role].filter(permission => !original.includes(permission))])];
  return parsed;
}

export function policyRevision(policy: RolePolicy): string {
  return JSON.stringify(managedRoles.map(role => [...new Set(policy[role])].sort()));
}
export function policyChanges(before: RolePolicy, after: RolePolicy) {
  return managedRoles.flatMap(role => MANAGED_PERMISSIONS.flatMap(permission => {
    const previous = before[role].includes(permission);
    const next = after[role].includes(permission);
    return previous === next ? [] : [{ role, permission, enabled: next }];
  }));
}
