// src/app/api/regions/route.ts — İctimai bölgə kataloqu (about_us_regions)
import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { db } from '@/lib/db';
import { aboutUsRegions } from '@/lib/db/schema';
import { eq, asc } from 'drizzle-orm';
import { logger } from '@/lib/logger';
import { withDbRetry } from '@/lib/db/retry';

const getRegions = unstable_cache(
  async () => {
    return withDbRetry(() => db
      .select({
        id: aboutUsRegions.id,
        name: aboutUsRegions.name,
        description: aboutUsRegions.description,
        imageUrl: aboutUsRegions.imageUrl,
        displayOrder: aboutUsRegions.displayOrder,
      })
      .from(aboutUsRegions)
      .where(eq(aboutUsRegions.isActive, true))
      .orderBy(asc(aboutUsRegions.displayOrder), asc(aboutUsRegions.name)),
    { retries: 3, baseDelayMs: 200, maxDelayMs: 2200 });
  },
  ['public-regions'],
  { revalidate: 300, tags: ['regions'] }
);

export async function GET() {
  try {
    const regions = await getRegions();
    return NextResponse.json(
      { regions },
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
    );
  } catch (error) {
    logger.error('[Regions GET]', error);
    return NextResponse.json({ regions: [] }, { status: 200 });
  }
}
