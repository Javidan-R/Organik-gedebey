import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { courierOrder } from '@/lib/commerce/customer-order';
import { customerOrder } from '@/lib/commerce/customer-order';
// src/app/api/orders/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import {
  orders,
  orderItems,
  inventoryLogs,
  notifications,
  financeLedger,
  pickupSlots,
  adminLogs,
} from '@/lib/db/schema';
import { eq, and, desc, sql } from 'drizzle-orm'; // ✅ sql import edildi
import { requireAuth, optionalAuth, AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { requireCsrf } from '@/lib/csrf';
import { CommerceError } from '@/lib/commerce/errors';

// ─── GET: Sifarişi gətir ───────────────────────────────────────────────────
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const { user } = await optionalAuth(req);
    if (!user) return NextResponse.json({ error: 'Giriş tələb olunur' }, { status: 401 });
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Sifariş nömrəsi düzgün deyil' }, { status: 400 });
    const isAdmin = ['ADMIN', 'SUPERADMIN', 'MANAGER'].includes(user.role);
    const isCourier = user.role === 'COURIER';
    if (isAdmin || isCourier) await assertManagedPermission(user.role, isCourier ? 'orders:read:assigned' : 'orders:read');
    const scope = isAdmin ? undefined : isCourier ? eq(orders.courierId, user.id) : eq(orders.userId, user.id);
    const order = await db.query.orders.findFirst({
      where: and(eq(orders.id, id), scope),
      with: {
        user: { columns: { id: true, firstName: true, lastName: true, email: !isCourier } },
        items: {
          with: {
            product: { with: { images: { columns: { url: true, displayOrder: true } } } },
            variant: true,
            basket: { with: { media: { columns: { url: true, displayOrder: true } } } },
          },
        },
        pickupSlot: true, // ✅ İndi işləyir, çünki relations təyin olunub
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Sifariş tapılmadı' }, { status: 404 });
    }

    // Admin panel üçün əlavə kontekst: status tarixçəsi + müştərinin ümumi statistikası.
    let history: (typeof adminLogs.$inferSelect)[] = [];
    let customerStats: { totalOrders: number; deliveredOrders: number; totalSpent: string } | null = null;
    if (isAdmin) {
      const [logs, stats] = await Promise.all([
        db.query.adminLogs.findMany({
          where: and(eq(adminLogs.entityType, 'ORDER'), eq(adminLogs.entityId, id)),
          with: { user: { columns: { id: true, firstName: true, lastName: true } } },
          orderBy: [desc(adminLogs.createdAt)],
          limit: 50,
        }),
        order.userId
          ? db.select({
              totalOrders: sql<number>`count(*)`,
              deliveredOrders: sql<number>`count(*) filter (where ${orders.status} = 'DELIVERED')`,
              totalSpent: sql<string>`coalesce(sum(case when ${orders.paymentStatus} = 'PAID' then ${orders.total}::numeric else 0 end), 0)`,
            }).from(orders).where(eq(orders.userId, order.userId))
          : Promise.resolve([]),
      ]);
      history = logs;
      const row = stats[0];
      if (row) {
        customerStats = {
          totalOrders: Number(row.totalOrders),
          deliveredOrders: Number(row.deliveredOrders),
          totalSpent: Number(row.totalSpent).toFixed(2),
        };
      }
    }

    return NextResponse.json(
      { order: isAdmin ? { ...order, history, customerStats } : isCourier ? courierOrder(order) : customerOrder(order) },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[orders/[id]] GET error:', { error });
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

// ─── DELETE: Sifarişi sil (yalnız ADMIN) ─────────────────────────────────
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Yalnız ADMIN sifarişi silə bilər
    await requireAuth(req, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(req);
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Sifariş nömrəsi düzgün deyil' }, { status: 400 });

    // Transaction ilə asılı cədvəlləri də sil
    await db.transaction(async (tx) => {
      const existing = await tx.select({ status: orders.status, pickupSlotId: orders.pickupSlotId, pickupStatus: orders.pickupStatus }).from(orders).where(eq(orders.id, id)).for('update');
      if (!existing.length) throw new CommerceError('Sifariş tapılmadı', 404);
      if (!['PENDING', 'CANCELLED'].includes(existing[0].status)) {
        throw new CommerceError('Aktiv və tamamlanmış sifarişi silmək olmaz; status axınından istifadə edin', 409);
      }
      const ledger = await tx.select({ id: financeLedger.id }).from(financeLedger)
        .where(and(eq(financeLedger.refId, id), eq(financeLedger.refKind, 'order'))).limit(1);
      const inventory = await tx.select({ id: inventoryLogs.id }).from(inventoryLogs)
        .where(and(eq(inventoryLogs.refId, id), eq(inventoryLogs.refType, 'ORDER'))).limit(1);
      if (ledger.length || inventory.length) {
        throw new CommerceError('Maliyyə və ya stok tarixçəsi olan sifariş silinə bilməz', 409);
      }
      // 1. Sifariş maddələrini sil
      await tx.delete(orderItems).where(eq(orderItems.orderId, id));

      await tx.delete(notifications).where(and(eq(notifications.refId, id), eq(notifications.refType, 'ORDER')));

      // 5. Sifarişə bağlı pickup slotunu yenilə (booked azalt)
      const [order] = existing;

      if (order?.pickupSlotId && !['COLLECTED', 'EXPIRED', 'CANCELLED'].includes(order.pickupStatus ?? '')) {
        await tx
          .update(pickupSlots)
          .set({
            booked: sql`GREATEST(${pickupSlots.booked} - 1, 0)`,
            status: sql`CASE WHEN ${pickupSlots.status} = 'CLOSED' THEN 'CLOSED'::pickup_slot_status ELSE 'AVAILABLE'::pickup_slot_status END`,
            updatedAt: new Date(),
          })
          .where(eq(pickupSlots.id, order.pickupSlotId));
      }

      // 6. Sifarişi sil
      await tx.delete(orders).where(eq(orders.id, id));
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof CommerceError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[orders/[id]] DELETE error:', { error });
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}
