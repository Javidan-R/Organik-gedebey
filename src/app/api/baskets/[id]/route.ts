import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { optionalAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { baskets } from '@/lib/db/schema';
import { loadBasketRelations, visibleBaskets } from '@/lib/data/baskets';
import { logger } from '@/lib/logger';

const idSchema = z.uuid();

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: 'Səbət identifikatoru düzgün deyil' }, { status: 400 });

  try {
    const auth = await optionalAuth(request);
    const staff = auth.user && ['ADMIN', 'SUPERADMIN', 'MANAGER'].includes(auth.user.role);
    const rows = await db.select().from(baskets)
      .where(and(eq(baskets.id, id), staff ? undefined : visibleBaskets)).limit(1);
    const [basket] = await loadBasketRelations(rows);
    if (!basket) return NextResponse.json({ error: 'Səbət tapılmadı' }, { status: 404 });
    return NextResponse.json({ basket }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    logger.error('[baskets] Səbət yüklənmədi', { error });
    return NextResponse.json({ error: 'Səbət yüklənmədi' }, { status: 503 });
  }
}

export { PATCH, DELETE } from '../../admin/baskets/[id]/route';
