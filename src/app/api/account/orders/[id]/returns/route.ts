import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { orders, orderItems, orderReturns } from '@/lib/db/schema';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import {
  createReturnSchema,
  isReturnWindowOpen,
  pendingReturnQty,
  completedReturnQty,
} from '@/lib/commerce/returns';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';

const headers = { 'Cache-Control': 'private, no-store' };

/**
 * POST /api/account/orders/[id]/returns
 * Müştəri çatdırılmış sifarişin ayrı-ayrı sətirlərini 2 saatlıq
 * pəncərə daxilində qaytara bilər. Transaction + order kilidi ilə
 * eyni sətir üçün ikiqat sorğu miqdarı yarana bilməz.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(request);
  const { allowed, retryAfterSec } = checkRateLimit('account:order-return', ip, 10, 60 * 60 * 1000);
  if (!allowed) {
    const { body, status, headers: rl } = rateLimitResponse('Çox sayda cəhd. Bir saat sonra yenidən cəhd edin.', retryAfterSec);
    return NextResponse.json(body, { status, headers: { ...headers, ...rl } });
  }

  try {
    const { user } = await requireCustomerAuth(request);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Sifariş tapılmadı' }, { status: 404, headers });
    }

    const parsed = createReturnSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return NextResponse.json({ error: issue?.message ?? 'Sorğu məlumatları düzgün deyil' }, { status: 400, headers });
    }

    const created = await db.transaction(async (tx) => {
      const [order] = await tx
        .select({ id: orders.id, status: orders.status, deliveredAt: orders.deliveredAt, createdAt: orders.createdAt, orderNumber: orders.orderNumber })
        .from(orders)
        .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
        .for('update')
        .limit(1);
      if (!order) return { error: 'Sifariş tapılmadı', status: 404 } as const;
      if (order.status !== 'DELIVERED') {
        return { error: 'Yalnız çatdırılmış sifarişlər qaytarıla bilər', status: 400 } as const;
      }
      if (!isReturnWindowOpen(order)) {
        return { error: 'Geri qaytarma müddəti bitib — çatdırılmadan sonra 2 saat keçib', status: 400 } as const;
      }

      const itemIds = parsed.data.items.map(item => item.orderItemId);
      const lines = await tx.select().from(orderItems).where(and(eq(orderItems.orderId, order.id), inArray(orderItems.id, itemIds)));
      const lineMap = new Map(lines.map(line => [line.id, line]));
      const existing = await tx.select().from(orderReturns).where(and(eq(orderReturns.orderId, order.id), inArray(orderReturns.orderItemId, itemIds)));

      const seen = new Set<string>();
      const rows = [];
      for (const request of parsed.data.items) {
        if (seen.has(request.orderItemId)) {
          return { error: 'Eyni məhsul üçün bir neçə sətir göndərmək olmaz', status: 400 } as const;
        }
        seen.add(request.orderItemId);
        const line = lineMap.get(request.orderItemId);
        if (!line) return { error: 'Sifarişdə belə sətir yoxdur', status: 400 } as const;

        const used = pendingReturnQty(existing, line.id) + completedReturnQty(existing, line.id);
        const remaining = line.qty - used;
        if (request.qty > remaining) {
          return {
            error: `${line.productName}: yalnız ${Math.max(0, remaining)} ədəd qaytarıla bilər`,
            status: 400,
          } as const;
        }
        rows.push({
          orderId: order.id,
          orderItemId: line.id,
          userId: user.id,
          qty: request.qty,
          reason: request.reason,
          refundAmount: (Number(line.priceAtOrder) * request.qty).toFixed(2),
        });
      }

      const inserted = await tx.insert(orderReturns).values(rows).returning({ id: orderReturns.id });
      return { returns: inserted, orderNumber: order.orderNumber } as const;
    });

    if ('error' in created) {
      return NextResponse.json({ error: created.error }, { status: created.status, headers });
    }
    return NextResponse.json({ success: true, count: created.returns.length, orderNumber: created.orderNumber }, { status: 201, headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    return NextResponse.json({ error: 'Qaytarma sorğusu yaradılmadı. Yenidən cəhd edin.' }, { status: 503, headers });
  }
}
