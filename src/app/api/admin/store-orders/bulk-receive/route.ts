// src/app/api/admin/store-orders/bulk-receive/route.ts
// Həmin günün BÜTÜN açıq plan sətirlərini bir transaction-da qəbul edir.
// Səhər açılışında "Sabahkı sifarişi qəbul et" düyməsi bunu çağırır.
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import {
  STORE_ORDER_ROLES,
  assertPlanDate,
  lockOpenPlanItems,
  receivePlanItems,
} from '@/lib/services/storeOrderPlan';

const privateHeaders = { 'Cache-Control': 'private, no-store' } as const;

const bodySchema = z.object({ planDate: z.string() });

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, [...STORE_ORDER_ROLES]);
    await requireCsrf(request);

    const { planDate: rawDate } = bodySchema.parse(await request.json());
    const planDate = assertPlanDate(rawDate);

    const results = await db.transaction(async (tx) => {
      const items = await lockOpenPlanItems(tx, planDate);
      if (items.length === 0) return [];
      return receivePlanItems(tx, items, user.id);
    });

    const received = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok);

    if (results.length > 0) {
      revalidateTag('home-catalog', { expire: 0 });
      revalidateTag('catalog', { expire: 0 });
    }

    return NextResponse.json(
      {
        success: true,
        received,
        failed: failed.length,
        errors: failed.map((f) => ({ id: f.id, error: f.error })),
      },
      { headers: privateHeaders },
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message || 'Validasiya xətası' },
        { status: 400 },
      );
    }
    if (error instanceof Error && error.message === 'Tarix düzgün deyil (YYYY-MM-DD)') {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    logger.error('[store-orders] bulk-receive error:', error);
    return NextResponse.json({ error: 'Qəbul əməliyyatı alınmadı.' }, { status: 500 });
  }
}
