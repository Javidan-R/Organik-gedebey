import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { orders, orderItems, expenses, financePurchases, financeAccounts, financeLedger, inventoryLogs } from '@/lib/db/schema';
import { dailySummaries } from '@/lib/db/schema/daily';
import { eq, and, sql, gte, lt, inArray } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { SALES_STATUSES, isBusinessDate, businessDayRange, businessHour, roundMoney, dailyEconomics } from '@/lib/commerce/reporting';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const date = new URL(request.url).searchParams.get('date') ?? '';
    if (!isBusinessDate(date)) return NextResponse.json({ error: 'Tarix düzgün deyil (YYYY-MM-DD)' }, { status: 400 });
    const { start, end } = businessDayRange(date);
    // Independent reads run together. A failed financial query fails the report instead of inventing zeros.
    const [savedRows, rawOrders, purchaseRows, expenseRows, balances, stockRows, ledgerRows] = await Promise.all([
      db.select().from(dailySummaries).where(eq(dailySummaries.date, date)),
      db.select().from(orders).where(and(gte(orders.createdAt, start), lt(orders.createdAt, end))).orderBy(orders.createdAt),
      db.select({ total: sql<string>`coalesce(sum(${financePurchases.unitCost} * ${financePurchases.qty}), 0)` }).from(financePurchases).where(and(gte(financePurchases.date, start), lt(financePurchases.date, end))),
      db.select({ total: sql<string>`coalesce(sum(${expenses.amount}), 0)` }).from(expenses).where(and(gte(expenses.date, start), lt(expenses.date, end))),
      db.select({ id: financeAccounts.id, name: financeAccounts.name, type: financeAccounts.type, balance: sql<string>`coalesce(sum(case when ${financeLedger.type} = 'in' then ${financeLedger.amount} when ${financeLedger.type} = 'out' then -${financeLedger.amount} else 0 end), 0)` }).from(financeAccounts).leftJoin(financeLedger, and(eq(financeLedger.accountId, financeAccounts.id), lt(financeLedger.date, end))).where(inArray(financeAccounts.type, ['cash', 'pos', 'bank'])).groupBy(financeAccounts.id, financeAccounts.name, financeAccounts.type),
      db.select({
        type: inventoryLogs.type,
        units: sql<number>`sum(abs(${inventoryLogs.qtyChange}))`,
        value: sql<string>`coalesce(sum(${inventoryLogs.totalCost}),0)`,
        unpriced: sql<number>`count(*) filter (where ${inventoryLogs.totalCost} is null)`,
      }).from(inventoryLogs).where(and(gte(inventoryLogs.createdAt,start), lt(inventoryLogs.createdAt,end),
        inArray(inventoryLogs.type,['PURCHASE','SPOILAGE']))).groupBy(inventoryLogs.type),
      db.select({
        incoming: sql<string>`coalesce(sum(${financeLedger.amount}) filter (where ${financeLedger.type} = 'in'),0)`,
        outgoing: sql<string>`coalesce(sum(${financeLedger.amount}) filter (where ${financeLedger.type} = 'out'),0)`,
        salesIn: sql<string>`coalesce(sum(${financeLedger.amount}) filter (where ${financeLedger.type} = 'in' and ${financeLedger.refKind} = 'order'),0)`,
        refunds: sql<string>`coalesce(sum(${financeLedger.amount}) filter (where ${financeLedger.type} = 'out' and ${financeLedger.refKind} = 'order'),0)`,
      }).from(financeLedger).where(and(gte(financeLedger.date,start), lt(financeLedger.date,end))),
    ]);
    const salesOrders = rawOrders.filter(order => (SALES_STATUSES as readonly string[]).includes(order.status));
    const salesIds = new Set(salesOrders.map(order => order.id));
    const items = rawOrders.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, rawOrders.map(order => order.id))) : [];
    const itemsByOrder = new Map<string, typeof items>();
    const products = new Map<string, { productName: string; totalQty: number; totalRevenue: number }>();
    let costOfGoods = 0;
    let unpricedSalesLines = 0;
    for (const item of items) {
      const group = itemsByOrder.get(item.orderId) ?? [];
      group.push(item); itemsByOrder.set(item.orderId, group);
      if (!salesIds.has(item.orderId)) continue;
      if (item.costAtOrder == null) unpricedSalesLines++;
      costOfGoods += Number(item.costAtOrder ?? 0) * item.qty;
      const key = item.productId ?? item.productName;
      const product = products.get(key) ?? { productName: item.productName, totalQty: 0, totalRevenue: 0 };
      product.totalQty += item.qty; product.totalRevenue += Number(item.subtotal);
      products.set(key, product);
    }
    const enrichedOrders = rawOrders.map(order => ({ ...order, items: itemsByOrder.get(order.id) ?? [] }));
    const sum = (field: 'total' | 'discountAmount' | 'deliveryFee' | 'couponDiscount') => roundMoney(salesOrders.reduce((total, order) => total + Number(order[field] ?? 0), 0));
    const salesTotal = sum('total');
    const purchasesTotal = Number(purchaseRows[0]?.total ?? 0);
    const expensesTotal = Number(expenseRows[0]?.total ?? 0);
    const spoilage = stockRows.find(row => row.type === 'SPOILAGE');
    const intake = stockRows.find(row => row.type === 'PURCHASE');
    const ledgerIn = Number(ledgerRows[0]?.incoming ?? 0);
    const ledgerOut = Number(ledgerRows[0]?.outgoing ?? 0);
    const salesReceived = Number(ledgerRows[0]?.salesIn ?? 0);
    const refundsPaid = Number(ledgerRows[0]?.refunds ?? 0);
    const spoilageCost = Number(spoilage?.value ?? 0);
    const metrics = dailyEconomics({ sales: salesTotal, costOfGoods, expenses: expensesTotal, spoilage: spoilageCost, ledgerIn, ledgerOut });
    const customerCount = new Set(salesOrders.map(order => order.userId ?? order.customerPhone ?? order.id)).size;
    const hourlySales = Array.from({ length: 24 }, (_, hour) => ({ hour, label: `${String(hour).padStart(2, '0')}:00`, sales: 0, orders: 0 }));
    for (const order of salesOrders) {
      const bucket = hourlySales[businessHour(order.createdAt)];
      bucket.sales = roundMoney(bucket.sales + Number(order.total)); bucket.orders++;
    }
    const paymentTotal = (method: string) => roundMoney(salesOrders.filter(order => order.paymentMethod === method).reduce((total, order) => total + Number(order.total), 0));
    const systemBalances = balances.map(balance => ({ ...balance, balance: Number(balance.balance) }));
    const saved = savedRows[0] ?? null;
    const kassaReal = saved ? Number(saved.realCashEnd) + Number(saved.realPos) + Number(saved.realBank) : 0;
    return NextResponse.json({ date, saved, orders: enrichedOrders, activity: {
      total: rawOrders.length,
      pending: rawOrders.filter(order => order.status === 'PENDING').length,
      delivered: rawOrders.filter(order => order.status === 'DELIVERED').length,
      cancelled: rawOrders.filter(order => order.status === 'CANCELLED').length,
      refunded: rawOrders.filter(order => order.status === 'REFUNDED').length,
      open: rawOrders.filter(order => !['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status)).length,
    }, system: {
      salesTotal, orderCount: salesOrders.length, customerCount, purchasesTotal, expensesTotal,
      costOfGoods: roundMoney(costOfGoods),
      systemProfit: metrics.netProfit, cashFlow: metrics.cashFlow,
      grossProfit: metrics.grossProfit, grossMargin: metrics.grossMargin, netMargin: metrics.netMargin,
      ledgerIn, ledgerOut, salesReceived, refundsPaid, unpricedSalesLines, spoilageCost,
      spoilageUnits: Number(spoilage?.units ?? 0), unpricedSpoilage: Number(spoilage?.unpriced ?? 0),
      intakeUnits: Number(intake?.units ?? 0), intakeCost: Number(intake?.value ?? 0), unpricedIntake: Number(intake?.unpriced ?? 0),
      avgTicket: salesOrders.length ? roundMoney(salesTotal / salesOrders.length) : 0,
      totalDiscount: sum('discountAmount'), totalDelivery: sum('deliveryFee'), totalCoupon: sum('couponDiscount'),
      cashPayments: paymentTotal('CASH_ON_DELIVERY'), cardPayments: paymentTotal('CARD'), bankPayments: paymentTotal('BANK_TRANSFER'),
      systemBalances, productBreakdown: [...products.values()].map(product => ({ ...product, totalRevenue: roundMoney(product.totalRevenue) })).sort((a, b) => b.totalRevenue - a.totalRevenue), hourlySales,
    }, computed: {
      diffSales: saved ? roundMoney(Number(saved.realSales) - salesReceived) : 0,
      diffCustomers: saved ? Number(saved.realCustomers) - customerCount : 0,
      diffKassa: saved ? roundMoney(kassaReal - systemBalances.reduce((sum, balance) => sum + balance.balance, 0)) : 0,
      realProfit: saved ? roundMoney(Number(saved.realSales) - Number(saved.realPurchases) - Number(saved.realExpenses)) : 0,
      kassaReal: roundMoney(kassaReal),
    } }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    logger.error('[daily-summary] GET error:', error);
    return NextResponse.json({ error: 'Hesabat yüklənmədi. Yenidən cəhd edin.' }, { status: 500 });
  }
}

// ─── PUT (upsert) ────────────────────────────────────────────────────────────
const upsertSchema = z.object({
  date: z.string().refine(isBusinessDate, 'Tarix düzgün deyil'),
  expectedUpdatedAt: z.iso.datetime().nullable().optional(),
  realCustomers: z.number().int().min(0).max(2147483647).optional(),
  realSales: z.number().finite().min(0).max(9999999999.99).optional(),
  realPurchases: z.number().finite().min(0).max(9999999999.99).optional(),
  realExpenses: z.number().finite().min(0).max(9999999999.99).optional(),
  realCashStart: z.number().finite().min(0).max(9999999999.99).optional(),
  realCashEnd: z.number().finite().min(0).max(9999999999.99).optional(),
  realPos: z.number().finite().min(0).max(9999999999.99).optional(),
  realBank: z.number().finite().min(0).max(9999999999.99).optional(),
  note: z.string().max(5000).optional(),
});

export async function PUT(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    await requireCsrf(request);
    const body = await request.json().catch(() => null);
    const parsed = upsertSchema.parse(body);

    // Numeric columns use decimal strings; omitted fields must preserve existing values.
    const { date, expectedUpdatedAt, realCustomers, note, ...money } = parsed;
    const values = {
      date, userId: user.id, updatedAt: new Date(),
      ...(realCustomers !== undefined ? { realCustomers } : {}),
      ...(note !== undefined ? { note } : {}),
      ...Object.fromEntries(Object.entries(money).map(([key, value]) => [key, value?.toFixed(2)])),
    };
    const insert = db.insert(dailySummaries).values(values);
    const [result] = expectedUpdatedAt === null
      ? await insert.onConflictDoNothing({ target: dailySummaries.date }).returning()
      : expectedUpdatedAt
        ? await db.update(dailySummaries).set(values).where(and(eq(dailySummaries.date, date),
          eq(dailySummaries.updatedAt, new Date(expectedUpdatedAt)))).returning()
        : await insert.onConflictDoUpdate({ target: dailySummaries.date, set: values }).returning();
    if (!result) return NextResponse.json({ error: 'Bu tarix üzrə qeyd dəyişib. Hesabatı yeniləyib məlumatları yoxlayın.' }, { status: 409 });
    return NextResponse.json(result);

  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
    }
    logger.error('[daily-summary] PUT error:', error);
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}