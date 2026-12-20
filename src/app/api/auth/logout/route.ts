// src/app/api/auth/logout/route.ts
// Müştəri çıxışı.

import { NextRequest, NextResponse } from 'next/server'
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin'
import { COOKIE_CUSTOMER } from '@/lib/auth/jwt'

export async function POST(request: NextRequest) {
  if (!isTrustedMutationOrigin(request)) return NextResponse.json({ error: 'Sorğunun mənbəyi etibarsızdır' }, { status: 403 })
  const response = NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'no-store' } })
  response.cookies.delete(COOKIE_CUSTOMER)
  return response
}
 