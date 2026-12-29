// src/app/api/daily/stats/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import {
  orders,
  orderItems,
  productVariants,
  financeLedger,
  expenses,
  inventoryLogs,
} from '@/lib/db/schema';
import { eq, and, gte, lt, sql, inArray } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { SALES_STATUSES, isBusinessDate, businessDayRange, roundMoney, dailyEconomics } from '@/lib/commerce/reporting';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
 
    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get('date');
    if (!dateParam || !isBusinessDate(dateParam)) {
      return NextResponse.json({ error: 'Tarix düzgün deyil (YYYY-MM-DD)' }, { status: 400 });
    }
    const { start: startOfDay, end: endOfDay } = businessDayRange(dateParam);

    // ─── Günlük sifarişlər (ən ümumi məlumat) ──────────────────────────────
    const dayOrders = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        total: orders.total,
        status: orders.status,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(
        and(
          gte(orders.createdAt, startOfDay),
          lt(orders.createdAt, endOfDay),
          inArray(orders.status, [...SALES_STATUSES])
        )
      );

    // ─── Məhsul üzrə satış qırılımı (orderItems + productVariants) ─────────
    const productSales = await db
      .select({
        productId: orderItems.productId,
        productName: orderItems.productName,
        variantId: orderItems.variantId,
        variantName: sql<string | null>`MAX(${orderItems.variantName})`,
        totalQty: sql<number>`SUM(${orderItems.qty})`.mapWith(Number),
        totalRevenue: sql<number>`SUM(${orderItems.subtotal})`.mapWith(Number),
        totalCost: sql<number>`SUM(COALESCE(${orderItems.costAtOrder}, 0) * ${orderItems.qty})`.mapWith(Number),
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
      .where(
        and(
          gte(orders.createdAt, startOfDay),
          lt(orders.createdAt, endOfDay),
          inArray(orders.status, [...SALES_STATUSES])
        )
      )
      .groupBy(orderItems.productId, orderItems.productName, orderItems.variantId)
      .orderBy(sql`SUM(${orderItems.qty}) DESC`);

    // ─── Günlük maliyyə hərəkətləri (gəlir) ───────────────────────────────
    const dayLedger = await db
      .select({
        amount: financeLedger.amount,
        type: financeLedger.type,
      })
      .from(financeLedger)
      .where(
        and(
          gte(financeLedger.date, startOfDay),
          lt(financeLedger.date, endOfDay)
        )
      );

    // ─── Günlük xərclər ──────────────────────────────────────────────────
    const dayExpenses = await db
      .select({
        amount: expenses.amount,
      })
      .from(expenses)
      .where(
        and(
          gte(expenses.date, startOfDay),
          lt(expenses.date, endOfDay)
        )
      );

    // ─── Özət ─────────────────────────────────────────────────────────────
    const totalSales = dayOrders.reduce((sum, o) => sum + Number(o.total), 0);
    const totalExpenses = dayExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const totalFinanceIn = dayLedger.filter(l => l.type === "in").reduce((sum, l) => sum + Number(l.amount), 0);
    const costOfGoods = productSales.reduce((sum, product) => sum + Number(product.totalCost ?? 0), 0);
    const [waste] = await db.select({ cost: sql<string>`coalesce(sum(${inventoryLogs.totalCost}), 0)` })
      .from(inventoryLogs).where(and(eq(inventoryLogs.type, 'SPOILAGE'), gte(inventoryLogs.createdAt, startOfDay), lt(inventoryLogs.createdAt, endOfDay)));
    const spoilageCost = Number(waste?.cost ?? 0);
    const ledgerOut = dayLedger.filter(row => row.type === 'out').reduce((sum, row) => sum + Number(row.amount), 0);
    const metrics = dailyEconomics({ sales: totalSales, costOfGoods, expenses: totalExpenses, spoilage: spoilageCost, ledgerIn: totalFinanceIn, ledgerOut });
    const profit = metrics.netProfit;

    return NextResponse.json({
      date: dateParam,
      revenue: roundMoney(totalSales),
      orderCount: dayOrders.length,
      expensesTotal: roundMoney(totalExpenses),
      profit,
      summary: {
        costOfGoods, spoilageCost, grossProfit: metrics.grossProfit, grossMargin: metrics.grossMargin, netMargin: metrics.netMargin, cashFlow: metrics.cashFlow,
        totalSales,
        totalExpenses,
        totalFinanceIn,
        profit,
        orderCount: dayOrders.length,
        productCount: productSales.length,
      },
      orders: dayOrders,
      productSales,
      ledger: dayLedger,
      expenses: dayExpenses,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[daily/stats] GET error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}