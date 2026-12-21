import { createHash, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { storefrontPresence } from '@/lib/db/schema';
import { lt } from 'drizzle-orm';
import { activityScope, validActivityPath, type ActivityScope } from '@/lib/activity/contracts';
import { getActivitySummary, invalidateActivitySummaries } from '@/lib/activity/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';

const COOKIE = 'yaylaq_presence';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers = { 'Cache-Control': 'private, no-store' };
let pruneAfter = 0;
function unavailable() { return NextResponse.json({ error: 'Canlı göstəricilər hazırda əlçatan deyil' }, { status: 503, headers }); }
export async function GET(request: NextRequest) {
  const scope = request.nextUrl.searchParams.get('scope') ?? 'storefront';
  if (!['storefront', 'baskets', 'cart'].includes(scope)) return NextResponse.json({ error: 'Göstərici seçimi düzgün deyil' }, { status: 400, headers });
  const rawPath = request.nextUrl.searchParams.get('path');
  const path = rawPath === null ? undefined : validActivityPath(rawPath);
  if (rawPath !== null && (!path || activityScope(path) !== scope)) return NextResponse.json({ error: 'Aktivlik yolu düzgün deyil' }, { status: 400, headers });
  if (!checkRateLimit('activity:read', getClientIp(request), 180, 60_000).allowed) return NextResponse.json({ error: 'Bir az sonra yenidən yoxlayın' }, { status: 429, headers });
  try { return NextResponse.json(await getActivitySummary(scope as ActivityScope, path ?? undefined), { headers }); }
  catch { return unavailable(); }
}
export async function POST(request: NextRequest) {
  // Bu endpoint auth-suz "presence beacon"-dur: sandboxed webview / preview
  // mühitləri `Origin: null` göndərir — onları rədd etmirik, amma real xarici
  // origin-lər yenə bloklanır (rate-limit + cookie-siz write ilə təhlükəsiz).
  const origin = request.headers.get('origin');
  if (origin && origin !== 'null' && !isTrustedMutationOrigin(request)) {
    return NextResponse.json({ error: 'Sorğu mənbəyi düzgün deyil' }, { status: 403, headers });
  }
  const body = await request.json().catch(() => null);
  const path = validActivityPath(body?.path);
  if (!path) return NextResponse.json({ error: 'Səhifə yolu düzgün deyil' }, { status: 400, headers });
  if (!checkRateLimit('activity:write', getClientIp(request), 240, 60_000).allowed) return NextResponse.json({ error: 'Bir az sonra yenidən yoxlayın' }, { status: 429, headers });
  const existing = request.cookies.get(COOKIE)?.value;
  const session = existing && UUID.test(existing) ? existing : randomUUID();
  const sessionHash = createHash('sha256').update(session).digest('hex');
  const now = new Date();
  try {
    await db.insert(storefrontPresence).values({ sessionHash, path, lastSeenAt: now })
      .onConflictDoUpdate({ target: [storefrontPresence.sessionHash, storefrontPresence.path], set: { lastSeenAt: now } });
    if (Date.now() > pruneAfter) {
      pruneAfter = Date.now() + 300_000;
      await db.delete(storefrontPresence).where(lt(storefrontPresence.lastSeenAt, new Date(now.getTime() - 86_400_000)));
    }
    invalidateActivitySummaries();
    const response = NextResponse.json(await getActivitySummary(activityScope(path), path), { headers });
    response.cookies.set(COOKIE, session, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 1800 });
    return response;
  } catch { return unavailable(); }
}
