// src/lib/auth/server.ts

import type { ResponseCookie } from 'next/dist/compiled/@edge-runtime/cookies'

export class AuthError extends Error {
  status: number
  constructor(message: string, status = 401) {
    super(message)
    this.name = 'AuthError'
    this.status = status
  }
}
 
const isProd = process.env.NODE_ENV === 'production'

export const adminCookieOptions: Partial<ResponseCookie> = {
  httpOnly: true,
  secure: isProd,
  sameSite: isProd ? 'strict' : 'lax',
  // ✅ path:'/' mütləq lazımdır
  // path:'/admin' olsaydı, /api/auth/me (path=/api/...) cookie-ni görmürdü
  path: '/',
  maxAge: 8 * 60 * 60, // 8 saat
}

export const customerCookieOptions: Partial<ResponseCookie> = {
  httpOnly: true,
  secure: isProd,
  sameSite: isProd ? 'strict' : 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60, // 7 gün
}
// Customer-only session validation for legacy account routes.
import type { NextRequest } from 'next/server'

export async function getCustomerFromRequest(req: NextRequest): Promise<{ sub: string; email: string; role: string } | null> {
  try {
    const { requireCustomerAuth } = await import('@/lib/auth');
    const { user } = await requireCustomerAuth(req);
    return { sub: user.id, email: user.email, role: user.role };
  } catch { return null; }
}
