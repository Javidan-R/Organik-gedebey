import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { users, orders, bonusTransactions } from '@/lib/db/schema';
import { requireAuth, AuthError } from '@/lib/auth';
import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { logger } from '@/lib/logger';
const filters = z.object({ search: z.string().trim().max(100).default(''), page: z.coerce.number().int().min(1).max(10000).default(1) });
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await assertManagedPermission(user.role, 'users:manage');
    const parsed = filters.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) return NextResponse.json({ error: 'Filtr düzgün deyil' }, { status: 400 });
    const { search, page } = parsed.data;
    const searchPattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const scope = and(eq(users.role, 'CUSTOMER'), search ? or(ilike(users.firstName, searchPattern), ilike(users.lastName, searchPattern), ilike(users.email, searchPattern), ilike(users.phone, searchPattern)) : undefined);
    const [customers, [count], [balances], totals, [missing]] = await Promise.all([
      db.select({ id: users.id, firstName: users.firstName, lastName: users.lastName, points: users.loyaltyPoints, balance: users.bonusBalance, active: users.isActive }).from(users).where(scope).orderBy(desc(users.bonusBalance), users.id).limit(25).offset((page - 1) * 25),
      db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(users).where(scope),
      db.select({ balance: sql<string>`coalesce(sum(greatest(${users.bonusBalance},0)),0)::text`, debt: sql<string>`coalesce(sum(greatest(-${users.bonusBalance},0)),0)::text`, points: sql<string>`coalesce(sum(greatest(${users.loyaltyPoints},0)),0)::text` }).from(users).where(eq(users.role, 'CUSTOMER')),
      db.select({ kind: bonusTransactions.kind, amount: sql<string>`sum(${bonusTransactions.amount})::text`, count: sql<number>`count(*)`.mapWith(Number) }).from(bonusTransactions).innerJoin(users, eq(users.id, bonusTransactions.userId)).where(eq(users.role, 'CUSTOMER')).groupBy(bonusTransactions.kind),
      db.select({ count: sql<number>`count(*)`.mapWith(Number), amount: sql<string>`coalesce(sum(round(${orders.total}*5)),0)::text` }).from(orders).where(and(eq(orders.status, 'DELIVERED'), eq(orders.paymentStatus, 'PAID'), sql`${orders.userId} is not null`, sql`round(${orders.total}*5)>0`, sql`not exists(select 1 from ${bonusTransactions} where ${bonusTransactions.orderId}=${orders.id} and ${bonusTransactions.kind}='EARN')`)),
    ]);
    return NextResponse.json({ customers, total: count?.total ?? 0, page, balances, totals, missing }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('Admin bonus overview failed', { error });
    return NextResponse.json({ error: 'Bonus hesabatı yüklənmədi' }, { status: 503 });
  }
}
