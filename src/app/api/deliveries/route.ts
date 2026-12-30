import { creditOrderRewards } from '@/lib/services/orderRewards';
import { assertManagedPermission } from '@/lib/auth/role-policy-server';
// app/api/deliveries/route.ts
import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

import { eq, desc, and, sql } from 'drizzle-orm'
import { z } from 'zod'
import { deliveries, orders, users } from '@/lib/db/schema'
import { requireAuth, AuthError } from "@/lib/auth"
import { requireCsrf } from '@/lib/csrf'
import { logger } from '@/lib/logger'
import { parsePaginationParams } from '@/lib/validation'

const DELIVERY_STATUSES = ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'RETURNED'] as const

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, ["ADMIN", "MANAGER", "SUPERADMIN", "COURIER"])

    await assertManagedPermission(session.user.role, 'delivery:read');
    const { searchParams } = new URL(request.url)
    const { page, limit } = parsePaginationParams(searchParams)
    const status = searchParams.get("status")
    const courierId = searchParams.get("courierId")

    if (courierId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courierId)) {
      return NextResponse.json({ error: 'Kuryer identifikatoru düzgün deyil' }, { status: 400 })
    }

    // Build query
    const conditions = []

    if (status && status !== "all") {
      if (!DELIVERY_STATUSES.includes(status as (typeof DELIVERY_STATUSES)[number])) {
        return NextResponse.json({ error: 'Status düzgün deyil' }, { status: 400 })
      }
      conditions.push(eq(deliveries.status, status as (typeof DELIVERY_STATUSES)[number]))
    }

    if (courierId) {
      conditions.push(eq(deliveries.courierId, courierId))
    }

    // For couriers, only show their deliveries
    if (session.user.role === "COURIER") {
      conditions.push(eq(deliveries.courierId, session.user.id))
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined
    const offset = (page - 1) * limit

    const [rows, [countRow]] = await Promise.all([
      db
        .select({
          delivery: deliveries,
          order: {
            id: orders.id,
            orderNumber: orders.orderNumber,
            customerName: orders.customerName,
            customerPhone: orders.customerPhone,
            deliveryAddressText: orders.deliveryAddressText,
            total: orders.total,
            status: orders.status,
          },
          courier: {
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            phone: users.phone,
          },
        })
        .from(deliveries)
        .leftJoin(orders, eq(deliveries.orderId, orders.id))
        .leftJoin(users, eq(deliveries.courierId, users.id))
        .where(where)
        .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
        .limit(limit)
        .offset(offset),
      db.select({ count: sql<number>`count(*)` }).from(deliveries).where(where),
    ])

    const count = Number(countRow?.count ?? 0)
    return NextResponse.json({
      deliveries: rows.map(d => ({
        ...d.delivery,
        order: d.order,
        courier: d.courier,
      })),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    logger.error("Deliveries GET error:", { error })
    return NextResponse.json(
      { error: "Çatdırılmalar yüklənərkən xəta" },
      { status: 500 }
    )
  }
}

/* Kuryer status maşını — yalnız öz çatdırılmaları, yalnız irəli keçidlər.
   Admin/menecer hər statusa keçə bilər (dəstək müdaxiləsi üçün). */
const COURIER_TRANSITIONS: Record<string, readonly string[]> = {
  ASSIGNED: ['PICKED_UP'],
  PICKED_UP: ['IN_TRANSIT'],
  IN_TRANSIT: ['DELIVERED', 'FAILED', 'RETURNED'],
  FAILED: ['PICKED_UP'], // təkrar cəhd
};
const ADMIN_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'CANCELLED'],
  IN_TRANSIT: ['DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED'],
  FAILED: ['PICKED_UP', 'RETURNED', 'CANCELLED'],
  RETURNED: [],
  DELIVERED: [],
};

const patchSchema = z.object({
  deliveryId: z.string().uuid(),
  status: z.enum(DELIVERY_STATUSES).optional(),
  courierNotes: z.string().trim().max(1000).optional(),
  failedReason: z.string().trim().max(500).optional(),
  deliveryPhotoUrl: z.string().trim().max(500).regex(/^(https?:\/\/|\/)/, 'Foto URL düzgün deyil').optional(),
  customerSignatureUrl: z.string().trim().max(500).regex(/^(https?:\/\/|\/)/, 'İmza URL düzgün deyil').optional(),
}).refine(d => d.status !== undefined || d.courierNotes !== undefined || d.deliveryPhotoUrl !== undefined || d.customerSignatureUrl !== undefined || d.failedReason !== undefined,
  { message: 'Ən azı bir sahə göndərin' });

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireAuth(request, ["ADMIN", "MANAGER", "SUPERADMIN", "COURIER"])
    await requireCsrf(request)

    const parsed = patchSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Validasiya xətası' }, { status: 400 })
    }
    const { deliveryId, ...fields } = parsed.data
    if (fields.status !== undefined) await assertManagedPermission(session.user.role, 'delivery:update-status');
    if (Object.keys(fields).some(key => key !== 'status')) await assertManagedPermission(session.user.role, 'delivery:note');
    const isCourier = session.user.role === 'COURIER'

    const existing = await db.query.deliveries.findFirst({
      where: eq(deliveries.id, deliveryId),
      columns: { id: true, orderId: true, courierId: true, status: true, reattemptCount: true },
    })
    if (!existing) return NextResponse.json({ error: 'Çatdırılma tapılmadı' }, { status: 404 })
    if (isCourier && existing.courierId !== session.user.id) {
      return NextResponse.json({ error: 'Bu çatdırılma sizə təyin olunmayıb' }, { status: 403 })
    }

    const transitions = isCourier ? COURIER_TRANSITIONS : ADMIN_TRANSITIONS
    const nextStatus = fields.status
    if (nextStatus && nextStatus !== existing.status) {
      const allowed = transitions[existing.status] ?? []
      if (!allowed.includes(nextStatus)) {
        return NextResponse.json({
          error: `Status keçidi mümkün deyil: ${existing.status} → ${nextStatus}`,
        }, { status: 409 })
      }
    }
    if (fields.failedReason !== undefined && nextStatus !== 'FAILED' && nextStatus !== undefined) {
      return NextResponse.json({ error: 'Səbəb yalnız FAILED statusu üçün yazıla bilər' }, { status: 400 })
    }

    const updated = await db.transaction(async tx => {
    const [updated] = await tx.update(deliveries).set({
      ...(nextStatus ? { status: nextStatus } : {}),
      ...(fields.courierNotes !== undefined ? { courierNotes: fields.courierNotes || null } : {}),
      ...(fields.failedReason !== undefined ? { failedReason: fields.failedReason || null } : {}),
      ...(fields.deliveryPhotoUrl !== undefined ? { deliveryPhotoUrl: fields.deliveryPhotoUrl } : {}),
      ...(fields.customerSignatureUrl !== undefined ? { customerSignatureUrl: fields.customerSignatureUrl } : {}),
      ...(nextStatus === 'PICKED_UP' && nextStatus !== existing.status ? { pickedUpAt: new Date() } : {}),
      ...(nextStatus === 'DELIVERED' && nextStatus !== existing.status ? { deliveredAt: new Date() } : {}),
      ...(nextStatus === 'FAILED' && nextStatus !== existing.status ? { failedAt: new Date(), reattemptCount: (existing.reattemptCount ?? 0) + 1 } : {}),
      updatedAt: new Date(),
    }).where(and(eq(deliveries.id, deliveryId), eq(deliveries.status, existing.status), isCourier ? eq(deliveries.courierId, session.user.id) : undefined)).returning()
    if (!updated) return null;

    /* DELIVERED olduqda sifariş statusunu da sinxronlaşdır — kuryer
       panelindən gələn təhvil əməliyyatı order axınını tək yerdən idarə edir. */
    if (nextStatus === 'DELIVERED' && existing.status !== nextStatus) {
      await tx.update(orders).set({ status: 'DELIVERED', deliveredAt: new Date(), updatedAt: new Date() })
        .where(and(eq(orders.id, existing.orderId), sql`${orders.status} NOT IN ('DELIVERED','CANCELLED','REFUNDED')`))
      await creditOrderRewards(tx, existing.orderId);
    }

    return updated;
    });
    if (!updated) return NextResponse.json({ error: 'Çatdırılma dəyişdirilib. Yenidən yükləyin.' }, { status: 409 });
    return NextResponse.json({ delivery: updated })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası' }, { status: 400 })
    }
    logger.error("Deliveries PATCH error:", { error })
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 })
  }
}
