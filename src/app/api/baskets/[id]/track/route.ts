import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { baskets, basketAnalytics } from '@/lib/db/schema';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { isTrustedMutationOrigin } from '@/lib/auth/request-origin';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

// Purchase events are never accepted from browsers: orders are the sales source.
const eventSchema = z.object({ eventType: z.enum(['view', 'click', 'add_to_cart']) });
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isTrustedMutationOrigin(request)) return NextResponse.json({ error: 'Sorğu mənbəyi düzgün deyil' }, { status: 403 });
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Səbət düzgün deyil' }, { status: 400 });
  const parsed = eventSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Hadisə növü düzgün deyil' }, { status: 400 });
  if (!checkRateLimit('basket:track', getClientIp(request), 60, 60_000).allowed) return NextResponse.json({ error: 'Bir az sonra yenidən yoxlayın' }, { status: 429 });
  try {
    const [basket] = await db.select({ id: baskets.id }).from(baskets).where(eq(baskets.id, id)).limit(1);
    if (!basket) return NextResponse.json({ error: 'Səbət tapılmadı' }, { status: 404 });
    await db.transaction(async tx => {
      await tx.insert(basketAnalytics).values({ basketId: id, eventType: parsed.data.eventType, metadata: { source: 'storefront' } });
      if (parsed.data.eventType === 'view') await tx.update(baskets).set({ viewCount: sql`coalesce(${baskets.viewCount}, 0) + 1` }).where(eq(baskets.id, id));
    });
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: 'Hadisəni qeydə almaq mümkün olmadı' }, { status: 503 }); }
}
