import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { baskets, basketVariants, basketAnalytics, orderItems, orders } from '@/lib/db/schema';
import { eq, and, gte, lte, sql, desc, asc } from 'drizzle-orm';
import { analyticsWindow, ANALYTICS_PERIODS, analyticsNumber } from '@/lib/analytics/contracts';
import { visibleBaskets } from '@/lib/data/baskets';
import { logger } from '@/lib/logger';
const headers = { 'Cache-Control': 'private, no-store' };
export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const period = request.nextUrl.searchParams.get('period') ?? '7d';
    if (!ANALYTICS_PERIODS.some(item => item.value === period)) return NextResponse.json({ error: 'Dövr düzgün deyil' }, { status: 400, headers });
    const { start, end } = analyticsWindow(period);
    const active = visibleBaskets;
    const delivered = and(eq(orders.status, 'DELIVERED'), gte(orders.createdAt, start!), lte(orders.createdAt, end), sql`${orderItems.basketId} is not null`);
    const [[catalog], [sales], [events], topBaskets, lowStockBaskets, basketSalesByType] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(baskets).where(active),
      db.select({ revenue: sql<string>`coalesce(sum(${orderItems.subtotal}::numeric), 0)`, orders: sql<number>`count(distinct ${orders.id})`, units: sql<number>`coalesce(sum(${orderItems.qty}), 0)` }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id)).where(delivered),
      db.select({ views: sql<number>`count(*) filter (where ${basketAnalytics.eventType} = 'view')`, addToCart: sql<number>`count(*) filter (where ${basketAnalytics.eventType} = 'add_to_cart')` }).from(basketAnalytics).where(and(gte(basketAnalytics.createdAt, start!), lte(basketAnalytics.createdAt, end))),
      db.select({ basketId: orderItems.basketId, basketName: orderItems.basketName, totalSold: sql<number>`sum(${orderItems.qty})`, totalRevenue: sql<string>`sum(${orderItems.subtotal}::numeric)` }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id)).where(delivered).groupBy(orderItems.basketId, orderItems.basketName).orderBy(desc(sql`sum(${orderItems.qty})`)).limit(10),
      db.select({ id: baskets.id, name: baskets.name, variantId: basketVariants.id, variantName: basketVariants.variant, stock: basketVariants.stock }).from(basketVariants).innerJoin(baskets, eq(basketVariants.basketId, baskets.id)).where(and(active, sql`${basketVariants.stock} <= 10`)).orderBy(asc(basketVariants.stock)).limit(10),
      db.select({ basketType: baskets.type, totalSold: sql<number>`sum(${orderItems.qty})`, totalRevenue: sql<string>`sum(${orderItems.subtotal}::numeric)` }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id)).innerJoin(baskets, eq(orderItems.basketId, baskets.id)).where(delivered).groupBy(baskets.type),
    ]);
    return NextResponse.json({ period, measuredAt: end.toISOString(), dateRange: { start: start!.toISOString(), end: end.toISOString() }, metrics: { totalBaskets: analyticsNumber(catalog?.count), totalBasketRevenue: analyticsNumber(sales?.revenue), deliveredOrders: analyticsNumber(sales?.orders), unitsSold: analyticsNumber(sales?.units), views: analyticsNumber(events?.views), addToCart: analyticsNumber(events?.addToCart) }, topBaskets: topBaskets.map(row => ({ ...row, totalSold: analyticsNumber(row.totalSold), totalRevenue: analyticsNumber(row.totalRevenue) })), lowStockBaskets, basketSalesByType: basketSalesByType.map(row => ({ ...row, totalSold: analyticsNumber(row.totalSold), totalRevenue: analyticsNumber(row.totalRevenue) })) }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('Basket analytics failed', { error });
    return NextResponse.json({ error: 'Səbət statistikası yüklənmədi' }, { status: 503, headers });
  }
}
