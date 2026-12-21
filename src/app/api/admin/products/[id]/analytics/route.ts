import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { orderItems, orders, reviews, products, productVariants } from '@/lib/db/schema';
import { logger } from '@/lib/logger';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth(request, ['ADMIN', 'MANAGER', 'SUPERADMIN']);
    const id = z.uuid().safeParse((await params).id);
    const period = z.coerce.number().int().min(1).max(365).safeParse(request.nextUrl.searchParams.get('period') ?? '30');
    if (!id.success || !period.success) return NextResponse.json({ error: 'Məhsul və ya dövr düzgün deyil' }, { status: 400, headers });

    const now = Date.now();
    const since = (days: number) => new Date(now - days * 86_400_000);
    const selectedStart = since(period.data);
    const included = gte(orders.createdAt, selectedStart);
    const completed = and(eq(orders.status, 'DELIVERED'), eq(orders.paymentStatus, 'PAID'));
    const qtySince = (days: number) => sql<number>`coalesce(sum(${orderItems.qty}) filter (where ${gte(orders.createdAt, since(days))}), 0)`.mapWith(Number);
    const [[product], [sales], [ratings], [stock]] = await Promise.all([
      db.select({ name: products.name, viewCount: products.viewCount }).from(products)
        .where(eq(products.id, id.data)).limit(1),
      db.select({
        totalOrders: sql<number>`count(distinct ${orderItems.orderId}) filter (where ${included})`.mapWith(Number),
        totalQuantity: qtySince(period.data),
        totalRevenue: sql<string>`coalesce(sum(${orderItems.subtotal}) filter (where ${included}), 0)`.mapWith(String),
        salesLast7Days: qtySince(7), salesLast30Days: qtySince(30), salesLast90Days: qtySince(90),
      }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(and(eq(orderItems.productId, id.data), completed, gte(orders.createdAt, since(Math.max(period.data, 90))))),
      db.select({
        totalReviews: sql<number>`count(*)`.mapWith(Number),
        approvedReviews: sql<number>`count(*) filter (where ${reviews.isApproved} is true)`.mapWith(Number),
        averageRating: sql<number>`coalesce(round(avg(${reviews.rating}) filter (where ${reviews.isApproved} is true), 1), 0)`.mapWith(Number),
      }).from(reviews).where(eq(reviews.productId, id.data)),
      db.select({
        totalStock: sql<number>`coalesce(sum(${productVariants.stock}), 0)`.mapWith(Number),
        lowStockVariants: sql<number>`count(*) filter (where ${productVariants.stock} > 0 and ${productVariants.stock} <= coalesce(${productVariants.minStock}, 10))`.mapWith(Number),
        outOfStockVariants: sql<number>`count(*) filter (where ${productVariants.stock} = 0)`.mapWith(Number),
      }).from(productVariants).where(eq(productVariants.productId, id.data)),
    ]);
    if (!product) return NextResponse.json({ error: 'Məhsul tapılmadı' }, { status: 404, headers });

    let popularityRank: number | null = null;
    if (sales.salesLast30Days > 0 && request.nextUrl.searchParams.get('includeRank') !== '0') {
      const quantities = db.select({
        quantity: sql<number>`sum(${orderItems.qty})`.as('quantity'),
      }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(and(completed, gte(orders.createdAt, since(30)), sql`${orderItems.productId} is not null`))
        .groupBy(orderItems.productId).as('quantities');
      const [rank] = await db.select({ value: sql<number>`1 + count(*)`.mapWith(Number) })
        .from(quantities).where(sql`${quantities.quantity} > ${sales.salesLast30Days}`);
      popularityRank = rank.value;
    }

    const viewCount = product.viewCount ?? 0;
    const weeklyRate = sales.salesLast7Days / 7;
    const previousRate = (sales.salesLast30Days - sales.salesLast7Days) / 23;
    return NextResponse.json({ analytics: {
      productId: id.data, productName: product.name, period: period.data,
      totalOrders: sales.totalOrders, totalQuantitySold: sales.totalQuantity, totalRevenue: sales.totalRevenue,
      averageOrderValue: (sales.totalOrders ? Number(sales.totalRevenue) / sales.totalOrders : 0).toFixed(2),
      viewCount, uniqueViews: null, conversionRate: null,
      ...ratings, pendingReviews: ratings.totalReviews - ratings.approvedReviews,
      ...stock,
      salesLast7Days: sales.salesLast7Days, salesLast30Days: sales.salesLast30Days, salesLast90Days: sales.salesLast90Days,
      salesTrend: weeklyRate > previousRate ? 'up' : weeklyRate < previousRate ? 'down' : 'stable',
      popularityRank,
    } }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('[products] Analitika yüklənmədi', { error });
    return NextResponse.json({ error: 'Məhsul analitikası yüklənmədi' }, { status: 503, headers });
  }
}
