import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { orders, orderItems, expenses } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { roundMoney } from '@/lib/commerce/reporting';
import { bakuToday, fillOperationDays, OPEN_STAGES, operationRange, percentageChange, shiftDate, STALE_MINUTES } from '@/lib/operations/contracts';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const now = new Date();
    const to = request.nextUrl.searchParams.get('to') ?? bakuToday(now);
    const from = request.nextUrl.searchParams.get('from') ?? shiftDate(to, -6);
    const range = operationRange(from, to);
    const selected = and(gte(orders.createdAt, range.start), lt(orders.createdAt, range.end));
    const delivered = and(selected, eq(orders.status, 'DELIVERED'));
    const open = inArray(orders.status, [...OPEN_STAGES]);
    const stale = and(open, lt(orders.updatedAt, new Date(now.getTime() - STALE_MINUTES * 60_000)));
    const unassigned = and(inArray(orders.status, ['READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY']), isNull(orders.pickupDate), isNull(orders.courierId));
    const unpaidDelivered = and(eq(orders.status, 'DELIVERED'), eq(orders.paymentStatus, 'UNPAID'));
    const day = sql`to_char(${orders.createdAt} at time zone 'UTC' at time zone 'Asia/Baku', 'YYYY-MM-DD')`;
    // Aggregate on the server. Never download the full order history into dashboard state.
    const [stages, [totals], [previous], daily, payments, products, [cost], [expense], workStages, [work], attention] = await Promise.all([
      db.select({ status: orders.status, count: sql<number>`count(*)`, total: sql<string>`coalesce(sum(${orders.total}), 0)` }).from(orders).where(selected).groupBy(orders.status),
      db.select({ customers: sql<number>`count(distinct coalesce(${orders.userId}::text, nullif(${orders.customerPhone}, ''), ${orders.id}::text))`, unpaid: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'UNPAID' and ${orders.status} not in ('CANCELLED','REFUNDED'))`, unpaidAmount: sql<string>`coalesce(sum(${orders.total}) filter (where ${orders.paymentStatus} = 'UNPAID' and ${orders.status} not in ('CANCELLED','REFUNDED')), 0)` }).from(orders).where(selected),
      db.select({ orders: sql<number>`count(*)`, delivered: sql<number>`count(*) filter (where ${orders.status} = 'DELIVERED')`, revenue: sql<string>`coalesce(sum(${orders.total}) filter (where ${orders.status} = 'DELIVERED'), 0)` }).from(orders).where(and(gte(orders.createdAt, range.previousStart), lt(orders.createdAt, range.previousEnd))),
      db.select({ date: sql<string>`${day}`, revenue: sql<string>`coalesce(sum(${orders.total}), 0)`, orders: sql<number>`count(*)` }).from(orders).where(delivered).groupBy(day).orderBy(day),
      db.select({ method: orders.paymentMethod, amount: sql<string>`coalesce(sum(${orders.total}), 0)`, count: sql<number>`count(*)` }).from(orders).where(delivered).groupBy(orders.paymentMethod),
      db.select({ productId: orderItems.productId, name: orderItems.productName, quantity: sql<number>`sum(${orderItems.qty})`, revenue: sql<string>`sum(${orderItems.subtotal})` }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id)).where(delivered).groupBy(orderItems.productId, orderItems.productName).orderBy(sql`sum(${orderItems.subtotal}) desc`).limit(8),
      db.select({ total: sql<string>`coalesce(sum(coalesce(${orderItems.costAtOrder},0) * ${orderItems.qty}),0)` }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id)).where(delivered),
      db.select({ total: sql<string>`coalesce(sum(${expenses.amount}),0)` }).from(expenses).where(and(gte(expenses.date, range.start), lt(expenses.date, range.end))),
      db.select({ status: orders.status, count: sql<number>`count(*)` }).from(orders).where(open).groupBy(orders.status),
      db.select({ stale: sql<number>`count(*) filter (where ${stale})`, unassigned: sql<number>`count(*) filter (where ${unassigned})`, unpaidDelivered: sql<number>`count(*) filter (where ${unpaidDelivered})` }).from(orders).where(or(open, unpaidDelivered)),
      db.select({ id: orders.id, orderNumber: orders.orderNumber, customerName: orders.customerName, customerPhone: orders.customerPhone, status: orders.status, paymentStatus: orders.paymentStatus, total: orders.total, createdAt: orders.createdAt, updatedAt: orders.updatedAt, pickupDate: orders.pickupDate, courierId: orders.courierId }).from(orders).where(or(stale, unassigned, unpaidDelivered)).orderBy(asc(orders.updatedAt)).limit(12),
    ]);
    const numericStages = stages.map(row => ({ ...row, count: Number(row.count), total: Number(row.total) }));
    const count = (status: string) => numericStages.find(row => row.status === status)?.count ?? 0;
    const revenue = numericStages.find(row => row.status === 'DELIVERED')?.total ?? 0;
    const totalOrders = numericStages.reduce((sum, row) => sum + row.count, 0);
    const old = { orders: Number(previous?.orders ?? 0), delivered: Number(previous?.delivered ?? 0), revenue: Number(previous?.revenue ?? 0) };
    const costOfGoods = Number(cost?.total ?? 0), operatingExpenses = Number(expense?.total ?? 0);
    return NextResponse.json({ from, to, measuredAt: now.toISOString(), summary: {
      orders: totalOrders, delivered: count('DELIVERED'), cancelled: count('CANCELLED'), refunded: count('REFUNDED'), revenue: roundMoney(revenue), costOfGoods: roundMoney(costOfGoods), expenses: roundMoney(operatingExpenses), profit: roundMoney(revenue - costOfGoods - operatingExpenses),
      avgTicket: count('DELIVERED') ? roundMoney(revenue / count('DELIVERED')) : 0, completion: totalOrders ? roundMoney(count('DELIVERED') / totalOrders * 100) : 0,
      customers: Number(totals?.customers ?? 0), unpaid: Number(totals?.unpaid ?? 0), unpaidAmount: Number(totals?.unpaidAmount ?? 0),
    }, previous: old, changes: { revenue: percentageChange(revenue, old.revenue), orders: percentageChange(totalOrders, old.orders) }, stages: numericStages,
      daily: fillOperationDays(from, to, daily.map(row => ({ ...row, revenue: Number(row.revenue), orders: Number(row.orders) }))),
      payments: payments.map(row => ({ ...row, amount: Number(row.amount), count: Number(row.count) })),
      products: products.map(row => ({ ...row, quantity: Number(row.quantity), revenue: Number(row.revenue) })),
      workload: { open: workStages.reduce((sum, row) => sum + Number(row.count), 0), stale: Number(work?.stale ?? 0), unassigned: Number(work?.unassigned ?? 0), unpaidDelivered: Number(work?.unpaidDelivered ?? 0), stages: workStages.map(row => ({ ...row, count: Number(row.count) })), attention },
    }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    if (error instanceof RangeError) return NextResponse.json({ error: error.message }, { status: 400, headers });
    logger.error('Operations report failed', { error });
    return NextResponse.json({ error: 'İdarəetmə hesabatı yüklənmədi. Yenidən cəhd edin.' }, { status: 503, headers });
  }
}
