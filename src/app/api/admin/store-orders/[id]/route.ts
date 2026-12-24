// src/app/api/admin/store-orders/[id]/route.ts
// Plan sətri yeniləmə (miqdar/qiymət/qeyd/status) və silmə.
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { storeOrderPlans } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { STORE_ORDER_ROLES } from '@/lib/services/storeOrderPlan';

const privateHeaders = { 'Cache-Control': 'private, no-store' } as const;

const patchSchema = z.object({
  quantity: z.number().int().min(1).max(100000).optional(),
  unitCost: z
    .string()
    .regex(/^\d{1,8}(?:\.\d{1,2})?$/)
    .nullable()
    .optional(),
  note: z.string().trim().max(500).nullable().optional(),
  status: z.enum(['PLANNED', 'CANCELLED']).optional(),
});

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, ctx: Ctx) {
  try {
    await requireAuth(request, [...STORE_ORDER_ROLES]);
    await requireCsrf(request);
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'ID yanlışdır.' }, { status: 400 });
    }
    const input = patchSchema.parse(await request.json());

    const [current] = await db
      .select()
      .from(storeOrderPlans)
      .where(eq(storeOrderPlans.id, id))
      .limit(1);
    if (!current) {
      return NextResponse.json({ error: 'Sətir tapılmadı.' }, { status: 404 });
    }
    if (current.status === 'RECEIVED') {
      return NextResponse.json(
        { error: 'Qəbul olunmuş sətir dəyişdirilə bilməz.' },
        { status: 409 },
      );
    }

    const [row] = await db
      .update(storeOrderPlans)
      .set({
        ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
        ...(input.unitCost !== undefined
          ? { unitCost: input.unitCost }
          : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(storeOrderPlans.id, id))
      .returning();

    return NextResponse.json({ item: row }, { headers: privateHeaders });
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
    logger.error('[store-orders] PATCH error:', error);
    return NextResponse.json({ error: 'Yenilənmə alınmadı.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, ctx: Ctx) {
  try {
    await requireAuth(request, [...STORE_ORDER_ROLES]);
    await requireCsrf(request);
    const { id } = await ctx.params;
    if (!z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'ID yanlışdır.' }, { status: 400 });
    }

    const [current] = await db
      .select({ id: storeOrderPlans.id, status: storeOrderPlans.status })
      .from(storeOrderPlans)
      .where(eq(storeOrderPlans.id, id))
      .limit(1);
    if (!current) {
      return NextResponse.json({ error: 'Sətir tapılmadı.' }, { status: 404 });
    }
    if (current.status === 'RECEIVED') {
      return NextResponse.json(
        { error: 'Qəbul olunmuş sətir silinə bilməz — stok artıq artırılıb.' },
        { status: 409 },
      );
    }

    await db.delete(storeOrderPlans).where(eq(storeOrderPlans.id, id));
    revalidateTag('catalog', { expire: 0 });
    return NextResponse.json({ success: true }, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[store-orders] DELETE error:', error);
    return NextResponse.json({ error: 'Silinmə alınmadı.' }, { status: 500 });
  }
}
