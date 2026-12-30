import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { requireCustomerAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { users, bonusTransactions } from '@/lib/db/schema';
import { pointsToBonus, POINTS_PER_CONVERSION } from '@/lib/commerce/bonus';
import { logger } from '@/lib/logger';

const schema = z.object({ points: z.number().int().min(POINTS_PER_CONVERSION).max(1_000_000).multipleOf(POINTS_PER_CONVERSION), operationId: z.uuid() });
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: '100 xalın tam qatını seçin' }, { status: 400 });
    const { points, operationId } = parsed.data;
    const amount = pointsToBonus(points);
    const result = await db.transaction(async tx => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for('update');
      const [existing] = await tx.select().from(bonusTransactions).where(and(eq(bonusTransactions.userId, user.id), eq(bonusTransactions.operationId, operationId))).limit(1);
      if (existing) return existing.kind === 'CONVERT' && existing.pointsSpent === points ? { amount: existing.amount, replayed: true } : null;
      const [profile] = await tx.update(users).set({ loyaltyPoints: sql`${users.loyaltyPoints} - ${points}`, bonusBalance: sql`${users.bonusBalance} + ${amount}`, updatedAt: new Date() }).where(and(eq(users.id, user.id), gte(users.loyaltyPoints, points))).returning({ points: users.loyaltyPoints, balance: users.bonusBalance });
      if (!profile) return null;
      await tx.insert(bonusTransactions).values({ userId: user.id, operationId, kind: 'CONVERT', pointsSpent: points, amount, balanceAfter: profile.balance, note: `${points} xal bonusa çevrildi` });
      return { amount, replayed: false };
    });
    if (!result) return NextResponse.json({ error: 'Xal balansı kifayət etmir və ya əməliyyat dəyişdirilib' }, { status: 409 });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('Points conversion failed', { error });
    return NextResponse.json({ error: 'Xallar çevrilmədi' }, { status: 500 });
  }
}
