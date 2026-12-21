import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth';
import { CommerceError } from '@/lib/commerce/errors';
import { ZodError } from 'zod';
import { logger } from '@/lib/logger';
export const privateHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' };
export function freshError(error: unknown) {
  if (error instanceof AuthError || error instanceof CommerceError) return NextResponse.json({ error: error.message }, { status: error.status, headers: privateHeaders });
  if (error instanceof ZodError) return NextResponse.json({ error: error.issues.map(i => i.message).join('; ') }, { status: 400, headers: privateHeaders });
  if (error instanceof SyntaxError) return NextResponse.json({ error: 'Sorğu formatı düzgün deyil' }, { status: 400 });
  const code = (error as { code?: string; cause?: { code?: string } })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
  if (code === '23505') return NextResponse.json({ error: 'Bu əməliyyat və ya ödəniş istinadı artıq istifadə olunub. Siyahını yeniləyin.' }, { status: 409 });
  logger.error('Fresh planning request failed', error);
  return NextResponse.json({ error: code === '42P01' ? 'Ayırma xidməti hələ aktivləşdirilməyib' : 'Əməliyyat tamamlanmadı. Yenidən yoxlayın.' }, { status: 503 });
}
