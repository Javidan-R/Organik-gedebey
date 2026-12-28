import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { basketTypeEnum } from '@/lib/db/schema/enums';
import { getPublicBasketCatalog } from '@/lib/data/baskets';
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
  try {
    const data = await getPublicBasketCatalog({ limit, offset: explicitOffset, type: type?.success ? type.data : undefined });
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('[baskets] Kataloq yüklənmədi', { error });
    return NextResponse.json({ error: 'Səbətlər yüklənmədi' }, { status: 503 });
  }
}
