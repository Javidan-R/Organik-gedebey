import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { canAssignStaffRole } from '@/lib/auth/staff-roles';
import { ACCOUNT_ROLES } from '@/lib/auth/staff-roles';
import { introductoryOffer } from '@/lib/commerce/delivery';
import { orderOverviewColumns } from '@/lib/db/order-overview';
import { userRecord } from '@/lib/db/user-record';
// src/app/api/admin/users/[id]/route.ts
// Individual user management API - GET, PUT, DELETE

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError, canActOnRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { users, addresses, notifications, orders } from '@/lib/db/schema'
import { eq, and, desc, sql } from 'drizzle-orm'
import { z } from 'zod'
import { requireCsrf } from '@/lib/csrf'
import { checkRateLimitByTier, getRateLimitTier, getClientIp, rateLimitResponse } from '@/lib/rate-limit'
import { logAudit } from '@/lib/audit'
import { sanitizeString, sanitizeEmail } from '@/lib/validation/inputSanitizer'
import { invalidateUserCache } from '@/lib/auth'
import { changeUserRole, ForbiddenError } from '@/lib/services/userService'
import { logger } from '@/lib/logger';
import { isValidUUID } from '@/lib/validation';

const updateUserSchema = z.object({
  email: z.string().email('Düzgün email formatı daxil edin').optional(),
  phone: z.string().optional(),
  firstName: z.string().min(1, 'Ad mütləqdir').optional(),
  lastName: z.string().min(1, 'Soyad mütləqdir').optional(),
  role: z.enum(ACCOUNT_ROLES).optional(),
  isActive: z.boolean().optional(),
  avatarUrl: z.string().url().optional(),
  reason: z.string().trim().min(3, 'Səbəb ən azı 3 simvol olmalıdır').max(500).optional(),
})

// GET - Fetch single user with details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    const { id } = await params
    if (!isValidUUID(id)) return NextResponse.json({ error: 'İstifadəçi ID düzgün deyil' }, { status: 400 })

    const user = await db.query.users.findFirst({
      columns: { passwordHash: false, tokenVersion: false },
      extras: {
        orderCount: sql<number>`(select count(*)::int from orders o where o.user_id = "users"."id")`.as('order_count'),
        deliveredOrderCount: sql<number>`(select count(*)::int from orders o where o.user_id = "users"."id" and o.status = 'DELIVERED')`.as('delivered_order_count'),
        notificationCount: sql<number>`(select count(*)::int from notifications n where n.user_id = "users"."id")`.as('notification_count'),
      },

      where: eq(users.id, id),
      with: {
        addresses: {
          orderBy: [desc(addresses.isDefault)],
        },
      },
    })

    if (!user) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    const recentOrders = await db.select(orderOverviewColumns).from(orders).where(eq(orders.userId, user.id))
      .orderBy(desc(orders.createdAt), desc(orders.id)).limit(5);
    return NextResponse.json({
      user: {
        ...user,
        _count: { orders: user.orderCount, notifications: user.notificationCount },
        introductoryOffer: introductoryOffer(user.deliveredOrderCount ?? 0),
        recentOrders,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('User GET error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

// PUT - Update user
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireCsrf(request)

    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    await assertManagedPermission(session.user.role, 'users:manage');
    const adminId = session.user.id
    const adminRole = session.user.role
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:user:update', `${adminId}:${ipAddress}`, tier)

    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }

    const { id } = await params
    if (!isValidUUID(id)) return NextResponse.json({ error: 'İstifadəçi ID düzgün deyil' }, { status: 400 })
    const body = await request.json()
    const validatedData = updateUserSchema.parse(body)

    // Get target user for validation
    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, id),
    })

    if (!targetUser) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    if (!canActOnRole(adminRole, targetUser.role)) {
      return NextResponse.json({ error: 'Bu istifadəçini dəyişməyə icazəniz yoxdur' }, { status: 403 });
    }
    const roleChange = validatedData.role && validatedData.role !== targetUser.role;
    if (roleChange && (id === adminId || !canAssignStaffRole(adminRole, validatedData.role!))) {
      return NextResponse.json({ error: 'Bu rolu təyin etməyə icazəniz yoxdur' }, { status: 403 });
    }
    // Səbəb profile-update-dən ƏVVƏL yoxlanılır — rol dəyişməsə də profil
    // yazılmasın deyə (atomiklik hissi).
    if (roleChange && (!validatedData.reason || validatedData.reason.trim().length < 3)) {
      return NextResponse.json({ error: 'Rol dəyişikliyi üçün səbəb göstərilməlidir' }, { status: 400 })
    }

    if (roleChange) await assertManagedPermission(session.user.role, 'users:assign-role');

    // Sanitize inputs — `role`/`reason` ayrıca `changeUserRole` service-ində
    // 처리 olunur (bir mənbə: qaydalar + audit + session invalidate).
    const { reason: _reason, role: _role, ...persistable } = validatedData;
    const sanitizedUpdateData = {
      ...persistable,
      email: validatedData.email ? sanitizeEmail(validatedData.email) : undefined,
      firstName: validatedData.firstName ? sanitizeString(validatedData.firstName) : undefined,
      lastName: validatedData.lastName ? sanitizeString(validatedData.lastName) : undefined,
      phone: validatedData.phone ? sanitizeString(validatedData.phone) : undefined,
    }

    const [updatedUser] = await db
      .update(users)
      .set({
        ...sanitizedUpdateData,
        tokenVersion: sql`${users.tokenVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, id), eq(users.role, targetUser.role)))
      .returning()

    if (!updatedUser) {
      return NextResponse.json({ error: 'Hesab dəyişdirilib. Səhifəni yeniləyin.' }, { status: 409 })
    }

    // Invalidate cache for this user
    invalidateUserCache(id)

    // Create notification for admin
    await db.insert(notifications).values({
      userId: adminId,
      type: 'SYSTEM',
      title: 'İstifadəçi yeniləndi',
      message: `${updatedUser.firstName} ${updatedUser.lastName} (${updatedUser.email}) məlumatları yeniləndi.`,
      channel: 'APP',
    })

    // Log audit event
    await logAudit({
      user: session.user,
      action: 'USER_UPDATE',
      resource: 'USER',
      resourceId: id,
      details: {
        changes: validatedData,
        targetUser: `${updatedUser.firstName} ${updatedUser.lastName} (${updatedUser.email})`
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    })

    // Rol dəyişikliyi — tək mənbə: userService.changeUserRole
    // (qayda yoxlamaları + audit + session invalidate + bildiriş)
    if (roleChange) {
      await changeUserRole({
        actor: session.user,
        targetId: id,
        newRole: validatedData.role!,
        reason: validatedData.reason ?? '',
        ipAddress,
        userAgent: request.headers.get('user-agent') ?? undefined,
      })
      // Service yenilənmiş user-i qaytarır — cavabı onunla birleşdir
      const refreshed = await db.query.users.findFirst({ where: eq(users.id, id) });
      if (refreshed) Object.assign(updatedUser, refreshed);
    }

    return NextResponse.json({
      user: userRecord(updatedUser),
      message: 'İstifadəçi uğurla yeniləndi',
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: error.message }, { status: 403 })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 })
    }
    const errStatus = (error as { status?: number }).status;
    if (errStatus === 404 || errStatus === 409) {
      return NextResponse.json({ error: error instanceof Error ? error.message : 'Xəta' }, { status: errStatus })
    }
    logger.error('User PUT error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}

// DELETE - Delete user (soft delete)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireCsrf(request)

    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    await assertManagedPermission(session.user.role, 'users:manage');
    const adminId = session.user.id
    const adminRole = session.user.role
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:user:delete', `${adminId}:${ipAddress}`, tier)

    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }

    const { id } = await params
    if (!isValidUUID(id)) return NextResponse.json({ error: 'İstifadəçi ID düzgün deyil' }, { status: 400 })

    // Get target user for validation
    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, id),
    })

    if (!targetUser) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    // Prevent self-deletion
    if (id === adminId) {
      return NextResponse.json({ error: 'Özünüzü silə bilməzsiniz' }, { status: 400 })
    }

    // Check role hierarchy
    if (!canActOnRole(adminRole, targetUser.role)) {
      return NextResponse.json({ error: 'Siz bu istifadəçini silə bilməzsiniz' }, { status: 403 })
    }

    const [deletedUser] = await db
      .update(users)
      .set({
        isActive: false,
        isBlocked: true,
        blockedReason: 'Silindi',
        tokenVersion: sql`${users.tokenVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, id), eq(users.role, targetUser.role)))
      .returning()

    if (!deletedUser) {
      return NextResponse.json({ error: 'Hesab dəyişdirilib. Səhifəni yeniləyin.' }, { status: 409 })
    }

    // Invalidate cache for this user
    invalidateUserCache(id)

    // Create notification for admin
    await db.insert(notifications).values({
      userId: adminId,
      type: 'SYSTEM',
      title: 'İstifadəçi silindi',
      message: `${deletedUser.firstName} ${deletedUser.lastName} (${deletedUser.email}) silindi.`,
      channel: 'APP',
    })

    // Log audit event
    await logAudit({
      user: session.user,
      action: 'USER_DELETE',
      resource: 'USER',
      resourceId: id,
      details: {
        targetUser: `${deletedUser.firstName} ${deletedUser.lastName} (${deletedUser.email})`
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    })

    return NextResponse.json({
      user: userRecord(deletedUser),
      message: 'İstifadəçi uğurla silindi',
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error('User DELETE error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
