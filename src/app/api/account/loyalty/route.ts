import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { users, orders } from '@/lib/db/schema';
import { eq, sql } from 'drizzle-orm';
import { logger } from '@/lib/logger';
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const [[profile], [summary]] = await Promise.all([
      db.select({ loyaltyPoints: users.loyaltyPoints }).from(users).where(eq(users.id, user.id)).limit(1),
      db.select({ totalOrders: sql<number>`count(*)`, deliveredOrders: sql<number>`count(*) filter (where ${orders.status} = 'DELIVERED')`, totalSpent: sql<string>`coalesce(sum(${orders.total}::numeric) filter (where ${orders.status} = 'DELIVERED'), 0)` }).from(orders).where(eq(orders.userId, user.id)),
    ]);
    const points = Number(profile?.loyaltyPoints ?? 0);
    const tier = points >= 5000 ? 'PLATINUM' : points >= 2500 ? 'GOLD' : points >= 1000 ? 'SILVER' : 'BRONZE';
    const nextThreshold = points < 1000 ? 1000 : points < 2500 ? 2500 : points < 5000 ? 5000 : null;
    return NextResponse.json({ loyalty: { points, tier, totalOrders: Number(summary?.totalOrders ?? 0), deliveredOrders: Number(summary?.deliveredOrders ?? 0), totalSpent: Number(summary?.totalSpent ?? 0), nextTier: tier === 'BRONZE' ? 'SILVER' : tier === 'SILVER' ? 'GOLD' : tier === 'GOLD' ? 'PLATINUM' : null, pointsToNext: nextThreshold === null ? 0 : nextThreshold - points, nextThreshold }, measuredAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('Loyalty summary failed', { error });
    return NextResponse.json({ error: 'Xal məlumatları yüklənmədi' }, { status: 503 });
  }
}
