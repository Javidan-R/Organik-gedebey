import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';
import { inArray } from 'drizzle-orm';
import { publicSettingKeys } from '@/lib/public-settings';
import { withDbRetry } from '@/lib/db/retry';
import { logger } from '@/lib/logger';

// Cache 'settings' tag-i ilə — admin POST /api/admin/settings revalidateTag('settings') çağırır.
const getPublicSettings = unstable_cache(async () => {
  const rows = await withDbRetry(
    () => db.select().from(settings).where(inArray(settings.key, [...publicSettingKeys])),
    { retries: 3, baseDelayMs: 200, maxDelayMs: 2200 },
  );
  return Object.fromEntries(rows.map(row => [row.key, row.value]));
}, ['public-storefront-settings-v3'], { revalidate: 60, tags: ['settings'] });

export async function GET() {
  try {
    const data = await getPublicSettings();
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'no-cache' },
    });
  } catch (error) {
    logger.error('Public settings failed', { error });
    return NextResponse.json({ error: 'Tənzimləmələr yüklənmədi' }, { status: 500 });
  }
}
