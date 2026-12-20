// src/app/api/account/social/route.ts
// İstifadəçi sosial media əlaqələri

import { NextRequest, NextResponse } from 'next/server'
import { requireCustomerAuth, AuthError } from '@/lib/auth'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { logger } from '@/lib/logger';

export async function GET(req: NextRequest) {
  try {
    const { user: sessionUser } = await requireCustomerAuth(req);
    const payload = { sub: sessionUser.id };

    // İstifadəçi məlumatlarını DB-dən al
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1)

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Social media əlaqələri (hələlik placeholder - gələcəkdə NextAuth ilə genişləndirilə bilər)
    return NextResponse.json({
      social: {
        connected: [], // Gələcəkdə DB-dən gələcək
        available: [],
        user: {
          id: user.id,
          email: user.email,
          name: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email,
        },
      },
    })
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[account/social] error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
