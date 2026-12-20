import { NextRequest, NextResponse } from 'next/server';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { addresses, orders, users } from '@/lib/db/schema';
import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { analyticsWindow, analyticsNumber } from '@/lib/analytics/contracts';
import { logger } from '@/lib/logger';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const period = request.nextUrl.searchParams.get('period') ?? 'all';
    if (!['all', 'month', 'year', '7d', '30d', '90d', '1y'].includes(period)) return NextResponse.json({ error: 'Dövr seçimi düzgün deyil' }, { status: 400, headers });
    const { start, end } = analyticsWindow(period);
    const [[summary], [profile], [addressSummary]] = await Promise.all([
      db.select({
        totalOrders: sql<number>`count(*)`,
        deliveredOrders: sql<number>`count(*) filter (where ${orders.status} = 'DELIVERED')`,
        activeOrders: sql<number>`count(*) filter (where ${orders.status} in ('PENDING','CONFIRMED','PREPARING','READY_FOR_DELIVERY','OUT_FOR_DELIVERY'))`,
        cancelledOrders: sql<number>`count(*) filter (where ${orders.status} in ('CANCELLED','REFUNDED'))`,
        totalSpent: sql<string>`coalesce(sum(${orders.total}::numeric) filter (where ${orders.status} = 'DELIVERED'), 0)`,
      }).from(orders).where(and(eq(orders.userId, user.id), start ? gte(orders.createdAt, start) : undefined, lte(orders.createdAt, end))),
      db.select({ loyaltyPoints: users.loyaltyPoints }).from(users).where(eq(users.id, user.id)).limit(1),
      db.select({ count: sql<number>`count(*)` }).from(addresses).where(eq(addresses.userId, user.id)),
    ]);
    const delivered = analyticsNumber(summary?.deliveredOrders);
    const spent = analyticsNumber(summary?.totalSpent);
    return NextResponse.json({ period, measuredAt: end.toISOString(), analytics: {
      totalOrders: analyticsNumber(summary?.totalOrders), deliveredOrders: delivered,
      activeOrders: analyticsNumber(summary?.activeOrders), cancelledOrders: analyticsNumber(summary?.cancelledOrders),
      totalSpent: spent, averageOrderValue: delivered ? Math.round(spent / delivered * 100) / 100 : 0,
      loyaltyPoints: analyticsNumber(profile?.loyaltyPoints), addressCount: analyticsNumber(addressSummary?.count),
    } }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('Account analytics failed', { error });
    return NextResponse.json({ error: 'Hesab statistikası yüklənmədi' }, { status: 503, headers });
  }
}
