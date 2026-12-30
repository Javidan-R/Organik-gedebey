import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { inventoryLogs, orderItems, orderReturns, orders, productVariants, users, bonusTransactions } from '@/lib/db/schema';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { adminReturnActionSchema, RETURN_STATUSES, type ReturnStatus } from '@/lib/commerce/returns';
import { and, eq, sql } from 'drizzle-orm';
import { moneyMinor } from '@/lib/commerce/cash-breakdown';
import { proportionalReward } from '@/lib/commerce/bonus';
import { computePointsFromOrderTotal } from '@/lib/loyalty';
import { z } from 'zod';

const headers = { 'Cache-Control': 'private, no-store' };

/** REQUESTED → APPROVED/REJECTED/CANCELLED/COMPLETED; APPROVED → COMPLETED/REJECTED/CANCELLED */
const TRANSITIONS: Record<string, ReturnStatus[]> = {
  REQUESTED: ['APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED'],
  APPROVED: ['COMPLETED', 'REJECTED', 'CANCELLED'],
};

const ACTION_TO_STATUS = { APPROVE: 'APPROVED', REJECT: 'REJECTED', COMPLETE: 'COMPLETED', CANCEL: 'CANCELLED' } as const;

/**
 * PATCH /api/admin/returns/[id]
 * Qaytarma sorğusunu idarə edir. COMPLETED keçidində məhsul variantı
 * inventara qaytarılır (FOR UPDATE kilidi + inventory_logs RETURN).
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    await requireCsrf(request);

    const { id } = await params;
    if (!z.uuid().safeParse(id).success) {
      return NextResponse.json({ error: 'Sorğu tapılmadı' }, { status: 404, headers });
    }
    const parsed = adminReturnActionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Əməliyyat düzgün deyil' }, { status: 400, headers });
    }
    const target = ACTION_TO_STATUS[parsed.data.action];
    const note = parsed.data.note?.trim() || null;

    const result = await db.transaction(async (tx) => {
      const [row] = await tx.select().from(orderReturns).where(eq(orderReturns.id, id)).for('update').limit(1);
      if (!row) return { error: 'Sorğu tapılmadı', status: 404 } as const;
      if (!(RETURN_STATUSES as readonly string[]).includes(row.status)) {
        return { error: 'Sorğunun statusu tanınmır', status: 409 } as const;
      }
      const allowed = TRANSITIONS[row.status];
      if (!allowed?.includes(target)) {
        return { error: `Bu statusdan "${target}" keçidi mümkün deyil`, status: 409 } as const;
      }

      let restocked = false;
      if (target === 'COMPLETED') {
        const [item] = await tx.select().from(orderItems).where(eq(orderItems.id, row.orderItemId)).limit(1);
        const [order] = await tx.select({ orderNumber: orders.orderNumber, total: orders.total, userId: orders.userId, status: orders.status }).from(orders).where(eq(orders.id, row.orderId)).for('update').limit(1);
        if (!order || order.status !== 'DELIVERED') return { error: 'Sifariş artıq qaytarılıb və ya tamamlanmayıb', status: 409 } as const;
        if (order.userId && row.refundAmount && Number(order.total) > 0) {
          const [previous] = await tx.select({ total: sql<string>`coalesce(sum(${orderReturns.refundAmount}), 0)::text` }).from(orderReturns).where(and(eq(orderReturns.orderId, row.orderId), eq(orderReturns.status, 'COMPLETED')));
          const ledger = await tx.select().from(bonusTransactions).where(eq(bonusTransactions.orderId, row.orderId));
          const earned = ledger.find(entry => entry.kind === 'EARN');
          const priorRefund = Number(moneyMinor(previous?.total ?? '0'));
          const cumulative = priorRefund + Number(moneyMinor(row.refundAmount));
          const total = Number(moneyMinor(order.total));
          if (earned) {
            const claw = proportionalReward(earned.amount, cumulative, total) - proportionalReward(earned.amount, priorRefund, total);
            const originalPoints = computePointsFromOrderTotal(Number(order.total));
            const points = proportionalReward(originalPoints, cumulative, total) - proportionalReward(originalPoints, priorRefund, total);
            if (claw || points) {
              const [profile] = await tx.update(users).set({ bonusBalance: sql`${users.bonusBalance} - ${claw}`, loyaltyPoints: sql`coalesce(${users.loyaltyPoints}, 0) - ${points}` }).where(eq(users.id, order.userId)).returning({ balance: users.bonusBalance });
              if (profile) await tx.insert(bonusTransactions).values({ userId: order.userId, orderId: row.orderId, kind: 'CLAWBACK', amount: -claw, pointsSpent: points, balanceAfter: profile.balance, note: `Məhsul qaytarması — ${points} xal geri alındı` });
            }
          }
        }
        // Yalnız məhsul sətirləri inventara qayıdır; səbət sətirləri stokda deyil.
        if (item?.productId && item.variantId) {
          const [variant] = await tx
            .select({ id: productVariants.id, stock: productVariants.stock, productId: productVariants.productId, unit: productVariants.unit, cost: productVariants.costPrice })
            .from(productVariants)
            .where(and(eq(productVariants.id, item.variantId), eq(productVariants.productId, item.productId)))
            .for('update')
            .limit(1);
          if (variant) {
            const qtyBefore = variant.stock;
            const qtyAfter = qtyBefore + row.qty;
            await tx.update(productVariants).set({ stock: qtyAfter }).where(eq(productVariants.id, variant.id));
            await tx.insert(inventoryLogs).values({
              productId: item.productId,
              variantId: item.variantId,
              type: 'RETURN',
              qtyChange: row.qty,
              qtyBefore,
              qtyAfter,
              unit: variant.unit ?? item.unit,
              refType: 'ORDER_RETURN',
              refId: row.id,
              costPerUnit: item.costAtOrder ?? variant.cost,
              notes: `Sifariş ${order?.orderNumber ?? ''} qaytarması: ${item.productName}${row.qty > 1 ? ` ×${row.qty}` : ''}`.trim(),
              createdBy: user.id,
            });
            restocked = true;
          }
        }
      }

      const [updated] = await tx
        .update(orderReturns)
        .set({
          status: target,
          adminNote: note ?? row.adminNote,
          decidedBy: user.id,
          decidedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(orderReturns.id, row.id))
        .returning();
      return { row: updated, restocked } as const;
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status, headers });
    }
    return NextResponse.json({ success: true, return: result.row, restocked: result.restocked }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    return NextResponse.json({ error: 'Qaytarma yenilənmədi' }, { status: 503, headers });
  }
}
