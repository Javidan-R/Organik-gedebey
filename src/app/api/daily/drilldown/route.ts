// src/app/api/daily/drilldown/route.ts
// KPI drill-down: GET ?from&to&kind=sales|cogs|margin|expense|spoilage|stock
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, AuthError } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { db } from '@/lib/db';
import { orders, orderItems, expenses, inventoryLogs, products, productVariants, categories } from '@/lib/db/schema';
import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { SALES_STATUSES, roundMoney } from '@/lib/commerce/reporting';
import { businessDayRange, isBusinessDate } from '@/lib/commerce/reporting';
import { readDailySettings } from '@/lib/reporting/daily';
import { shiftDate } from '@/lib/operations/contracts';

const headers = { 'Cache-Control': 'private, no-store' };
const kindSchema = z.enum(['sales', 'cogs', 'margin', 'expense', 'spoilage', 'stock']);
const LIMIT = 500;

function bounds(from: string, to: string) {
  if (!isBusinessDate(from) || !isBusinessDate(to) || from > to) throw new RangeError('Tarix aralığı düzgün deyil');
  return { start: businessDayRange(from).start, end: businessDayRange(shiftDate(to, 1)).end };
}

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const params = new URL(request.url).searchParams;
    const kind = kindSchema.parse(params.get('kind'));
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? from;
    const { start, end } = bounds(from, to);

    if (kind === 'sales') {
      const rows = await db.select({
        id: orders.id, orderNumber: orders.orderNumber, customerName: orders.customerName, customerPhone: orders.customerPhone,
        status: orders.status, paymentMethod: orders.paymentMethod, paymentStatus: orders.paymentStatus,
        total: orders.total, discountAmount: orders.discountAmount, deliveryFee: orders.deliveryFee,
        createdAt: orders.createdAt, itemCount: sql<number>`(select count(*) from ${orderItems} where ${orderItems.orderId} = ${orders.id})`,
      }).from(orders)
        .where(and(gte(orders.createdAt, start), lt(orders.createdAt, end), inArray(orders.status, [...SALES_STATUSES])))
        .orderBy(desc(orders.createdAt)).limit(LIMIT);
      return NextResponse.json({ kind, rows: rows.map(r => ({ ...r, total: Number(r.total), discountAmount: Number(r.discountAmount), deliveryFee: Number(r.deliveryFee) })) }, { headers });
    }

    if (kind === 'cogs' || kind === 'margin') {
      const groupByCategory = kind === 'margin';
      const rows = await db.select({
        productId: orderItems.productId,
        productName: orderItems.productName,
        variantName: sql<string | null>`max(${orderItems.variantName})`,
        categoryName: sql<string | null>`max(${categories.name})`,
        qty: sql<number>`sum(${orderItems.qty})`,
        revenue: sql<string>`sum(${orderItems.subtotal})`,
        cogs: sql<string>`sum(coalesce(${orderItems.costAtOrder},0) * ${orderItems.qty})`,
      }).from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .leftJoin(products, eq(orderItems.productId, products.id))
        .leftJoin(categories, eq(products.categoryId, categories.id))
        .where(and(gte(orders.createdAt, start), lt(orders.createdAt, end), inArray(orders.status, [...SALES_STATUSES])))
        .groupBy(orderItems.productId, orderItems.productName, orderItems.variantId, products.categoryId, categories.name)
        .orderBy(sql`sum(${orderItems.subtotal}) desc`).limit(LIMIT);
      const mapped = rows.map(r => {
        const revenue = Number(r.revenue), cogs = Number(r.cogs);
        return {
          productId: r.productId, productName: r.productName, variantName: r.variantName,
          category: groupByCategory ? (r.categoryName ?? 'Kateqoriyasız') : null,
          qty: r.qty, revenue: roundMoney(revenue), cogs: roundMoney(cogs),
          margin: revenue > 0 ? roundMoney((revenue - cogs) / revenue * 100) : null,
          profit: roundMoney(revenue - cogs),
        };
      });
      if (!groupByCategory) return NextResponse.json({ kind, rows: mapped }, { headers });
      // Kateqoriya üzrə cəmləmə
      const byCat = new Map<string, { category: string; qty: number; revenue: number; cogs: number; profit: number }>();
      for (const r of mapped) {
        const key = r.category!;
        const agg = byCat.get(key) ?? { category: key, qty: 0, revenue: 0, cogs: 0, profit: 0 };
        agg.qty += r.qty; agg.revenue += r.revenue; agg.cogs += r.cogs; agg.profit += r.profit;
        byCat.set(key, agg);
      }
      const grouped = [...byCat.values()].map(g => ({ ...g, revenue: roundMoney(g.revenue), cogs: roundMoney(g.cogs), profit: roundMoney(g.profit), margin: g.revenue > 0 ? roundMoney(g.profit / g.revenue * 100) : null })).sort((a, b) => b.revenue - a.revenue);
      return NextResponse.json({ kind, rows: grouped, detail: mapped }, { headers });
    }

    if (kind === 'expense') {
      const [byCategory, list] = await Promise.all([
        db.select({ category: expenses.category, total: sql<string>`sum(${expenses.amount})`, count: sql<number>`count(*)` })
          .from(expenses).where(and(gte(expenses.date, start), lt(expenses.date, end))).groupBy(expenses.category),
        db.select().from(expenses).where(and(gte(expenses.date, start), lt(expenses.date, end))).orderBy(desc(expenses.date)).limit(LIMIT),
      ]);
      return NextResponse.json({
        kind,
        byCategory: byCategory.map(r => ({ category: r.category, total: Number(r.total), count: r.count })),
        rows: list.map(r => ({ ...r, amount: Number(r.amount), date: r.date.toISOString() })),
      }, { headers });
    }

    if (kind === 'spoilage') {
      const [byProduct, list] = await Promise.all([
        db.select({
          productId: inventoryLogs.productId, productName: products.name,
          units: sql<number>`sum(abs(${inventoryLogs.qtyChange}))`,
          cost: sql<string>`coalesce(sum(${inventoryLogs.totalCost}),0)`,
          count: sql<number>`count(*)`,
        }).from(inventoryLogs).leftJoin(products, eq(inventoryLogs.productId, products.id))
          .where(and(eq(inventoryLogs.type, 'SPOILAGE'), gte(inventoryLogs.createdAt, start), lt(inventoryLogs.createdAt, end)))
          .groupBy(inventoryLogs.productId, products.name).orderBy(sql`sum(${inventoryLogs.totalCost}) desc`).limit(LIMIT),
        db.select().from(inventoryLogs).where(and(eq(inventoryLogs.type, 'SPOILAGE'), gte(inventoryLogs.createdAt, start), lt(inventoryLogs.createdAt, end))).orderBy(desc(inventoryLogs.createdAt)).limit(LIMIT),
      ]);
      return NextResponse.json({
        kind,
        byProduct: byProduct.map(r => ({ productId: r.productId, productName: r.productName, units: r.units, cost: roundMoney(Number(r.cost)), count: r.count })),
        rows: list.map(r => ({ ...r, totalCost: r.totalCost === null ? null : Number(r.totalCost), createdAt: r.createdAt.toISOString() })),
      }, { headers });
    }

    // stock: cari stok + yatan mallar
    const config = await readDailySettings();
    const since = shiftDate(to, -config.idleDays);
    const stockExpr = sql<number>`coalesce((select sum(${productVariants.stock}) from ${productVariants} where ${productVariants.productId} = ${products.id}), 0)`;
    const stockRows = await db.select({
      productId: products.id, name: products.name, category: categories.name, supplier: products.supplier,
      stock: stockExpr,
      unit: products.unit,
      lastSale: sql<string | null>`(select max(${orders.createdAt}) from ${orderItems} oi join ${orders} o on o.id = ${orderItems.orderId}
        where ${orderItems.productId} = ${products.id} and o.status in ('CONFIRMED','PREPARING','READY_FOR_DELIVERY','OUT_FOR_DELIVERY','DELIVERED'))`,
      lastPurchase: sql<string | null>`(select max(${inventoryLogs.createdAt}) from ${inventoryLogs}
        where ${inventoryLogs.productId} = ${products.id} and ${inventoryLogs.type} = 'PURCHASE')`,
    }).from(products).leftJoin(categories, eq(products.categoryId, categories.id))
      .where(sql`${stockExpr} > 0`)
      .orderBy(products.name).limit(LIMIT);
    const rows = stockRows.map(r => ({
      ...r,
      lastSale: r.lastSale ? new Date(r.lastSale).toISOString() : null,
      lastPurchase: r.lastPurchase ? new Date(r.lastPurchase).toISOString() : null,
      idle: !r.lastSale || new Date(r.lastSale).toISOString().slice(0, 10) < since,
    }));
    return NextResponse.json({ kind, idleDays: config.idleDays, rows }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof RangeError || error instanceof z.ZodError) return NextResponse.json({ error: 'Sorğu parametrləri düzgün deyil' }, { status: 400 });
    logger.error('[daily/drilldown] GET error:', error);
    return NextResponse.json({ error: 'Detallar yüklənmədi.' }, { status: 500 });
  }
}
