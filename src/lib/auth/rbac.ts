import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError, type SessionUser } from '@/lib/auth';
import { hasPermission, profileForRole, type Permission, type RbacRole } from '@/lib/auth/permissions';
import { canAssignStaffRole, canManageAccount } from './staff-roles';
import { isManagedPermission } from './role-policy';
import { assertManagedPermission } from './role-policy-server';
import { logAudit } from '@/lib/audit';

export class ForbiddenError extends Error {
  status = 403;
  constructor(message = 'Bu əməliyyata icazəniz yoxdur') { super(message); }
}

/** Rol → icazə yoxlaması (server-side, DB rolundan profilə map). */
export function can(dbRole: string | null | undefined, permission: Permission): boolean {
  return hasPermission(dbRole, permission);
}

export function profileOf(user: Pick<SessionUser, 'role'> | { role: string } | null | undefined): RbacRole | null {
  return profileForRole(user?.role);
}

/** API route-ları üçün: sessiya + permission tələb edir.
    Handler-a { user } ötürülür; icazə yoxdursa 403 JSON qaytarır. */
export async function requirePermission(
  request: NextRequest,
  permission: Permission,
  roles?: string[],
): Promise<{ user: SessionUser } | NextResponse> {
  try {
    const { user } = await requireAuth(request, roles);
    if (!can(user.role, permission)) {
      return NextResponse.json({ error: 'Bu əməliyyata icazəniz yoxdur' }, { status: 403 });
    }
    if (isManagedPermission(permission)) await assertManagedPermission(user.role, permission);
    return { user };
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

/** requireRole — yalnız rol əsaslı qoruma (permission yoxlaması olmadan).
    ADMIN/SUPERADMIN kimi rollar üçün: requireRole(request, ['ADMIN','SUPERADMIN']). */
export async function requireRole(
  request: NextRequest,
  roles: string[],
): Promise<{ user: SessionUser } | NextResponse> {
  try {
    const { user } = await requireAuth(request, roles);
    return { user };
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}

/** withPermission — route handler wrapper:
    export const GET = withPermission('orders:read', async (req, { user }) => {...}) */
export function withPermission<P extends unknown[]>(
  permission: Permission,
  handler: (request: NextRequest, ctx: { user: SessionUser }, ...args: P) => Promise<NextResponse> | NextResponse,
) {
  return async (request: NextRequest, ...args: P): Promise<NextResponse> => {
    const auth = await requirePermission(request, permission);
    if (auth instanceof NextResponse) return auth;
    return handler(request, auth, ...args);
  };
}

/* ─── İstifadəçi idarəetməsi qaydaları ─────────────────────────── */

export const canAssignRole = canAssignStaffRole;
export const canManageUser = canManageAccount;

/** Rol dəyişikliyini audit-ə yazır — səbəb məcburidir. */
export async function logRoleChange(params: {
  actor: SessionUser; targetId: string; fromRole: string; toRole: string; reason: string;
}) {
  await logAudit({
    user: params.actor,
    action: 'USER_ROLE_CHANGE',
    resource: 'USER',
    resourceId: params.targetId,
    details: { fromRole: params.fromRole, toRole: params.toRole, reason: params.reason },
  });
}
