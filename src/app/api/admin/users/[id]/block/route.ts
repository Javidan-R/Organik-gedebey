import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { userRecord } from '@/lib/db/user-record';
// src/app/api/admin/users/[id]/block/route.ts
// Admin User Block/Unblock API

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
import { isValidUUID } from '@/lib/validation';
 
const blockUserSchema = z.object({
  isBlocked: z.boolean(),
  reason: z.string().optional(),
})
 
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // CSRF validation
    await requireCsrf(request)
    
    // Rate limiting
    const session = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER'])
    await assertManagedPermission(session.user.role, 'users:manage');
    const adminId = session.user.id
    const adminRole = session.user.role
    const ipAddress = getClientIp(request)
    const tier = getRateLimitTier(session.user.role)
    const rateLimitResult = checkRateLimitByTier('admin:block-user', `${adminId}:${ipAddress}`, tier)
    
    if (!rateLimitResult.allowed) {
      await logAudit({
        user: session.user,
        action: 'RATE_LIMIT_EXCEEDED',
        resource: 'USER',
        details: { endpoint: 'block-user' },
        ipAddress,
        userAgent: request.headers.get('user-agent') || undefined,
        success: false,
        errorMessage: 'Rate limit exceeded',
      })
      const { body, status, headers } = rateLimitResponse('Çox sayıda sorğu. Zəhmət olmasa bir az gözləyin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }
    
    const { id } = await params
    if (!isValidUUID(id)) return NextResponse.json({ error: 'İstifadəçi ID düzgün deyil' }, { status: 400 })
    const body = await request.json()
    const validatedData = blockUserSchema.parse(body)

    // Get target user before transaction for validation
    const targetUser = await db.query.users.findFirst({
      where: eq(users.id, id),
    })

    if (!targetUser) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    // Check role hierarchy - admin can only block lower level users
    if (!canActOnRole(adminRole, targetUser.role)) {
      return NextResponse.json({ error: 'Siz bu istifadəçini bloklaya bilməzsiniz (səviyyə hierarxiyası)' }, { status: 403 })
    }

    // Use transaction for atomic operations
    const updatedUser = await db.transaction(async (tx) => {
      const [user] = await tx
        .update(users)
        .set({
          isBlocked: validatedData.isBlocked,
          blockedReason: validatedData.isBlocked ? validatedData.reason : null,
          isActive: !validatedData.isBlocked,
          tokenVersion: sql`${users.tokenVersion} + 1`,
          updatedAt: new Date(),
        })
        .where(and(eq(users.id, id), eq(users.role, targetUser.role)))
        .returning()

      if (!user) {
        throw new AuthError('Hesab dəyişdirilib. Səhifəni yeniləyin.', 409)
      }

      // Create notification for the user
      await tx.insert(notifications).values({
        userId: id,
        type: 'SYSTEM',
        title: validatedData.isBlocked ? 'Hesabınız bloklandı' : 'Hesabınız aktiv edildi',
        message: validatedData.isBlocked
          ? `Hesabınız bloklanıb. Səbəb: ${validatedData.reason || 'Bilinməyən'}`
          : 'Hesabınız yenidən aktiv edildi.',
        channel: 'APP',
      })

      // Create notification for admin
      await tx.insert(notifications).values({
        userId: adminId,
        type: 'SYSTEM',
        title: validatedData.isBlocked ? 'İstifadəçi bloklandı' : 'İstifadəçi aktiv edildi',
        message: `${user.firstName} ${user.lastName} (${user.email}) ${validatedData.isBlocked ? 'bloklandı' : 'aktiv edildi'}.`,
        channel: 'APP',
      })

      return user
    })

    // Invalidate user cache
    invalidateUserCache(id)

    // Log audit event
    await logAudit({
      user: session.user,
      action: validatedData.isBlocked ? 'USER_BLOCK' : 'USER_UNBLOCK',
      resource: 'USER',
      resourceId: id,
      details: { 
        reason: validatedData.reason,
        targetUser: `${updatedUser.firstName} ${updatedUser.lastName} (${updatedUser.email})`
      },
      ipAddress,
      userAgent: request.headers.get('user-agent') || undefined,
      success: true,
    })

    return NextResponse.json({ 
      user: userRecord(updatedUser),
      message: validatedData.isBlocked ? 'İstifadəçi uğurla bloklandı' : 'İstifadəçi uğurla aktiv edildi'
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
    logger.error('User block POST error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
