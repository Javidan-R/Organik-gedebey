import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';
// src/app/api/auth/reset-password/route.ts
// Şifrə sıfırlama

import { NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { eq, and } from 'drizzle-orm'
import { readPasswordResetToken } from '@/lib/auth/password-reset'
import { passwordSchema, adminPasswordSchema, validationFields } from '@/lib/auth/schemas'
import { STAFF_LOGIN_ROLES } from '@/lib/auth/staff-roles'
import { invalidateUserCache } from '@/lib/auth'
import { checkPasswordStrength } from '@/lib/security/passwordSecurity'

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Token tələb olunur').max(2048),
  password: passwordSchema,
})

export async function POST(req: NextRequest) {
  if (!isTrustedMutationOrigin(req)) return NextResponse.json({ error: 'Sorğunun mənbəyi etibarsızdır' }, { status: 403 });
  const ip = getClientIp(req)
  const limit = checkRateLimit('auth:reset-password', ip, 5, 60 * 60 * 1000)
  if (!limit.allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Çox sayida cəhd. 1 saat sonra yenidən cəhd edin.',
      limit.retryAfterSec
    )
    return NextResponse.json(body, { status, headers })
  }
 
  const body = await req.json().catch(() => null)
  const parsed = resetPasswordSchema.safeParse(body)
  
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validasiya xətası', details: parsed.error.issues, fields: validationFields(parsed.error.issues) },
      { status: 400 }
    )
  }

  const { token, password } = parsed.data

  try {
    const payload = await readPasswordResetToken(token)
    if (!payload) return NextResponse.json({ error: 'Link etibarsızdır və ya vaxtı bitib' }, { status: 401 })
    const userId = payload.userId

    // Find user
    const [user] = await db
      .select({ id: users.id, role: users.role, email: users.email, firstName: users.firstName, lastName: users.lastName, isActive: users.isActive, isBlocked: users.isBlocked, tokenVersion: users.tokenVersion })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    if (!user || user.tokenVersion !== payload.tokenVersion) {
      return NextResponse.json({ error: 'İstifadəçi tapılmadı' }, { status: 404 })
    }

    if (!user.isActive) {
      return NextResponse.json({ error: 'Hesab aktiv deyil' }, { status: 403 })
    }

    if (user.isBlocked) {
      return NextResponse.json({ error: 'Hesab bloklanıb' }, { status: 403 })
    }

    const policy = STAFF_LOGIN_ROLES.some(role => role === user.role) ? adminPasswordSchema : passwordSchema;
    const checked = policy.safeParse(password);
    if (!checked.success) return NextResponse.json({ error: checked.error.issues[0].message, fields: validationFields(checked.error.issues.map(issue => ({ ...issue, path: ['password'] }))) }, { status: 400 });

    if (policy === adminPasswordSchema) {
      const strength = checkPasswordStrength(password, user);
      if (!strength.valid) return NextResponse.json({ error: strength.errors[0], fields: { password: strength.errors[0] } }, { status: 400 });
    }

    // Update password
    const passwordHash = await bcrypt.hash(password, 12)
    const changed = await db
      .update(users)
      .set({ 
        passwordHash,
        tokenVersion: user.tokenVersion + 1,
        updatedAt: new Date()
      })
      .where(and(eq(users.id, userId), eq(users.tokenVersion, payload.tokenVersion), eq(users.isActive, true), eq(users.isBlocked, false)))
      .returning({ id: users.id })
    if (!changed.length) return NextResponse.json({ error: 'Bu link artıq istifadə olunub' }, { status: 409 })
    invalidateUserCache(userId)

    logger.info('Password reset completed', { userId })

    return NextResponse.json({
      success: true,
      message: 'Şifrə uğurla dəyişdirildi',
    })
  } catch (err) {
    logger.error('Password reset failed', err)
    return NextResponse.json({ error: 'Server xətası baş verdi' }, { status: 500 })
  }
}
