import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { users, bonusTransactions } from '@/lib/db/schema';
import { requireAuth, AuthError } from '@/lib/auth';
import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(request, ['SUPERADMIN', 'ADMIN', 'MANAGER']);
    await assertManagedPermission(user.role, 'users:manage');
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Hesab ID düzgün deyil' }, { status: 400 });
    const [profile] = await db.select({ points: users.loyaltyPoints, balance: users.bonusBalance }).from(users).where(and(eq(users.id, id), eq(users.role, 'CUSTOMER'))).limit(1);
    if (!profile) return NextResponse.json({ error: 'Müştəri tapılmadı' }, { status: 404 });
    const [totals, history] = await Promise.all([
      db.select({ kind: bonusTransactions.kind, amount: sql<string>`sum(${bonusTransactions.amount})::text`, count: sql<number>`count(*)`.mapWith(Number) }).from(bonusTransactions).where(eq(bonusTransactions.userId, id)).groupBy(bonusTransactions.kind),
      db.select({ id: bonusTransactions.id, kind: bonusTransactions.kind, amount: bonusTransactions.amount, balanceAfter: bonusTransactions.balanceAfter, pointsSpent: bonusTransactions.pointsSpent, note: bonusTransactions.note, orderId: bonusTransactions.orderId, createdAt: bonusTransactions.createdAt }).from(bonusTransactions).where(eq(bonusTransactions.userId, id)).orderBy(desc(bonusTransactions.createdAt), desc(bonusTransactions.id)).limit(30),
    ]);
    return NextResponse.json({ profile, totals, history }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('Admin loyalty report failed', { error });
    return NextResponse.json({ error: 'Bonus uçotu yüklənmədi' }, { status: 503 });
  }
}
