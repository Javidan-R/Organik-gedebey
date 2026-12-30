import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';
import { sql, notLike } from 'drizzle-orm';
import { CUSTOMER_SETTINGS_PREFIX } from '@/lib/account/contracts';
import { z } from 'zod';
import { requireCsrf } from '@/lib/csrf';
import { logger } from '@/lib/logger';
import { settingsPatchSchema } from '@/lib/settings/contracts';
import { validationFields } from '@/lib/auth/schemas';
 
// Hər hansı bir açar‑dəyər cütlüyünü qəbul edən açıq sxem
const updateSettingsSchema = settingsPatchSchema;

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);

    const allSettings = await db.select().from(settings).where(notLike(settings.key, CUSTOMER_SETTINGS_PREFIX + '%'));
    const settingsObj = allSettings.reduce((acc: Record<string, unknown>, setting) => {
      acc[setting.key] = setting.value;
      return acc;
    }, {});

    return NextResponse.json({ settings: settingsObj }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('Settings GET error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);

    const body = await request.json();
    if (body && typeof body === 'object' && Object.hasOwn(body, 'maintenanceMode')) {
      if (request.headers.get('x-settings-intent') !== 'storefront-availability' || Object.keys(body).length !== 1) {
        return NextResponse.json({ error: 'Mağazanın açıq və ya bağlı olması ayrıca təsdiqlənməlidir.' }, { status: 400 });
      }
    }
    const validatedData = updateSettingsSchema.parse(body); // istənilən sahə

    const entries = Object.entries(validatedData);
    if (entries.some(([key]) => key.startsWith(CUSTOMER_SETTINGS_PREFIX) || key.startsWith('internal:'))) return NextResponse.json({ error: 'Bu ayar açarı rezerv edilib' }, { status: 400 });
    if (entries.length > 200) return NextResponse.json({ error: 'Çox sayda tənzimləmə' }, { status: 400 });
    if (entries.length) {
      // One atomic upsert replaces a read and a write for every individual key.
      await db.insert(settings).values(entries.map(([key, value]) => ({ key, value, updatedAt: new Date() })))
        .onConflictDoUpdate({ target: settings.key, set: { value: sql`excluded.value`, updatedAt: new Date() } });
      // 'settings' tag-i həm public /api/settings, həm storefront runtime cache-ini yeniləyir
      revalidateTag('settings', { expire: 0 });
    }

    return NextResponse.json({ message: 'Tənzimləmələr uğurla yeniləndi' });
  } catch (error) {
    if (error instanceof AuthError)
      return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError)
      return NextResponse.json({ error: error.issues[0]?.message || 'Validasiya xətası', fields: validationFields(error.issues) }, { status: 400 });
    logger.error('Settings POST error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}