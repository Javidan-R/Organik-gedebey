import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';
// src/app/api/auth/forgot-password/route.ts
// Şifrə unudulması - reset linki göndərir

import { after, NextRequest, NextResponse } from 'next/server'
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { z } from 'zod'
import { createPasswordResetToken } from '@/lib/auth/password-reset'
import { STAFF_LOGIN_ROLES } from '@/lib/auth/staff-roles'
import { emailSchema, validationFields } from '@/lib/auth/schemas'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { sendEmail } from '@/lib/email'

const forgotPasswordSchema = z.object({
  email: emailSchema
})

export async function POST(req: NextRequest) {
  if (!isTrustedMutationOrigin(req)) return NextResponse.json({ error: 'Sorğunun mənbəyi etibarsızdır' }, { status: 403 });
  const ip = getClientIp(req)
  const limit = checkRateLimit('auth:forgot-password', ip, 3, 60 * 60 * 1000)
  if (!limit.allowed) {
    const { body, status, headers } = rateLimitResponse(
      'Çox sayda cəhd. 1 saat sonra yenidən cəhd edin.',
      limit.retryAfterSec
    )
    return NextResponse.json(body, { status, headers })
  }
 
  const body = await req.json().catch(() => null)
  const parsed = forgotPasswordSchema.safeParse(body)
  
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validasiya xətası', details: parsed.error.issues, fields: validationFields(parsed.error.issues) },
      { status: 400 }
    )
  }

  const { email } = parsed.data
  after(async () => {
    try {
      if (!checkRateLimit('auth:forgot-password:account', email, 3, 60 * 60 * 1000).allowed) return
      const [user] = await db
        .select({ id: users.id, role: users.role, email: users.email, tokenVersion: users.tokenVersion, isActive: users.isActive, isBlocked: users.isBlocked })
        .from(users)
        .where(eq(users.email, email))
        .limit(1)
      if (!user?.isActive || user.isBlocked) return

      const publicUrl = process.env.NEXT_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL
        || (process.env.NODE_ENV === 'production' ? 'https://yaylaq.az' : 'http://localhost:3000')
      const resetUrl = new URL('/reset-password', publicUrl)
      if (resetUrl.protocol !== 'https:' && (process.env.NODE_ENV === 'production' || resetUrl.protocol !== 'http:')) {
        throw new Error('Password reset requires a supported public URL')
      }
      resetUrl.searchParams.set('token', await createPasswordResetToken(user))
      if (STAFF_LOGIN_ROLES.some(role => role === user.role)) resetUrl.searchParams.set('context', 'admin')

      // Email göndər
      const html = `
        <!DOCTYPE html>
        <html>
          <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
            <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
              <h2 style="color: #16a34a;">🌿 Şifrə Sıfırlama</h2>
              <p>Hörmətli istifadəçi,</p>
              <p>Şifrənizi sıfırlamaq üçün aşağıdakı linkə daxil olun:</p>
              <p>
                <a href="${resetUrl.href.replace(/&/g, '&amp;')}" style="background: #16a34a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; display: inline-block;">
                  Şifrəni Sıfırla
                </a>
              </p>
              <p style="color: #666; font-size: 14px;">Bu link 15 dəqiqə etibarlıdır.</p>
              <p style="color: #666; font-size: 14px;">Əgər bu sorğu sizə aid deyilsə, bu emaili nəzərə almayın.</p>
            </div>
          </body>
        </html>
      `

      const sent = await sendEmail({ to: user.email, subject: 'Şifrə sıfırlama · Yaylaq', html })
      if (!sent) logger.warn('Password reset email delivery failed')
    } catch {
      logger.error('Password reset preparation failed')
    }
  })

  return NextResponse.json({
    success: true,
    message: 'Əgər bu email qeydiyyatda varsa, reset linki göndəriləcək',
  }, { headers: { 'Cache-Control': 'no-store' } })
}
