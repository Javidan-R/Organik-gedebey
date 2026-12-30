import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { allowedOrderTransitions, isPickupOrder, orderHasPayment, orderNeedsPayment, pickupWindowEnded } from '@/lib/commerce/order-view';
// src/app/api/orders/[id]/status/route.ts

import { PICKUP_TRANSITIONS, TERMINAL_PICKUP } from '@/lib/commerce/rules';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, type Transaction } from '@/lib/db';
import { logger } from '@/lib/logger';
import {
  orders,
  notifications,
  financeLedger,
  financeAccounts,
  adminLogs,
  users,
  pickupSlots,
  bonusTransactions,
} from '@/lib/db/schema';
import { asc, eq, and, sql, inArray } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { moveOrderInventory } from '@/lib/services/orderInventory';
import { CommerceError } from '@/lib/commerce/errors';
import { sendRealtimeNotification } from '@/lib/pusher/server';
import { bonusEarnQepik, BONUS_EARN_PERCENT } from '@/lib/commerce/bonus';
import { computePointsFromOrderTotal } from '@/lib/loyalty';

const updateStatusSchema = z.object({
  status: z.enum([
    'PENDING',
    'CONFIRMED',
    'PREPARING',
    'READY_FOR_DELIVERY',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
    'REFUNDED',
  ]),
  cancellationReason: z.string().trim().max(500).optional(),
  paymentReceived: z.boolean().optional(),
  refundCompleted: z.boolean().optional(),
  stockReturned: z.boolean().optional(),
  // Pickup statusu üçün əlavə (yalnız pickup sifarişləri üçün)
  pickupStatus: z.enum([
    'PENDING',
    'PREPARING',
    'READY',
    'COLLECTED',
    'EXPIRED',
    'CANCELLED',
  ]).optional(),
});

async function getOrCreateAccount(
  tx: Transaction,
  type: typeof financeAccounts.$inferSelect.type,
  name: string
): Promise<string> {
  await tx.execute(sql`select pg_advisory_xact_lock(4, hashtext(${type}))`);
  const [existing] = await tx
    .select({ id: financeAccounts.id })
    .from(financeAccounts)
    .where(and(eq(financeAccounts.type, type), eq(financeAccounts.currency, 'AZN')))
    .orderBy(asc(financeAccounts.createdAt), asc(financeAccounts.id))
    .limit(1)
    .for('share');

  if (existing) return existing.id;

  const [created] = await tx
    .insert(financeAccounts)
    .values({ name, type, currency: 'AZN' })
    .returning({ id: financeAccounts.id });

  if (!created) throw new Error('Maliyyə hesabı yaradıla bilmədi');
  return created.id;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { user } = await requireAuth(req, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await requireCsrf(req);
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Sifariş nömrəsi düzgün deyil' }, { status: 400 });

    const body = await req.json().catch(() => null);
    const parsed = updateStatusSchema.parse(body);
    await assertManagedPermission(user.role, parsed.status === 'CANCELLED' ? 'orders:cancel' : 'orders:update-status');
    let newStatus = parsed.status;
    let cancellationReason = parsed.cancellationReason;
    const newPickupStatus = parsed.pickupStatus;

    // Fetch order with items
    const order = await db.query.orders.findFirst({
      where: eq(orders.id, id),
      columns: {
        id: true,
        orderNumber: true,
        status: true,
        userId: true,
        total: true,
        paymentMethod: true,
        paymentStatus: true,
        customerName: true,
        pickupStatus: true,
        pickupSlotId: true,
        pickupDate: true,
        pickupTimeSlot: true,
        deliveryAddressText: true,
        pickupTime: true,
      },
      with: {
        items: {
          columns: {
            id: true,
            basketId: true,
            basketVariantId: true,
            productId: true,
            variantId: true,
            qty: true,
            unit: true,
            priceAtOrder: true,
            productName: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Sifariş tapılmadı' }, { status: 404 });
    }

    if (newPickupStatus) {
      const linkedStatus: Record<string, string> = { PREPARING: 'PREPARING', READY: 'READY_FOR_DELIVERY', COLLECTED: 'DELIVERED', EXPIRED: 'CANCELLED', CANCELLED: 'CANCELLED' };
      const linked = linkedStatus[newPickupStatus];
      if (linked && newStatus === order.status) newStatus = linked as typeof newStatus;
      else if (linked && newStatus !== linked) return NextResponse.json({ error: 'Götürmə və sifariş statusları uyğun deyil' }, { status: 400 });
      if (newPickupStatus === 'EXPIRED') cancellationReason ||= 'Götürmə müddəti bitdi';
    }
    const currentStatus = order.status;

    if (currentStatus === newStatus && (!newPickupStatus || order.pickupStatus === newPickupStatus)) {
      return NextResponse.json({ success: true, order });
    }

    // ─── Status keçidləri ────────────────────────────────────
    const pickup = isPickupOrder(order);
    const allowed = allowedOrderTransitions(currentStatus, pickup);
    if (currentStatus !== newStatus && !allowed.includes(newStatus)) {
      return NextResponse.json(
        {
          error: `Status keçidi mümkün deyil (${currentStatus} -> ${newStatus})`,
          allowedTransitions: allowed,
        },
        { status: 400 }
      );
    }

    if (newPickupStatus) {
      if (!order.pickupSlotId || !(PICKUP_TRANSITIONS[order.pickupStatus ?? 'PENDING'] ?? []).includes(newPickupStatus)) {
        return NextResponse.json({ error: 'Götürmə statusu keçidi mümkün deyil' }, { status: 400 });
      }
      if (newPickupStatus === 'COLLECTED' && newStatus !== 'DELIVERED') {
        return NextResponse.json({ error: 'Götürülmüş sifariş tamamlanmış olmalıdır' }, { status: 400 });
      }
    }

    if (newStatus === 'DELIVERED' && orderNeedsPayment(order) && parsed.paymentReceived !== true) {
      return NextResponse.json({ error: 'Təhvildən əvvəl ödənişin alındığını təsdiqləyin' }, { status: 409 });
    }
    if (newPickupStatus === 'EXPIRED' && !pickupWindowEnded(order)) {
      return NextResponse.json({ error: 'Təhvil vaxtı hələ bitməyib' }, { status: 409 });
    }
    if (newStatus === 'CANCELLED' && currentStatus === 'OUT_FOR_DELIVERY' && parsed.stockReturned !== true) {
      return NextResponse.json({ error: 'Məhsulların mağazaya qaytarıldığını təsdiqləyin' }, { status: 409 });
    }
    if (newStatus === 'REFUNDED' && !orderHasPayment(order)) {
      return NextResponse.json({ error: 'Bu sifariş üzrə geri qaytarılacaq ödəniş yoxdur' }, { status: 409 });
    }
    if ((newStatus === 'REFUNDED' || (newStatus === 'CANCELLED' && orderHasPayment(order))) && parsed.refundCompleted !== true) {
      return NextResponse.json({ error: 'Məbləğin müştəriyə qaytarıldığını təsdiqləyin' }, { status: 409 });
    }

    // Cancellation validation
    if (newStatus === 'CANCELLED') {
      if (!cancellationReason || cancellationReason.trim().length === 0) {
        return NextResponse.json(
          { error: 'Ləğv səbəbi tələb olunur' },
          { status: 400 }
        );
      }
      // Cancellation reason length validation
      if (cancellationReason.length > 500) {
        return NextResponse.json(
          { error: 'Ləğv səbəbi çox uzundur (maksimum 500 simvol)' },
          { status: 400 }
        );
      }
    }

    // Refund validation
    if (newStatus === 'REFUNDED') {
      if (!cancellationReason || cancellationReason.trim().length === 0) {
        return NextResponse.json(
          { error: 'Geri qaytarma səbəbi tələb olunur' },
          { status: 400 }
        );
      }
    }


    const committedNotices: (typeof notifications.$inferSelect)[] = [];
    try {
      await db.transaction(async (tx) => {
        // ─── Order statusu yenilə ──────────────────────────
        const updateData: Partial<typeof orders.$inferInsert> = {
          status: newStatus,
          updatedAt: new Date(),
        };

        if (newStatus === 'CANCELLED') {
          updateData.cancellationReason = cancellationReason;
          updateData.cancelledAt = new Date();
        }
        if (newStatus === 'REFUNDED') updateData.cancellationReason = cancellationReason;
        if (newStatus === 'CONFIRMED') updateData.confirmedAt = new Date();
        if (newStatus === 'PREPARING') updateData.preparingAt = new Date();
        if (newStatus === 'READY_FOR_DELIVERY') updateData.readyAt = new Date();
        if (newStatus === 'OUT_FOR_DELIVERY') updateData.outForDeliveryAt = new Date();
        if (newStatus === 'DELIVERED') updateData.deliveredAt = new Date();

        const terminalPickup = TERMINAL_PICKUP;
        const effectivePickup = newPickupStatus === 'EXPIRED' ? 'EXPIRED' : newStatus === 'CANCELLED' ? 'CANCELLED'
          : pickup && newStatus === 'DELIVERED' ? 'COLLECTED'
          : pickup && newStatus === 'PREPARING' ? 'PREPARING'
          : pickup && newStatus === 'READY_FOR_DELIVERY' ? 'READY' : newPickupStatus;
        if (effectivePickup && pickup) {
          if (order.pickupStatus && terminalPickup.includes(order.pickupStatus) && effectivePickup !== order.pickupStatus) {
            throw new Error('Götürmə statusu artıq dəyişdirilib');
          }
          updateData.pickupStatus = effectivePickup;
        }

        const [updatedOrder] = await tx
          .update(orders)
          .set(updateData)
          .where(and(eq(orders.id, id), eq(orders.status, currentStatus), eq(orders.paymentStatus, order.paymentStatus), order.pickupStatus ? eq(orders.pickupStatus, order.pickupStatus) : sql`${orders.pickupStatus} IS NULL`))
          .returning({ id: orders.id });

        if (!updatedOrder) {
          throw new Error('Sifariş artıq dəyişdirilib – səhifəni yeniləyin');
        }

        // Acquire the order row before touching its pickup slot, consistently with deletion.
        if (effectivePickup && pickup) {
          if (order.pickupSlotId && terminalPickup.includes(effectivePickup) && !terminalPickup.includes(order.pickupStatus ?? '')) {
            await tx.update(pickupSlots).set({
              booked: sql`GREATEST(${pickupSlots.booked} - 1, 0)`,
              status: sql`CASE WHEN ${pickupSlots.status} = 'CLOSED' THEN 'CLOSED'::pickup_slot_status ELSE 'AVAILABLE'::pickup_slot_status END`,
              updatedAt: new Date(),
            }).where(eq(pickupSlots.id, order.pickupSlotId));
          }
        }

        const stockContext = { orderId: id, orderNumber: order.orderNumber, actorId: user.id };
        if (newStatus === 'CONFIRMED' && currentStatus !== newStatus) {
          await moveOrderInventory(tx, order.items, { ...stockContext, direction: 'sale' });
        }

        // A fulfillment action records income only after the operator confirms receipt.
        if (newStatus === 'DELIVERED' && currentStatus !== newStatus) {
          const previousIncome = await tx.select({ id: financeLedger.id }).from(financeLedger)
            .where(and(eq(financeLedger.refId, id), eq(financeLedger.refKind, 'order'), eq(financeLedger.type, 'in'))).limit(1);
          if (!previousIncome.length && Number(order.total) > 0) {
            const accountType = order.paymentMethod === 'CARD' ? 'pos' : order.paymentMethod === 'BANK_TRANSFER' ? 'bank' : 'cash';
            const accountId = await getOrCreateAccount(tx, accountType, accountType === 'cash' ? 'Nağd Kassa' : 'Ödəniş Hesabı');
            await tx.insert(financeLedger).values({ date: new Date(), accountId, type: 'in', amount: order.total,
              refKind: 'order', refId: id, memo: `Sifariş #${order.orderNumber}`, createdAt: new Date() });
          }
          if (order.paymentStatus === 'UNPAID') {
            await tx.update(orders).set({ paymentStatus: 'PAID' }).where(eq(orders.id, id));
          }

          /* Bonus + xal: təhvil olunmuş sifarişin 5%-i bonus balansına,
             xal ise loyaltyPoints-ə yazılır. EARN jurnalı ilə
             idempotentdir — statusun geri qaytarılıb yenidən
             DELIVERED olması bonusu ikiqat yazmır. */
          if (order.userId) {
            const earn = bonusEarnQepik(Number(order.total));
            const points = computePointsFromOrderTotal(Number(order.total));
            const [existingEarn] = await tx
              .select({ id: bonusTransactions.id })
              .from(bonusTransactions)
              .where(and(eq(bonusTransactions.orderId, id), eq(bonusTransactions.kind, 'EARN')))
              .limit(1);
            if (!existingEarn && (earn > 0 || points > 0)) {
              const [profile] = await tx
                .update(users)
                .set({
                  bonusBalance: sql`${users.bonusBalance} + ${earn}`,
                  loyaltyPoints: sql`${users.loyaltyPoints} + ${points}`,
                })
                .where(eq(users.id, order.userId))
                .returning({ bonusBalance: users.bonusBalance });
              if (earn > 0) {
                await tx.insert(bonusTransactions).values({
                  userId: order.userId,
                  orderId: id,
                  kind: 'EARN',
                  amount: earn,
                  balanceAfter: profile?.bonusBalance ?? earn,
                  note: `Sifariş #${order.orderNumber} — ${BONUS_EARN_PERCENT}% bonus`,
                });
              }
            }
          }
        }

        if (
          (newStatus === 'CANCELLED' &&
          ['CONFIRMED', 'PREPARING', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY'].includes(currentStatus)) ||
          (newStatus === 'REFUNDED' && currentStatus === 'DELIVERED' && parsed.stockReturned === true)
        ) {
          await moveOrderInventory(tx, order.items, { ...stockContext, direction: 'return' });
        }

        if (newStatus === 'CANCELLED' || newStatus === 'REFUNDED') {
          const entries = await tx.select().from(financeLedger)
            .where(and(eq(financeLedger.refId, id), eq(financeLedger.refKind, 'order')));
          const balances = new Map<string, number>();
          for (const entry of entries) {
            balances.set(entry.accountId, (balances.get(entry.accountId) ?? 0) +
              Math.round(Number(entry.amount) * 100) * (entry.type === 'in' ? 1 : -1));
          }
          if ([...balances.values()].some(cents => cents > 0) && parsed.refundCompleted !== true) {
            throw new Error('Məbləğin müştəriyə qaytarıldığını təsdiqləyin');
          }
          for (const [accountId, cents] of balances) {
            if (cents > 0) await tx.insert(financeLedger).values({ date: new Date(), accountId,
              type: 'out', amount: (cents / 100).toFixed(2), refKind: 'order', refId: id,
              memo: `Sifariş #${order.orderNumber} – geri qaytarma`, createdAt: new Date() });
          }
          if (order.paymentStatus === 'PAID' || order.paymentStatus === 'PARTIALLY_REFUNDED') {
            await tx.update(orders).set({ paymentStatus: 'REFUNDED' }).where(eq(orders.id, id));
          }

          /* Bonusun geri qaytarılması: sifarişdə istifadə edilmiş bonus
             müştəriyə qaytarılır (RESTORE), qazandığı bonus isə
             clawback olunur (CLAWBACK — balans mənfiyə də gedə bilər,
             bu gələcək bonus istifadini təbii bloklayır). */
          if (newStatus === 'REFUNDED' && order.userId) {
            const ledger = await tx
              .select()
              .from(bonusTransactions)
              .where(eq(bonusTransactions.orderId, id));
            const earnTx = ledger.find(row => row.kind === 'EARN');
            const redeemTx = ledger.find(row => row.kind === 'REDEEM');
            const priorClaw = ledger.filter(row => row.kind === 'CLAWBACK').reduce((sum, row) => sum - row.amount, 0);
            const priorPoints = ledger.filter(row => row.kind === 'CLAWBACK').reduce((sum, row) => sum + (row.pointsSpent ?? 0), 0);
            const pointsReversal = earnTx ? Math.max(0, computePointsFromOrderTotal(Number(order.total)) - priorPoints) : 0;
            const restored = ledger.some(row => row.kind === 'RESTORE');
            const clawDelta = earnTx ? -Math.max(0, earnTx.amount - priorClaw) : 0;
            const restoreDelta = redeemTx && !restored ? -redeemTx.amount : 0;
            const delta = clawDelta + restoreDelta;
            if (delta !== 0 || pointsReversal > 0) {
              const [profile] = await tx
                .update(users)
                .set({ bonusBalance: sql`${users.bonusBalance} + ${delta}`, loyaltyPoints: sql`coalesce(${users.loyaltyPoints}, 0) - ${pointsReversal}` })
                .where(eq(users.id, order.userId))
                .returning({ bonusBalance: users.bonusBalance });
              const finalBalance = profile?.bonusBalance ?? 0;
              if (earnTx && (clawDelta || pointsReversal)) {
                await tx.insert(bonusTransactions).values({
                  userId: order.userId, orderId: id, kind: 'CLAWBACK',
                  amount: clawDelta, pointsSpent: pointsReversal, balanceAfter: finalBalance - restoreDelta,
                  note: `Sifariş #${order.orderNumber} — bonus geri alındı`,
                });
              }
              if (redeemTx && !restored) {
                await tx.insert(bonusTransactions).values({
                  userId: order.userId, orderId: id, kind: 'RESTORE',
                  amount: -redeemTx.amount, balanceAfter: finalBalance,
                  note: `Sifariş #${order.orderNumber} — istifadə olunmuş bonus qaytarıldı`,
                });
              }
            }
          }
        }

        // ─── Bildirişlər ──────────────────────────────────
        const customerMsgMap: Record<string, string> = {
          CONFIRMED: 'Mağaza sifarişinizi təsdiqlədi.',
          PREPARING: 'Sifarişiniz hazırlanır.',
          READY_FOR_DELIVERY: pickup ? 'Sifarişiniz mağazadan götürməyə hazırdır.' : 'Sifarişiniz yola çıxmağa hazırdır.',
          OUT_FOR_DELIVERY: 'Sifarişiniz yoldadır.',
          DELIVERED: pickup ? 'Sifarişiniz mağazadan təhvil alındı.' : 'Sifarişiniz ünvanınıza təhvil verildi.',
          CANCELLED: effectivePickup === 'EXPIRED' ? 'Mağazadan təhvil müddəti bitdi.' : `Sifarişiniz ləğv edildi. Səbəb: ${cancellationReason}`,
          REFUNDED: 'Sifarişiniz üzrə geri ödəniş qeydə alındı.',
        };
        const customerMessage = customerMsgMap[newStatus];
        if (order.userId && customerMessage) {
          committedNotices.push(...await tx.insert(notifications).values({
            userId: order.userId,
            type: 'ORDER_STATUS_CHANGED',
            title: `Sifariş #${order.orderNumber}`,
            message: customerMessage,
            refType: 'ORDER',
            refId: id,
            channel: 'APP',
          }).returning());
        }

        if (order.userId && newStatus === 'DELIVERED' && currentStatus !== newStatus &&
            order.paymentStatus === 'UNPAID' && Number(order.total) > 0) {
          committedNotices.push(...await tx.insert(notifications).values({
            userId: order.userId,
            type: 'PAYMENT_RECEIVED',
            title: `Ödəniş təsdiqləndi · #${order.orderNumber}`,
            message: `${order.total} AZN ödəniş mağaza tərəfindən qəbul edilib.`,
            refType: 'ORDER',
            refId: id,
            channel: 'APP',
          }).returning());
        }

        await tx.insert(adminLogs).values({
          userId: user.id,
          action: 'ORDER_STATUS_CHANGED',
          entityType: 'ORDER',
          entityId: id,
          details: {
            previousStatus: currentStatus,
            status: newStatus,
            pickupStatus: effectivePickup ?? null,
            reason: cancellationReason ?? null,
            paymentReceived: parsed.paymentReceived === true,
            refundCompleted: parsed.refundCompleted === true,
            stockReturned: parsed.stockReturned === true,
          },
        });

        // Admin bildirişləri (yalnız status dəyişdikdə)
        if (currentStatus !== newStatus) {
          const admins = await tx
            .select({ id: users.id })
            .from(users)
            .where(inArray(users.role, ['ADMIN', 'SUPERADMIN', 'MANAGER']));

          if (admins.length > 0) {
            const adminMsg = `Sifariş #${order.orderNumber} statusu dəyişdi: ${currentStatus} → ${newStatus}`;
            const adminNotifications = admins.map((a) => ({
              userId: a.id,
              type: 'ORDER_STATUS_CHANGED' as const,
              title: 'Status yeniləndi',
              message: adminMsg,
              refType: 'ORDER' as const,
              refId: id,
              channel: 'APP' as const,
              isRead: false,
              createdAt: new Date(),
            }));
            committedNotices.push(...await tx.insert(notifications).values(adminNotifications).returning());
          }
        }
      });
    } catch (txError) {
      if (txError instanceof Error && txError.message.includes('artıq dəyişdirilib')) {
        const refreshed = await db.query.orders.findFirst({
          where: eq(orders.id, id),
          columns: { status: true },
        });

        if (refreshed && refreshed.status === newStatus) {
          return NextResponse.json({ success: true, order: null });
        }

        return NextResponse.json(
          { error: 'Sifariş artıq dəyişdirilib – səhifəni yeniləyin' },
          { status: 409 }
        );
      }
      throw txError;
    }

    await Promise.allSettled(committedNotices.map(notice => sendRealtimeNotification(notice.userId, {
      type: notice.type, title: notice.title, message: notice.message,
      refId: notice.refId ?? undefined, refType: notice.refType ?? undefined,
    })));

    const refreshedOrder = await db.query.orders.findFirst({
      where: eq(orders.id, id),
      with: {
        user: { columns: { id: true, firstName: true, lastName: true, email: true } },
        items: {
          with: {
            product: true,
            variant: true,
          },
        },
        pickupSlot: true,
      },
    });

    return NextResponse.json({
      success: true,
      order: refreshedOrder,
    });
  } catch (error) {
    if (error instanceof AuthError || error instanceof CommerceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Yanlış sorğu formatı', details: error.issues },
        { status: 400 }
      );
    }
    if (
      error instanceof Error &&
      (error.message.includes('kifayət deyil') || error.message.includes('stok') || error.message.includes('qaytarıldığını təsdiqləyin'))
    ) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    logger.error('[orders/[id]/status] PATCH error:', { error });
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}
