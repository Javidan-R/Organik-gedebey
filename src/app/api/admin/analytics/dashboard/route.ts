import { NextRequest, NextResponse } from 'next/server';
import { AuthError, requireAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { orders, products, users, orderItems, productVariants } from '@/lib/db/schema';
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { visibleProducts } from '@/lib/db/product-visibility';
import { ANALYTICS_PERIODS, analyticsWindow, analyticsNumber } from '@/lib/analytics/contracts';
import { logger } from '@/lib/logger';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const period = request.nextUrl.searchParams.get('period') ?? '7d';
    if (!ANALYTICS_PERIODS.some(item => item.value === period)) return NextResponse.json({ error: 'Statistika dövrü düzgün deyil' }, { status: 400, headers });
    const { start, end } = analyticsWindow(period);
    const range = and(gte(orders.createdAt, start!), lte(orders.createdAt, end));
    const delivered = and(range, eq(orders.status, 'DELIVERED'));
    // Timestamps in this schema are stored in UTC; grouping is explicitly Baku time.
    const day = sql`to_char(${orders.createdAt} at time zone 'UTC' at time zone 'Asia/Baku', 'YYYY-MM-DD')`;
    const [[summary], [customers], [catalog], recentOrders, topProducts, lowStockProducts, ordersByStatus, dailyRevenue] = await Promise.all([
      db.select({
        totalOrders: sql<number>`count(*)`,
        deliveredOrders: sql<number>`count(*) filter (where ${orders.status} = 'DELIVERED')`,
        confirmedOrders: sql<number>`count(*) filter (where ${orders.status} in ('CONFIRMED','PREPARING','READY_FOR_DELIVERY','OUT_FOR_DELIVERY','DELIVERED'))`,
        cancelledOrders: sql<number>`count(*) filter (where ${orders.status} in ('CANCELLED','REFUNDED'))`,
        totalRevenue: sql<string>`coalesce(sum(${orders.total}::numeric) filter (where ${orders.status} = 'DELIVERED'), 0)`,
      }).from(orders).where(range),
      db.select({ count: sql<number>`count(*)` }).from(users).where(and(eq(users.role, 'CUSTOMER'), gte(users.createdAt, start!), lte(users.createdAt, end))),
      db.select({ count: sql<number>`count(*)` }).from(products).where(visibleProducts),
      db.select({ id: orders.id, orderNumber: orders.orderNumber, customerName: orders.customerName, total: orders.total, status: orders.status, createdAt: orders.createdAt }).from(orders).where(range).orderBy(desc(orders.createdAt)).limit(10),
      db.select({
        productId: orderItems.productId,
        productName: sql<string>`(array_agg(${orderItems.productName} order by ${orders.createdAt} desc, ${orderItems.id} desc))[1]`,
        totalSold: sql<number>`sum(${orderItems.qty})`,
        totalRevenue: sql<string>`sum(${orderItems.subtotal}::numeric)`,
      }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(and(delivered, sql`${orderItems.productId} is not null`))
        .groupBy(orderItems.productId)
        .orderBy(desc(sql`sum(${orderItems.qty})`), asc(orderItems.productId)).limit(10),
      db.select({ id: products.id, name: products.name, variantName: productVariants.name, stock: productVariants.stock, minStock: sql<number>`coalesce(${productVariants.minStock}, ${products.minStock}, 0)` }).from(productVariants).innerJoin(products, eq(productVariants.productId, products.id)).where(and(visibleProducts, sql`${productVariants.stock} <= coalesce(${productVariants.minStock}, ${products.minStock}, 0)`)).orderBy(asc(productVariants.stock), asc(products.name)).limit(10),
      db.select({ status: orders.status, count: sql<number>`count(*)`, total: sql<string>`coalesce(sum(${orders.total}::numeric), 0)` }).from(orders).where(range).groupBy(orders.status),
      db.select({ date: sql<string>`${day}`, revenue: sql<string>`coalesce(sum(${orders.total}::numeric), 0)`, orders: sql<number>`count(*)` }).from(orders).where(delivered).groupBy(day).orderBy(day),
    ]);
    const revenue = analyticsNumber(summary?.totalRevenue);
    const deliveredCount = analyticsNumber(summary?.deliveredOrders);
    return NextResponse.json({ period, measuredAt: end.toISOString(), dateRange: { start: start!.toISOString(), end: end.toISOString() }, metrics: {
      totalRevenue: revenue, totalOrders: analyticsNumber(summary?.totalOrders), deliveredOrders: deliveredCount,
      confirmedOrders: analyticsNumber(summary?.confirmedOrders), cancelledOrders: analyticsNumber(summary?.cancelledOrders),
      totalUsers: analyticsNumber(customers?.count), totalProducts: analyticsNumber(catalog?.count),
      avgOrderValue: deliveredCount ? Math.round(revenue / deliveredCount * 100) / 100 : 0,
    }, recentOrders, topProducts: topProducts.map(row => ({ ...row, totalSold: analyticsNumber(row.totalSold), totalRevenue: analyticsNumber(row.totalRevenue) })),
      lowStockProducts: lowStockProducts.map(row => ({ ...row, stock: analyticsNumber(row.stock), minStock: analyticsNumber(row.minStock) })),
      ordersByStatus: ordersByStatus.map(row => ({ ...row, count: analyticsNumber(row.count), total: analyticsNumber(row.total) })),
      dailyRevenue: dailyRevenue.map(row => ({ ...row, revenue: analyticsNumber(row.revenue), orders: analyticsNumber(row.orders) })),
    }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('Dashboard analytics failed', { error });
    return NextResponse.json({ error: 'Statistika yüklənmədi. Yenidən cəhd edin.' }, { status: 503, headers });
  }
}
