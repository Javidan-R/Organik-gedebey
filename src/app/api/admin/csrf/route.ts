import { NextRequest, NextResponse } from 'next/server';
import { AuthError, requireAuth } from '@/lib/auth';
import { generateCsrfToken, getCsrfToken } from '@/lib/csrf';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SELLER', 'COURIER']);
    const token = await getCsrfToken() || await generateCsrfToken();
    return NextResponse.json({ token }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    const status = error instanceof AuthError ? error.status : 500;
    return NextResponse.json({ error: 'Sorğu təsdiqlənmədi' }, { status, headers: { 'Cache-Control': 'private, no-store' } });
  }
}
