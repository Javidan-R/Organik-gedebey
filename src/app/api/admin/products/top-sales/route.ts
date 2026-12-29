import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { orders, orderItems } from '@/lib/db/schema';
import { and, asc, desc, eq, gte, inArray, lte, isNotNull, sql } from 'drizzle-orm';
import { ANALYTICS_PERIODS, analyticsWindow, analyticsNumber } from '@/lib/analytics/contracts';
import { SALES_STATUSES } from '@/lib/commerce/reporting';
import { logger } from '@/lib/logger';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const period = request.nextUrl.searchParams.get('period') ?? '30d';
    if (!ANALYTICS_PERIODS.some(item => item.value === period)) {
      return NextResponse.json({ error: 'Dövr düzgün deyil' }, { status: 400, headers });
    }
    const { start, end } = analyticsWindow(period);
    const rows = await db.select({
      id: orderItems.productId,
      name: sql<string>`(array_agg(${orderItems.productName} order by ${orders.createdAt} desc, ${orderItems.id} desc))[1]`,
      qty: sql<number>`sum(${orderItems.qty})`,
      revenue: sql<string>`sum(${orderItems.subtotal})`,
    }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(inArray(orders.status, [...SALES_STATUSES]), gte(orders.createdAt, start!), lte(orders.createdAt, end), isNotNull(orderItems.productId)))
      .groupBy(orderItems.productId)
      .orderBy(desc(sql`sum(${orderItems.qty})`), asc(orderItems.productId)).limit(5);
    return NextResponse.json({ period, products: rows.map(row => ({ ...row, qty: analyticsNumber(row.qty), revenue: analyticsNumber(row.revenue) })) }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('Product sales ranking failed', { error });
    return NextResponse.json({ error: 'Satış məlumatı yüklənmədi' }, { status: 503, headers });
  }
}
