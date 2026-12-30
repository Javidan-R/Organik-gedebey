import { NextRequest, NextResponse } from 'next/server';
import { requireCustomerAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { users, orders, bonusTransactions } from '@/lib/db/schema';
import { desc, eq, sql } from 'drizzle-orm';
import { logger } from '@/lib/logger';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const [[profile], [summary], transactions, [bonusTotals]] = await Promise.all([
      db.select({ loyaltyPoints: users.loyaltyPoints, bonusBalance: users.bonusBalance })
        .from(users).where(eq(users.id, user.id)).limit(1),
      db.select({
        totalOrders: sql<number>`count(*)`,
        deliveredOrders: sql<number>`count(*) filter (where ${orders.status} = 'DELIVERED')`,
        totalSpent: sql<string>`coalesce(sum(${orders.total}::numeric) filter (where ${orders.status} = 'DELIVERED'), 0)`,
      }).from(orders).where(eq(orders.userId, user.id)),
      db.select({
        id: bonusTransactions.id,
        kind: bonusTransactions.kind,
        amount: bonusTransactions.amount,
        balanceAfter: bonusTransactions.balanceAfter,
        note: bonusTransactions.note,
        pointsSpent: bonusTransactions.pointsSpent,
        orderId: bonusTransactions.orderId,
        createdAt: bonusTransactions.createdAt,
      }).from(bonusTransactions)
        .where(eq(bonusTransactions.userId, user.id))
        .orderBy(desc(bonusTransactions.createdAt))
        .limit(30),
      db.select({ earned: sql<string>`coalesce(sum(${bonusTransactions.amount}) filter (where ${bonusTransactions.kind} = 'EARN'), 0)::text`, spent: sql<string>`coalesce(-sum(${bonusTransactions.amount}) filter (where ${bonusTransactions.kind} = 'REDEEM'), 0)::text`,
        converted: sql<string>`coalesce(sum(${bonusTransactions.amount}) filter (where ${bonusTransactions.kind} = 'CONVERT'), 0)::text`,
        pointsConverted: sql<string>`coalesce(sum(${bonusTransactions.pointsSpent}) filter (where ${bonusTransactions.kind} = 'CONVERT'), 0)::text`,
        reversed: sql<string>`coalesce(-sum(${bonusTransactions.amount}) filter (where ${bonusTransactions.kind} = 'CLAWBACK'), 0)::text`,
        restored: sql<string>`coalesce(sum(${bonusTransactions.amount}) filter (where ${bonusTransactions.kind} = 'RESTORE'), 0)::text` }).from(bonusTransactions).where(eq(bonusTransactions.userId, user.id)),
    ]);
    const points = Number(profile?.loyaltyPoints ?? 0);
    const tier = points >= 5000 ? 'PLATINUM' : points >= 2500 ? 'GOLD' : points >= 1000 ? 'SILVER' : 'BRONZE';
    const nextThreshold = points < 1000 ? 1000 : points < 2500 ? 2500 : points < 5000 ? 5000 : null;
    return NextResponse.json({
      loyalty: {
        points,
        tier,
        totalOrders: Number(summary?.totalOrders ?? 0),
        deliveredOrders: Number(summary?.deliveredOrders ?? 0),
        totalSpent: Number(summary?.totalSpent ?? 0),
        nextTier: tier === 'BRONZE' ? 'SILVER' : tier === 'SILVER' ? 'GOLD' : tier === 'GOLD' ? 'PLATINUM' : null,
        pointsToNext: nextThreshold === null ? 0 : nextThreshold - points,
        nextThreshold,
      },
      bonus: {
        /* Qəpik → API-lər manata çevirir */
        balance: (profile?.bonusBalance ?? 0) / 100,
        earned: Number(bonusTotals?.earned ?? 0) / 100,
        spent: Number(bonusTotals?.spent ?? 0) / 100,
        converted: Number(bonusTotals?.converted ?? 0) / 100,
        pointsConverted: Number(bonusTotals?.pointsConverted ?? 0),
        reversed: Number(bonusTotals?.reversed ?? 0) / 100,
        restored: Number(bonusTotals?.restored ?? 0) / 100,
        transactions: transactions.map(t => ({
          ...t,
          amountAzn: t.amount / 100,
          balanceAfterAzn: t.balanceAfter / 100,
          createdAt: t.createdAt.toISOString(),
        })),
      },
      measuredAt: new Date().toISOString(),
    }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('Loyalty summary failed', { error });
    return NextResponse.json({ error: 'Bonus məlumatları yüklənmədi' }, { status: 503, headers });
  }
}
