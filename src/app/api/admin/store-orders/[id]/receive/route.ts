// src/app/api/admin/store-orders/[id]/receive/route.ts
// Tək plan sətrini qəbul et: stok + PURCHASE log + "Bu Gün Gələnlər" statusu.
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import {
  STORE_ORDER_ROLES,
  lockPlanItem,
  receivePlanItems,
} from '@/lib/services/storeOrderPlan';

const privateHeaders = { 'Cache-Control': 'private, no-store' } as const;

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, ctx: Ctx) {
  try {
    const { user } = await requireAuth(request, [...STORE_ORDER_ROLES]);
    await requireCsrf(request);
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'ID yanlışdır.' }, { status: 400 });
    }

    const outcome = await db.transaction(async (tx) => {
      const item = await lockPlanItem(tx, id);
      if (!item) return { status: 404 as const, error: 'Sətir tapılmadı.' };
      const [result] = await receivePlanItems(tx, [item], user.id);
      return { status: 200 as const, result };
    });

    if (outcome.status === 404) {
      return NextResponse.json({ error: outcome.error }, { status: 404 });
    }
    const result = outcome.result!;
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    revalidateTag('home-catalog', { expire: 0 });
    revalidateTag('catalog', { expire: 0 });
    return NextResponse.json(
      { success: true, newStock: result.newStock },
      { headers: privateHeaders },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[store-orders] receive error:', error);
    return NextResponse.json({ error: 'Qəbul əməliyyatı alınmadı.' }, { status: 500 });
  }
}
