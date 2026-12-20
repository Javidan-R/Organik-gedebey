import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { generateCsrfToken, getCsrfToken } from '@/lib/csrf';
import { freshError, privateHeaders } from '@/lib/fresh/http';
export async function GET(request: NextRequest) {
  try { await requireAuth(request); return NextResponse.json({ token: await getCsrfToken() || await generateCsrfToken() }, { headers: privateHeaders }); }
  catch (error) { return freshError(error); }
}
