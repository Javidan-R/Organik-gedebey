import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users, notifications, auditLogs } from '@/lib/db/schema';
import { invalidateUserCache, type SessionUser } from '@/lib/auth';
import { ForbiddenError, canAssignRole, canManageUser } from '@/lib/auth/rbac';
import { userRecord } from '@/lib/db/user-record';

export { ForbiddenError };

/** Actor hədəf istifadəçini ümumiyyətlə idarə edə bilərmi?
    OWNER (SUPERADMIN) toxunulmaz; manecment səviyyəsindən aşağı aktorlar
    heç kimi idarə edə bilməz. */
export function assertCanManageUser(actorRole: string, targetRole: string): void {
  if (!canManageUser(actorRole, targetRole)) {
    throw new ForbiddenError('Bu istifadəçini dəyişməyə icazəniz yoxdur');
  }
}

/** Actor-un `newRole`-u təyin etməyə hüququ varmı?
    OWNER transferi (SUPERADMIN) heç vaxt mümkün deyil. */
export function assertRoleAssignable(actorRole: string, newRole: string): void {
  if (!canAssignRole(actorRole, newRole)) {
    throw new ForbiddenError('Bu rolu təyin etməyə icazəniz yoxdur');
  }
}

export type ChangeRoleInput = {
  actor: SessionUser;
  targetId: string;
  newRole: string;
  reason: string;
  ipAddress?: string;
  userAgent?: string;
};

/** Rol dəyişikliyi — tək mənbə (single source of truth).
    Ardıcıllıq: hüquq yoxlamaları → optimistik update (role guard)
    → audit (USER_ROLE_CHANGE) → sessiya invalidate → bildiriş.
    Qaytarır: yenilənmiş user record. */
export async function changeUserRole(input: ChangeRoleInput) {
  const { actor, targetId, newRole, reason } = input;
  await assertManagedPermission(actor.role, 'users:manage');
  await assertManagedPermission(actor.role, 'users:assign-role');

  if (!reason || reason.trim().length < 3) {
    throw new ForbiddenError('Rol dəyişikliyi üçün səbəb göstərilməlidir');
  }

  const target = await db.query.users.findFirst({ where: eq(users.id, targetId) });
  if (!target) {
    const err = new Error('İstifadəçi tapılmadı') as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  // Öz rolunu dəyişmək qadağandır (yalnız başqa user-lər)
  if (targetId === actor.id) {
    throw new ForbiddenError('Öz rolunuzu dəyişə bilməzsiniz');
  }
  assertCanManageUser(actor.role, target.role);
  assertRoleAssignable(actor.role, newRole);

  const updated = await db.transaction(async tx => {
  const [updated] = await tx
    .update(users)
    .set({
      role: newRole as typeof users.$inferInsert.role,
      // Sessiyanı dərhal etibarsız edir — köhnə permission-larla davam edə bilməz
      tokenVersion: sql`${users.tokenVersion} + 1`,
      updatedAt: new Date(),
    })
    .where(and(eq(users.id, targetId), eq(users.role, target.role))) // optimistic concurrency
    .returning();

  if (!updated) {
    const err = new Error('Hesab dəyişdirilib. Səhifəni yeniləyin.') as Error & { status?: number };
    err.status = 409;
    throw err;
  }

  await tx.insert(notifications).values({
    userId: actor.id,
    type: 'SYSTEM',
    title: 'Rol dəyişdirildi',
    message: `${updated.firstName} ${updated.lastName} (${updated.email}) — ${target.role} → ${newRole}`,
    channel: 'APP',
  });

  await tx.insert(auditLogs).values({
    userId: actor.id,
    userEmail: actor.email,
    userRole: actor.role,
    action: 'USER_ROLE_CHANGE',
    resource: 'USER',
    resourceId: targetId,
    details: {
      fromRole: target.role,
      toRole: newRole,
      reason: reason.trim(),
      targetUser: `${updated.firstName} ${updated.lastName} (${updated.email})`,
    },
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    success: true,
  });

    return updated;
  });
  invalidateUserCache(targetId);
  return userRecord(updated);
}

/** Yeni istifadəçi yaratma ön yoxlamaları — route-lar üçün paylaşılan.
    users:manage icazəsi route-da requirePermission ilə yoxlanılır;
    burada rol təyin etmə hüququ və email unikal olma yoxlanılır. */
export async function assertCreateAllowed(actorRole: string, newRole: string, email: string) {
  assertRoleAssignable(actorRole, newRole);
  const existing = await db.query.users.findFirst({
    where: eq(users.email, email.toLowerCase()),
    columns: { id: true },
  });
  if (existing) {
    const err = new Error('Bu email ilə istifadəçi artıq mövcuddur') as Error & { status?: number };
    err.status = 409;
    throw err;
  }
}
