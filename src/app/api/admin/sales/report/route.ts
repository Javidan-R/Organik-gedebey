import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gte, lt, like, sql, desc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { orders, orderItems, financeLedger, financeAccounts } from '@/lib/db/schema';
import { requireAuth, AuthError } from '@/lib/auth';
import { businessDayRange, isBusinessDate } from '@/lib/commerce/reporting';
import { packMeasure } from '@/lib/commerce/stock-measure';
import { logger } from '@/lib/logger';

const filters = z.object({
  from: z.string().refine(isBusinessDate),
  to: z.string().refine(isBusinessDate),
  scope: z.enum(['all', 'pos']).default('all'),
}).refine(value => value.from <= value.to && Date.parse(value.to) - Date.parse(value.from) <= 366 * 86_400_000);

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await assertManagedPermission(user.role, 'reports:export');
    const parsed = filters.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) return NextResponse.json({ error: 'Tarix aralığını yoxlayın' }, { status: 400 });
    const { from, to, scope } = parsed.data;
    const start = businessDayRange(from).start;
    const end = businessDayRange(to).end;
    const occurredAt = sql<Date>`coalesce(${orders.deliveredAt}, ${orders.createdAt})`;
    const condition = and(
      eq(orders.status, 'DELIVERED'),
      eq(orders.paymentStatus, 'PAID'),
      gte(occurredAt, start),
      lt(occurredAt, end),
      scope === 'pos' ? like(orders.orderNumber, 'POS-%') : undefined,
    );

    const day = sql<string>`to_char(${occurredAt} + interval '4 hours', 'YYYY-MM-DD')`;
    const [lines, [totals], payments, daily] = await Promise.all([
      db.select({
        productId: orderItems.productId,
        variantId: orderItems.variantId,
        productName: orderItems.productName,
        variantName: orderItems.variantName,
        unit: orderItems.unit,
        quantity: sql<string>`sum(${orderItems.qty})::text`,
        revenue: sql<string>`sum(${orderItems.subtotal})::text`,
        knownCost: sql<string>`coalesce(sum(${orderItems.qty} * ${orderItems.costAtOrder}), 0)::text`,
        unknownCostQuantity: sql<string>`coalesce(sum(case when ${orderItems.costAtOrder} is null then ${orderItems.qty} else 0 end), 0)::text`,
        orders: sql<number>`count(distinct ${orders.id})`.mapWith(Number),
      }).from(orderItems).innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(condition)
        .groupBy(orderItems.productId, orderItems.variantId, orderItems.productName, orderItems.variantName, orderItems.unit)
        .orderBy(desc(sql`sum(${orderItems.subtotal})`), orderItems.productName),
      db.select({
        orderCount: sql<number>`count(*)`.mapWith(Number),
        subtotal: sql<string>`coalesce(sum(${orders.subtotal}), 0)::text`,
        discount: sql<string>`coalesce(sum(${orders.discountAmount}), 0)::text`,
        bonus: sql<string>`coalesce(sum(${orders.bonusAmount}), 0)::text`,
        delivery: sql<string>`coalesce(sum(${orders.deliveryFee}), 0)::text`,
        total: sql<string>`coalesce(sum(${orders.total}), 0)::text`,
      }).from(orders).where(condition),
      db.select({
        type: financeAccounts.type,
        amount: sql<string>`coalesce(sum(case when ${financeLedger.type}='in' then ${financeLedger.amount} else -${financeLedger.amount} end), 0)::text`,
      }).from(financeLedger)
        .innerJoin(orders, eq(orders.id, financeLedger.refId))
        .innerJoin(financeAccounts, eq(financeAccounts.id, financeLedger.accountId))
        .where(and(condition, eq(financeLedger.refKind, 'order')))
        .groupBy(financeAccounts.type),
      db.select({
        day,
        orderCount: sql<number>`count(*)`.mapWith(Number),
        subtotal: sql<string>`coalesce(sum(${orders.subtotal}), 0)::text`,
        total: sql<string>`coalesce(sum(${orders.total}), 0)::text`,
        discount: sql<string>`coalesce(sum(${orders.discountAmount}), 0)::text`,
        bonus: sql<string>`coalesce(sum(${orders.bonusAmount}), 0)::text`,
      }).from(orders).where(condition).groupBy(day).orderBy(day),
    ]);

    return NextResponse.json({
      from, to, scope, totals, payments, daily,
      products: lines.map(line => {
        const measure = line.unit === 'səbət' ? null : packMeasure({ name: line.variantName, unit: line.unit });
        return {
          ...line,
          physical: measure ? { quantity: Number(line.quantity) * measure.amountMilli / 1000, unit: measure.unit } : null,
        };
      }),
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[sales/report] request failed', { error });
    return NextResponse.json({ error: 'Kassa hesabatı yüklənmədi' }, { status: 500 });
  }
}
