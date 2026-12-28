// src/app/api/admin/logout/route.ts
// Admin Logout API

import { NextRequest, NextResponse } from 'next/server'
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin'
import { COOKIE_ADMIN } from '@/lib/auth/jwt'
import { logger } from '@/lib/logger';

const LEGACY_COOKIES = ['og_admin', 'og_auth']

export async function POST(request: NextRequest) {
  if (!isTrustedMutationOrigin(request)) {
    return NextResponse.json({ error: 'Sorğunun mənbəyi etibarsızdır' }, { status: 403 })
  }
  try {
    const response = NextResponse.json({
      message: 'Uğurla çıxış edildi',
      success: true
    }, { headers: { 'Cache-Control': 'no-store' } })

    // Cari cookie + köhnə adlar (login-də təmizlənənlər ilə eyni)
    response.cookies.delete(COOKIE_ADMIN)
    for (const name of LEGACY_COOKIES) response.cookies.delete(name)

    return response
  } catch (error) {
    logger.error('Admin logout error:', error)
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
