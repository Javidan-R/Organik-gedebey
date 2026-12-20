import { ACCOUNT_ROLES } from '@/lib/auth/staff-roles';
import { userRecord } from '@/lib/db/user-record';
// src/app/api/admin/users/[id]/role/route.ts
// Admin User Role Update API

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError, invalidateUserCache, canActOnRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { users, notifications } from '@/lib/db/schema'
import { and, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { requireCsrf } from '@/lib/csrf'
import { checkRateLimitByTier, getRateLimitTier, getClientIp, rateLimitResponse } from '@/lib/rate-limit'
import { logAudit } from '@/lib/audit'
import { logger } from '@/lib/logger';
 
const updateRoleSchema = z.object({
  role: z.enum(ACCOUNT_ROLES),
  reason: z.string().optional(),
})
 
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // CSRF validation
    await requireCsrf(request)
    
    // Rate limiting
    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN'])
    const adminId = session.user?.id
    const adminRole = session.user?.role
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:change-role', `${adminId}:${ipAddress}`, tier)
    
    if (!rateLimitResult.allowed) {
      await logAudit({
        user: session.user,
        action: 'RATE_LIMIT_EXCEEDED',
        resource: 'USER',
        details: { endpoint: 'change-role' },
        ipAddress,
        userAgent: request.headers.get('user-agent') || undefined,
        success: false,
        errorMessage: 'Rate limit exceeded',
      })
      const { body, status, headers } = rateLimitResponse('Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }
    
    const { id } = await params
    const body = await request.json()
    const validatedData = updateRoleSchema.parse(body)

    // Check permissions - only SUPERADMIN can assign SUPERADMIN role
    if (validatedData.role === 'SUPERADMIN' && adminRole !== 'SUPERADMIN') {
      return NextResponse.json({ error: 'Siz SUPERADMIN rolu təyin edə bilməzsiniz' }, { status: 403 })
    }

    // Prevent self-role change
    if (id === adminId) {
      return NextResponse.json({ error: 'Öz rolunuzu dəyişə bilməzsiniz' }, { status: 400 })
    }

    // Get target user before transaction for audit logging
    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, id),
    })

    if (!targetUser) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    // Check role hierarchy - admin can only change roles of lower level users
    if (!canActOnRole(adminRole, targetUser.role)) {
      return NextResponse.json({ error: 'Siz bu istifadəçinin rolunu dəyişə bilməzsiniz (səviyyə hierarxiyası)' }, { status: 403 })
    }

    if (!canActOnRole(adminRole, validatedData.role)) return NextResponse.json({ error: 'Bu rolu təyin etməyə icazəniz yoxdur' }, { status: 403 });

    // Use transaction for atomic operations
    const updatedUser = await db.transaction(async (tx) => {
      const [user] = await tx
        .update(users)
        .set({
          role: validatedData.role,
          tokenVersion: sql`${users.tokenVersion} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(users.id, id), eq(users.role, targetUser.role)))
        .returning()

      if (!user) {
        throw new Error('İstifadəçi tapılmadı')
      }

      // Create notification for the user
      await tx.insert(notifications).values({
        userId: id,
        type: 'SYSTEM',
        title: 'Rolunuz dəyişdirildi',
        message: `Yeni rolunuz: ${validatedData.role}. ${validatedData.reason || ''}`,
        channel: 'APP',
      })

      // Create notification for admin
      await tx.insert(notifications).values({
        userId: adminId,
        type: 'SYSTEM',
        title: 'İstifadəçi rolu dəyişdirildi',
        message: `${user.firstName} ${user.lastName} (${user.email}) rolu ${validatedData.role} olaraq dəyişdirildi.`,
        channel: 'APP',
      })

      return user
    })

    // Invalidate user cache
    invalidateUserCache(id)

    // Log audit event
    await logAudit({
      user: session.user,
      action: 'USER_ROLE_CHANGE',
      resource: 'USER',
      resourceId: id,
      details: { 
        oldRole: targetUser.role,
        newRole: validatedData.role,
        reason: validatedData.reason,
        targetUser: `${updatedUser.firstName} ${updatedUser.lastName} (${updatedUser.email})`
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    })

    return NextResponse.json({ 
      user: userRecord(updatedUser),
      message: 'İstifadəçi rolu uğurla dəyişdirildi'
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 })
    }
    if (error instanceof Error && error.message === 'İstifadəçi tapılmadı') {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }
    logger.error('User role PATCH error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
