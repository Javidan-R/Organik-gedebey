// src/app/api/auth/change-password/route.ts
// Password change API for authenticated users

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, AuthError, invalidateUserCache } from '@/lib/auth'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { and, eq, sql } from 'drizzle-orm'
import { adminPasswordSchema, passwordSchema, validationFields } from '@/lib/auth/schemas'
import { z } from 'zod'
import { logAudit } from '@/lib/audit'
import { getClientIp, checkRateLimit, rateLimitResponse } from '@/lib/rate-limit'
import { checkPasswordStrength, hashPassword, verifyPassword } from '@/lib/security/passwordSecurity'
import { logger } from '@/lib/logger';

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Cari şifrə tələb olunur').max(128),
  newPassword: passwordSchema,
})

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(request)
    const user = session.user
    const ipAddress = getClientIp(request)
    const userAgent = request.headers.get('user-agent') || undefined

    // Rate limiting for password changes
    const rateLimitResult = checkRateLimit('auth:change-password', user.id, 3, 15 * 60 * 1000)
    if (!rateLimitResult.allowed) {
      const { body, status, headers } = rateLimitResponse('Çox sayıda şifrə dəyişikliyi cəhdi. 15 dəqiqə sonra yenidən cəhd edin.', rateLimitResult.retryAfterSec)
      return NextResponse.json(body, { status, headers })
    }

    const body = await request.json().catch(() => null)
    const schema = user.type === 'admin' ? changePasswordSchema.extend({ newPassword: adminPasswordSchema }) : changePasswordSchema
    const validatedData = schema.parse(body)

    // Get current user with password hash
    const [currentUser] = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        passwordHash: users.passwordHash,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1)

    if (!currentUser) {
      await logAudit({
        user,
        action: 'PASSWORD_CHANGE',
        resource: 'AUTH',
        details: { error: 'User not found' },
        ipAddress,
        userAgent,
        success: false,
        errorMessage: 'İstifadəçi tapılmadı',
      })
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    if (currentUser.tokenVersion !== (user.tokenVersion ?? 0)) {
      return NextResponse.json({ error: 'Sessiya dəyişib. Yenidən giriş edin.' }, { status: 401 })
    }

    // Verify current password
    const isCurrentPasswordValid = currentUser.passwordHash && await verifyPassword(
      validatedData.currentPassword,
      currentUser.passwordHash
    )

    if (!isCurrentPasswordValid) {
      await logAudit({
        user,
        action: 'PASSWORD_CHANGE',
        resource: 'AUTH',
        details: { error: 'Invalid current password' },
        ipAddress,
        userAgent,
        success: false,
        errorMessage: 'Cari şifrə yanlışdır',
      })
      return NextResponse.json({ error: 'Cari şifrə yanlışdır' }, { status: 400 })
    }

    // Check new password strength
    const passwordStrength = checkPasswordStrength(validatedData.newPassword, {
      email: currentUser.email,
      firstName: currentUser.firstName,
      lastName: currentUser.lastName,
    })

    if (!passwordStrength.valid) {
      await logAudit({
        user,
        action: 'PASSWORD_CHANGE',
        resource: 'AUTH',
        details: { 
          error: 'Weak password',
          strength: passwordStrength.strength,
          errors: passwordStrength.errors
        },
        ipAddress,
        userAgent,
        success: false,
        errorMessage: 'Yeni şifrə tələblərə uyğun deyil',
      })
      return NextResponse.json({ 
        error: 'Yeni şifrə tələblərə uyğun deyil',
        details: passwordStrength.errors,
        strength: passwordStrength.strength
      }, { status: 400 })
    }

    // Check if new password is same as current
    if (validatedData.currentPassword === validatedData.newPassword) {
      return NextResponse.json({ 
        error: 'Yeni şifrə cari şifrədən fərqli olmalıdır' 
      }, { status: 400 })
    }

    // Hash new password with increased security
    const newPasswordHash = await hashPassword(validatedData.newPassword)

    // Update password in database
    const [changed] = await db
      .update(users)
      .set({
        passwordHash: newPasswordHash,
        tokenVersion: sql`${users.tokenVersion} + 1`,
        updatedAt: new Date(),
      })
      .where(and(eq(users.id, user.id), eq(users.tokenVersion, currentUser.tokenVersion), eq(users.isActive, true), eq(users.isBlocked, false)))
      .returning({ id: users.id })
    if (!changed) return NextResponse.json({ error: 'Hesab dəyişib. Yenidən giriş edin.' }, { status: 409 })

    // Invalidate user cache to force re-authentication
    invalidateUserCache(user.id)

    // Log successful password change
    await logAudit({
      user,
      action: 'PASSWORD_CHANGE',
      resource: 'AUTH',
      details: { 
        userId: user.id,
        strength: passwordStrength.strength
      },
      ipAddress,
      userAgent,
      success: true,
    })

    return NextResponse.json({ 
      message: 'Şifrə uğurla dəyişdirildi. Zəhmət olmasa yenidən giriş edin.' 
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues, fields: validationFields(error.issues) }, { status: 400 })
    }
    logger.error('Change password error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
