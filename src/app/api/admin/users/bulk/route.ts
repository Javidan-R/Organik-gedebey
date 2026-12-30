import { assertManagedPermission } from '@/lib/auth/role-policy-server';
// src/app/api/admin/users/bulk/route.ts
// Admin Bulk User Operations API

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError, canActOnRole, invalidateUserCache } from '@/lib/auth'
import { db } from '@/lib/db'
import { users, notifications } from '@/lib/db/schema'
import { inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { requireCsrf } from '@/lib/csrf'
import { logAudit } from '@/lib/audit'
import { checkRateLimitByTier, getRateLimitTier, getClientIp, rateLimitResponse } from '@/lib/rate-limit'
import { userRecord } from '@/lib/db/user-record'
import { logger } from '@/lib/logger';
 
const bulkActionSchema = z.object({
  action: z.enum(['block', 'unblock', 'delete', 'activate']),
  userIds: z.array(z.string().uuid()).min(1, 'Ən azı bir istifadəçi seçilməlidir').max(200),
  reason: z.string().max(300).optional(),
})
 
export async function POST(request: NextRequest) {
  try {
    await requireCsrf(request)
    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    await assertManagedPermission(session.user.role, 'users:manage');
    const adminId = session.user.id
    const adminRole = session.user.role
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:users:bulk', `${adminId}:${ipAddress}`, tier)
    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }

    const body = await request.json()
    const validatedData = bulkActionSchema.parse(body)

    // Rol iyerarxiyası: aktor özündən və öz səviyyəsi və ya yuxarısı
    // hesablar üzərində əməliyyat edə bilməz. İcazəsiz ID-lər sessizcə
    // ötürülür və nəticədə 'skipped' kimi qaytarılır.
    const targets = await db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(inArray(users.id, validatedData.userIds))
    const allowedIds = targets
      .filter(target => target.id !== adminId && canActOnRole(adminRole, target.role))
      .map(target => target.id)
    const skipped = validatedData.userIds.length - allowedIds.length

    if (!allowedIds.length) {
      return NextResponse.json({
        affectedUsers: [],
        skipped,
        message: skipped > 0
          ? 'Seçilən hesablar üzərində bu əməliyyata icazəniz yoxdur'
          : 'İstifadəçi tapılmadı',
      }, { status: skipped > 0 ? 403 : 404 })
    }

    let message = ''

    // Use transaction for atomic operations
    const result = await db.transaction(async (tx) => {
      let updatedUsers
      const bumpTokenVersion = { tokenVersion: sql`${users.tokenVersion} + 1` }

      switch (validatedData.action) {
        case 'block':
          updatedUsers = await tx
            .update(users)
            .set({
              isBlocked: true,
              blockedReason: validatedData.reason ?? null,
              isActive: false,
              ...bumpTokenVersion,
              updatedAt: new Date(),
            })
            .where(inArray(users.id, allowedIds))
            .returning()
          message = `${updatedUsers.length} istifadəçi bloklandı`
          break

        case 'unblock':
          updatedUsers = await tx
            .update(users)
            .set({
              isBlocked: false,
              blockedReason: null,
              isActive: true,
              ...bumpTokenVersion,
              updatedAt: new Date(),
            })
            .where(inArray(users.id, allowedIds))
            .returning()
          message = `${updatedUsers.length} istifadəçi blokdan çıxarıldı`
          break

        case 'activate':
          updatedUsers = await tx
            .update(users)
            .set({
              isActive: true,
              ...bumpTokenVersion,
              updatedAt: new Date(),
            })
            .where(inArray(users.id, allowedIds))
            .returning()
          message = `${updatedUsers.length} istifadəçi aktiv edildi`
          break

        case 'delete':
          // Soft delete by setting isActive to false and isBlocked to true
          updatedUsers = await tx
            .update(users)
            .set({
              isActive: false,
              isBlocked: true,
              blockedReason: 'Silindi',
              ...bumpTokenVersion,
              updatedAt: new Date(),
            })
            .where(inArray(users.id, allowedIds))
            .returning()
          message = `${updatedUsers.length} istifadəçi silindi`
          break

        default:
          throw new Error('Dəstəklənməyən əməliyyat')
      }

      for (const user of updatedUsers) invalidateUserCache(user.id)

      // Create notifications for affected users
      if (validatedData.action === 'block' || validatedData.action === 'unblock') {
        const notificationValues = allowedIds.map(userId => ({
          userId,
          type: 'SYSTEM' as const,
          title: validatedData.action === 'block' ? 'Hesabınız bloklandı' : 'Hesabınız aktiv edildi',
          message: validatedData.action === 'block'
            ? `Hesabınız bloklanıb. Səbəb: ${validatedData.reason || 'Bilinməyən'}`
            : 'Hesabınız yenidən aktiv edildi.',
          channel: 'APP' as const,
        }))
        await tx.insert(notifications).values(notificationValues)
      }

      // Create notification for admin
      await tx.insert(notifications).values({
        userId: adminId,
        type: 'SYSTEM' as const,
        title: 'Kütləvi əməliyyat tamamlandı',
        message: `${message}.`,
        channel: 'APP' as const,
      })

      return updatedUsers
    })

    const auditAction = ({
      block: 'USER_BLOCK',
      unblock: 'USER_UNBLOCK',
      activate: 'USER_UPDATE',
      delete: 'USER_DELETE',
    } as const)[validatedData.action]

    await logAudit({
      user: session.user,
      action: auditAction,
      resource: 'USER',
      details: {
        action: validatedData.action,
        requested: validatedData.userIds.length,
        affected: result.length,
        skipped,
        reason: validatedData.reason,
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    }).catch(() => {})

    return NextResponse.json({
      // Auth secrets never leave the API — userRecord strips passwordHash/tokenVersion.
      affectedUsers: result.map(userRecord),
      skipped,
      message
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 })
    }
    logger.error('Bulk users POST error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
