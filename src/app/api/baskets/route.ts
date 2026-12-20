import { NextRequest, NextResponse } from 'next/server';
import { and, count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { baskets } from '@/lib/db/schema';
import { basketTypeEnum } from '@/lib/db/schema/enums';
import { loadBasketRelations, visibleBaskets } from '@/lib/data/baskets';
import { logger } from '@/lib/logger';
import { parsePaginationParams } from '@/lib/validation';

const typeSchema = z.enum(basketTypeEnum.enumValues);

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const rawType = params.get('type');
  const type = rawType && rawType !== 'all' ? typeSchema.safeParse(rawType) : undefined;
  if (type && !type.success) return NextResponse.json({ error: 'Səbət növü düzgün deyil' }, { status: 400 });
  const { limit, offset, page } = parsePaginationParams(params);
  const explicitOffset = params.has('offset') ? offset : (page - 1) * limit;
  const condition = and(visibleBaskets, type?.success ? eq(baskets.type, type.data) : undefined);

  try {
    const [rows, [totalRow]] = await Promise.all([
      db.select().from(baskets).where(condition)
        .orderBy(desc(baskets.displayOrder), desc(baskets.createdAt), desc(baskets.id)).limit(limit).offset(explicitOffset),
      db.select({ total: count() }).from(baskets).where(condition),
    ]);
    const total = totalRow?.total ?? 0;
    return NextResponse.json({
      baskets: await loadBasketRelations(rows),
      pagination: { total, limit, offset: explicitOffset, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    logger.error('[baskets] Kataloq yüklənmədi', { error });
    return NextResponse.json({ error: 'Səbətlər yüklənmədi' }, { status: 503 });
  }
}
