import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { orderReturns, orders, orderItems, users } from '@/lib/db/schema';
import { requireAuth, AuthError } from '@/lib/auth';
import { adminReturnListSchema, RETURN_STATUS_LABELS } from '@/lib/commerce/returns';
import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

const headers = { 'Cache-Control': 'private, no-store' };

/** GET /api/admin/returns — bütün qaytarma sorğuları (admin panel). */
export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const params = adminReturnListSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!params.success) return NextResponse.json({ error: 'Filtr dəyərləri düzgün deyil' }, { status: 400, headers });
    const { status, page, limit, search } = params.data;

    const conditions: SQL[] = [];
    if (status) conditions.push(eq(orderReturns.status, status));
    if (search) {
      const term = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push(or(
        ilike(orders.orderNumber, term),
        ilike(orderItems.productName, term),
        ilike(sql`${users.firstName} || ' ' || ${users.lastName}`, term),
      )!);
    }
    const where = conditions.length ? and(...conditions) : undefined;

    const [rows, [count], [pending]] = await Promise.all([
      db.select({
        id: orderReturns.id,
        status: orderReturns.status,
        qty: orderReturns.qty,
        reason: orderReturns.reason,
        refundAmount: orderReturns.refundAmount,
        adminNote: orderReturns.adminNote,
        createdAt: orderReturns.createdAt,
        decidedAt: orderReturns.decidedAt,
        orderId: orders.id,
        orderNumber: orders.orderNumber,
        orderStatus: orders.status,
        customerName: sql<string>`${users.firstName} || ' ' || ${users.lastName}`,
        customerPhone: users.phone,
        itemName: orderItems.productName,
        itemVariant: orderItems.variantName,
        itemQty: orderItems.qty,
        itemPrice: orderItems.priceAtOrder,
      })
        .from(orderReturns)
        .innerJoin(orders, eq(orderReturns.orderId, orders.id))
        .innerJoin(orderItems, eq(orderReturns.orderItemId, orderItems.id))
        .innerJoin(users, eq(orderReturns.userId, users.id))
        .where(where)
        .orderBy(desc(orderReturns.createdAt), desc(orderReturns.id))
        .limit(limit)
        .offset((page - 1) * limit),
      db.select({ total: sql<number>`count(*)` }).from(orderReturns)
        .innerJoin(orders, eq(orderReturns.orderId, orders.id))
        .innerJoin(orderItems, eq(orderReturns.orderItemId, orderItems.id))
        .innerJoin(users, eq(orderReturns.userId, users.id))
        .where(where),
      db.select({ total: sql<number>`count(*)` }).from(orderReturns).where(eq(orderReturns.status, 'REQUESTED')),
    ]);

    const total = Number(count?.total ?? 0);
    return NextResponse.json({
      returns: rows,
      pendingCount: Number(pending?.total ?? 0),
      statusLabels: RETURN_STATUS_LABELS,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: page * limit < total },
    }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    return NextResponse.json({ error: 'Qaytarmalar yüklənmədi' }, { status: 503, headers });
  }
}
