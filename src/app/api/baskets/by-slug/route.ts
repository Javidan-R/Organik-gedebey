import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { baskets } from '@/lib/db/schema';
import { loadBasketRelations, visibleBaskets } from '@/lib/data/baskets';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get('slug')?.trim();
  if (!slug || slug.length > 255) return NextResponse.json({ error: 'Səbət ünvanı düzgün deyil' }, { status: 400 });

  try {
    const rows = await db.select().from(baskets)
      .where(and(eq(baskets.slug, slug), visibleBaskets)).limit(1);
    const [basket] = await loadBasketRelations(rows);
    if (!basket) return NextResponse.json({ error: 'Səbət tapılmadı' }, { status: 404 });
    return NextResponse.json({ basket });
  } catch (error) {
    logger.error('[baskets] Səbət yüklənmədi', { error });
    return NextResponse.json({ error: 'Səbət yüklənmədi' }, { status: 503 });
  }
}
