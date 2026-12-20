import { NextRequest, NextResponse } from 'next/server';
import { AuthError, requireCustomerAuth, invalidateUserCache } from '@/lib/auth';
import { db } from '@/lib/db';
import { users, settings } from '@/lib/db/schema';
import { and, eq, sql } from 'drizzle-orm';
import { CUSTOMER_SETTINGS_PREFIX, DEFAULT_NOTIFICATIONS, notificationPreferencesSchema, profileUpdateSchema } from '@/lib/account/contracts';
import { validationFields } from '@/lib/auth/schemas';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';
import { logger } from '@/lib/logger';

function failure(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
  logger.error('Account preferences failed', { error });
  return NextResponse.json({ error: 'Məlumatları yadda saxlamaq mümkün olmadı' }, { status: 500 });
}
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const [[profile], [saved]] = await Promise.all([
      db.select({ firstName: users.firstName, lastName: users.lastName, phone: users.phone, version: sql<string>`to_char(${users.updatedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US')` }).from(users).where(eq(users.id, user.id)).limit(1),
      db.select({ value: settings.value }).from(settings).where(eq(settings.key, CUSTOMER_SETTINGS_PREFIX + user.id)).limit(1),
    ]);
    if (!profile) throw new AuthError('Hesab tapılmadı', 401);
    const parsed = notificationPreferencesSchema.safeParse(saved?.value);
    const { version, ...publicProfile } = profile;
    return NextResponse.json({ version, preferences: { ...publicProfile, notifications: parsed.success ? parsed.data : DEFAULT_NOTIFICATIONS } }, { headers: { 'Cache-Control': 'private, no-store', ...(version ? { ETag: JSON.stringify(version) } : {}) } });
  } catch (error) { return failure(error); }
}
export async function PUT(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const limit = checkRateLimit('account:preferences', getClientIp(request), 20, 60_000);
    if (!limit.allowed) { const response = rateLimitResponse('Bir az sonra yenidən cəhd edin', limit.retryAfterSec); return NextResponse.json(response.body, { status: response.status, headers: response.headers }); }
    const parsed = profileUpdateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Məlumatları yoxlayın', fields: validationFields(parsed.error.issues) }, { status: 400 });
    const { notifications, ...profile } = parsed.data;
    const match = request.headers.get('if-match');
    const expected = match?.replace(/^"|"$/g, '');
    if (expected && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}$/.test(expected)) return NextResponse.json({ error: 'Ayar versiyası düzgün deyil. Məlumatları yenidən yükləyin.' }, { status: 400 });
    const version = await db.transaction(async tx => {
      const [changed] = await tx.update(users).set({ ...profile, phone: profile.phone || null, updatedAt: new Date() }).where(and(eq(users.id, user.id), expected ? sql`to_char(${users.updatedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US') = ${expected}` : undefined)).returning({ version: sql<string>`to_char(${users.updatedAt}, 'YYYY-MM-DD"T"HH24:MI:SS.US')` });
      if (!changed) throw new AuthError('Məlumatlar başqa pəncərədə dəyişib. Son versiyanı yükləyib yenidən yoxlayın.', 412);
      if (notifications) await tx.insert(settings).values({ key: CUSTOMER_SETTINGS_PREFIX + user.id, value: notifications, updatedAt: new Date() }).onConflictDoUpdate({ target: settings.key, set: { value: notifications, updatedAt: new Date() } });
      return changed.version;
    });
    invalidateUserCache(user.id);
    return NextResponse.json({ version, preferences: { ...profile, phone: profile.phone || null, ...(notifications ? { notifications } : {}) } });
  } catch (error) {
    if ((error as { cause?: { code?: string }; code?: string })?.cause?.code === '23505' || (error as { code?: string })?.code === '23505') return NextResponse.json({ error: 'Bu telefon nömrəsi artıq istifadə olunur', fields: { phone: 'Başqa telefon nömrəsi daxil edin' } }, { status: 409 });
    return failure(error);
  }
}
