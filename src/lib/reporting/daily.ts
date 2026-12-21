// src/lib/reporting/daily.ts
// Dövr-əsaslı günlük/maliyyə hesabatı: tapşırıq 2.1–2.9, 3.1–3.4 üçün server tərəfi hesablama.
import { and, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import {
  orders, orderItems, expenses, financePurchases, financeLedger, inventoryLogs,
} from '@/lib/db/schema';
import { dailySummaries } from '@/lib/db/schema/daily';
import { products, productVariants } from '@/lib/db/schema/products';
import { settings } from '@/lib/db/schema';
import {
  SALES_STATUSES, businessDayRange, roundMoney, dailyEconomics,
} from '@/lib/commerce/reporting';
import { bakuToday, operationRange, shiftDate, percentageChange } from '@/lib/operations/contracts';
import { z } from 'zod';

// ─── Ayarlar (settings cədvəli, 'dailyReport' açarı) ─────────────────────────
export const dailyReportSettingsSchema = z.object({
  budgetPercent: z.number().int().min(0).max(100).default(20),
  marginTarget: z.number().int().min(0).max(100).default(30),
  idleDays: z.number().int().min(1).max(365).default(30),
  monthlySalesTarget: z.number().finite().min(0).max(999999999).default(0),
  expenseRatioLimit: z.number().int().min(1).max(100).default(40),
  marginFloor: z.number().int().min(0).max(100).default(20),
  spoilageLimit: z.number().int().min(0).max(100).default(5),
}).partial();
export type DailyReportSettings = z.infer<typeof dailyReportSettingsSchema>;
export const DEFAULT_DAILY_SETTINGS: Required<DailyReportSettings> = {
  budgetPercent: 20, marginTarget: 30, idleDays: 30, monthlySalesTarget: 0,
  expenseRatioLimit: 40, marginFloor: 20, spoilageLimit: 5,
};
const SETTINGS_KEY = 'dailyReport';

export async function readDailySettings(): Promise<Required<DailyReportSettings>> {
  const [row] = await db.select().from(settings).where(eq(settings.key, SETTINGS_KEY));
  const parsed = dailyReportSettingsSchema.safeParse(row?.value ?? {});
  return { ...DEFAULT_DAILY_SETTINGS, ...(parsed.success ? parsed.data : {}) };
}

// ─── Range validasiyası ──────────────────────────────────────────────────────
export function parseRange(searchParams: URLSearchParams) {
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? bakuToday();
  const range = operationRange(from, to); // atır: RangeError
  if (to > bakuToday()) throw new RangeError('Gələcək tarix seçilə bilməz');
  return range;
}

function dayBounds(from: string, to: string) {
  return { start: businessDayRange(from).start, end: businessDayRange(shiftDate(to, 1)).end };
}
function tsDay(value: Date | string) {
  return new Date(new Date(value).getTime() + 4 * 3_600_000).toISOString().slice(0, 10);
}

// ─── Əsas aralıq hesabatı ────────────────────────────────────────────────────
type DayRow = {
  day: string; revenue: number; grossSales: number; discount: number; delivery: number; coupon: number;
  orders: number; customers: number; cogs: number; expenses: number; spoilage: number; purchases: number;
  ledgerIn: number; ledgerOut: number; salesReceived: number; refunds: number;
  avgTicket: number; netProfit: number; netMargin: number | null; grossMargin: number | null;
};

async function rangeDays(from: string, to: string): Promise<DayRow[]> {
  const { start, end } = dayBounds(from, to);
  const dayExpr = sql<string>`to_char(${orders.createdAt} + interval '4 hours','YYYY-MM-DD')`;
  const [salesRows, expenseRows, spoilageRows, purchaseRows, ledgerRows, orderCountRows] = await Promise.all([
    db.select({
      day: dayExpr,
      revenue: sql<string>`coalesce(sum(${orders.total}),0)`,
      discount: sql<string>`coalesce(sum(${orders.discountAmount}),0)`,
      delivery: sql<string>`coalesce(sum(${orders.deliveryFee}),0)`,
      coupon: sql<string>`coalesce(sum(${orders.couponDiscount}),0)`,
      orders: sql<number>`count(*)`,
      customers: sql<number>`count(distinct coalesce(${orders.userId}::text, ${orders.customerPhone}, ${orders.id}::text))`,
    }).from(orders)
      .where(and(gte(orders.createdAt, start), lt(orders.createdAt, end), inArray(orders.status, [...SALES_STATUSES])))
      .groupBy(dayExpr),
    db.select({ day: sql<string>`to_char(${expenses.date} + interval '4 hours','YYYY-MM-DD')`, total: sql<string>`coalesce(sum(${expenses.amount}),0)` })
      .from(expenses).where(and(gte(expenses.date, start), lt(expenses.date, end))).groupBy(sql`1`),
    db.select({ day: sql<string>`to_char(${inventoryLogs.createdAt} + interval '4 hours','YYYY-MM-DD')`, total: sql<string>`coalesce(sum(${inventoryLogs.totalCost}),0)` })
      .from(inventoryLogs).where(and(eq(inventoryLogs.type, 'SPOILAGE'), gte(inventoryLogs.createdAt, start), lt(inventoryLogs.createdAt, end))).groupBy(sql`1`),
    db.select({ day: sql<string>`to_char(${financePurchases.date} + interval '4 hours','YYYY-MM-DD')`, total: sql<string>`coalesce(sum(${financePurchases.unitCost} * ${financePurchases.qty}),0)` })
      .from(financePurchases).where(and(gte(financePurchases.date, start), lt(financePurchases.date, end))).groupBy(sql`1`),
    db.select({
      day: sql<string>`to_char(${financeLedger.date} + interval '4 hours','YYYY-MM-DD')`,
      incoming: sql<string>`coalesce(sum(${financeLedger.amount}) filter (where ${financeLedger.type}='in'),0)`,
      outgoing: sql<string>`coalesce(sum(${financeLedger.amount}) filter (where ${financeLedger.type}='out'),0)`,
      salesIn: sql<string>`coalesce(sum(${financeLedger.amount}) filter (where ${financeLedger.type}='in' and ${financeLedger.refKind}='order'),0)`,
      refunds: sql<string>`coalesce(sum(${financeLedger.amount}) filter (where ${financeLedger.type}='out' and ${financeLedger.refKind}='order'),0)`,
    }).from(financeLedger).where(and(gte(financeLedger.date, start), lt(financeLedger.date, end))).groupBy(sql`1`),
    // Maya: yalnız satış statuslu sifarişlərin sətirləri
    db.select({
      day: dayExpr,
      cogs: sql<string>`coalesce(sum(coalesce(${orderItems.costAtOrder},0) * ${orderItems.qty}),0)`,
    }).from(orderItems).innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(gte(orders.createdAt, start), lt(orders.createdAt, end), inArray(orders.status, [...SALES_STATUSES])))
      .groupBy(dayExpr),
  ]);
  const byDay = new Map<string, Partial<DayRow>>();
  const slot = (day: string) => {
    const row = byDay.get(day) ?? {};
    byDay.set(day, row);
    return row;
  };
  for (const r of salesRows) Object.assign(slot(r.day), {
    revenue: Number(r.revenue), grossSales: Number(r.revenue) + Number(r.discount),
    discount: Number(r.discount), delivery: Number(r.delivery), coupon: Number(r.coupon),
    orders: r.orders, customers: r.customers,
  });
  for (const r of expenseRows) slot(r.day).expenses = Number(r.total);
  for (const r of spoilageRows) slot(r.day).spoilage = Number(r.total);
  for (const r of purchaseRows) slot(r.day).purchases = Number(r.total);
  for (const r of ledgerRows) Object.assign(slot(r.day), {
    ledgerIn: Number(r.incoming), ledgerOut: Number(r.outgoing), salesReceived: Number(r.salesIn), refunds: Number(r.refunds),
  });
  for (const r of orderCountRows) slot(r.day).cogs = Number(r.cogs);

  // Boş günləri doldur
  const days: DayRow[] = [];
  for (let d = from; d <= to; d = shiftDate(d, 1)) {
    const p = byDay.get(d) ?? {};
    const revenue = p.revenue ?? 0, expensesTotal = p.expenses ?? 0, spoilage = p.spoilage ?? 0, cogs = p.cogs ?? 0;
    const econ = dailyEconomics({ sales: revenue, costOfGoods: cogs, expenses: expensesTotal, spoilage, ledgerIn: p.ledgerIn ?? 0, ledgerOut: p.ledgerOut ?? 0 });
    days.push({
      day: d, revenue: roundMoney(revenue), grossSales: roundMoney(p.grossSales ?? revenue), discount: roundMoney(p.discount ?? 0),
      delivery: roundMoney(p.delivery ?? 0), coupon: roundMoney(p.coupon ?? 0), orders: p.orders ?? 0, customers: p.customers ?? 0,
      cogs: roundMoney(cogs), expenses: roundMoney(expensesTotal), spoilage: roundMoney(spoilage), purchases: roundMoney(p.purchases ?? 0),
      ledgerIn: roundMoney(p.ledgerIn ?? 0), ledgerOut: roundMoney(p.ledgerOut ?? 0),
      salesReceived: roundMoney(p.salesReceived ?? 0), refunds: roundMoney(p.refunds ?? 0),
      avgTicket: p.orders ? roundMoney(revenue / p.orders) : 0,
      netProfit: econ.netProfit, netMargin: econ.netMargin, grossMargin: econ.grossMargin,
    });
  }
  return days;
}

function totals(days: DayRow[]) {
  const sum = (key: keyof DayRow) => roundMoney(days.reduce((t, d) => t + (Number(d[key]) || 0), 0));
  const revenue = sum('revenue');
  const cogs = sum('cogs');
  const expensesTotal = sum('expenses');
  const spoilage = sum('spoilage');
  const econ = dailyEconomics({
    sales: revenue, costOfGoods: cogs, expenses: expensesTotal, spoilage,
    ledgerIn: sum('ledgerIn'), ledgerOut: sum('ledgerOut'),
  });
  const orders = days.reduce((t, d) => t + d.orders, 0);
  return {
    revenue, grossSales: sum('grossSales'), discount: sum('discount'), delivery: sum('delivery'), coupon: sum('coupon'),
    orders, customers: days.reduce((t, d) => t + d.customers, 0), cogs, expenses: expensesTotal, spoilage,
    purchases: sum('purchases'), ledgerIn: sum('ledgerIn'), ledgerOut: sum('ledgerOut'),
    salesReceived: sum('salesReceived'), refunds: sum('refunds'),
    avgTicket: orders ? roundMoney(revenue / orders) : 0,
    grossProfit: econ.grossProfit, netProfit: econ.netProfit, cashFlow: econ.cashFlow,
    grossMargin: econ.grossMargin, netMargin: econ.netMargin,
    expenseRatio: revenue > 0 ? roundMoney(expensesTotal / revenue * 100) : null,
    spoilageRatio: sum('purchases') > 0 ? roundMoney(spoilage / sum('purchases') * 100) : (revenue > 0 ? roundMoney(spoilage / revenue * 100) : null),
  };
}

// ─── Xəbərdarlıqlar (2.9) ────────────────────────────────────────────────────
export type ReportAlert = { level: 'red' | 'yellow' | 'blue'; code: string; title: string; detail: string; tab: string };
function buildAlerts(t: ReturnType<typeof totals>, config: Required<DailyReportSettings>, closedLatest: string | null, today: string, idleProducts: string[]): ReportAlert[] {
  const alerts: ReportAlert[] = [];
  if (t.netProfit < 0) alerts.push({ level: 'red', code: 'loss', title: 'ZƏRƏRDƏSƏN', detail: `Xalis mənfəət ${t.netProfit} ₼ mənfidir. Xərc və maya strukturunu yoxlayın.`, tab: 'summary' });
  if (t.netMargin !== null && t.netMargin < config.marginFloor) alerts.push({ level: 'yellow', code: 'margin', title: 'Marja aşağı', detail: `Xalis marja ${t.netMargin}% (hədəf minimum ${config.marginFloor}%).`, tab: 'summary' });
  if (t.expenseRatio !== null && t.expenseRatio > config.expenseRatioLimit) alerts.push({ level: 'yellow', code: 'expenses', title: 'Xərc yüksək', detail: `Xərc/satış nisbəti ${t.expenseRatio}% (limit ${config.expenseRatioLimit}%).`, tab: 'expenses' });
  if (t.spoilageRatio !== null && t.spoilageRatio > config.spoilageLimit) alerts.push({ level: 'red', code: 'spoilage', title: 'Xarab çox', detail: `Xarab nisbəti ${t.spoilageRatio}% (limit ${config.spoilageLimit}%).`, tab: 'spoilage' });
  if (idleProducts.length) alerts.push({ level: 'blue', code: 'idle', title: 'Yatan mal', detail: `${idleProducts.length} məhsul ${config.idleDays}+ gün satılmayıb: ${idleProducts.slice(0, 5).join(', ')}${idleProducts.length > 5 ? '…' : ''}`, tab: 'stock' });
  if (closedLatest !== today) alerts.push({ level: 'blue', code: 'unclosed', title: 'Gün bağlanmayıb', detail: `${today} tarixi üçün gün sonu qeydi yoxdur.`, tab: 'closing' });
  return alerts;
}

// ─── Büdcə / proqnoz (2.8, 3.4) ──────────────────────────────────────────────
function forecast(monthDays: DayRow[], today: string) {
  const mtd = monthDays.filter(d => d.day <= today);
  const elapsed = mtd.length;
  const daysInMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
  const remaining = Math.max(0, daysInMonth - elapsed);
  // Son 30 gün orta günlük satış (lin-interpolyasiya olmadan, sadə orta)
  const window30 = monthDays.slice(-30);
  const avgRevenue = window30.length ? window30.reduce((t, d) => t + d.revenue, 0) / window30.length : 0;
  const mtdRevenue = mtd.reduce((t, d) => t + d.revenue, 0);
  const projectedRevenue = roundMoney(mtdRevenue + avgRevenue * remaining);
  // Xətti reqressiya trendi (gün indeksinə görə)
  const n = mtd.length;
  let slope = 0;
  if (n > 1) {
    const xs = mtd.map((_, i) => i), ys = mtd.map(d => d.revenue);
    const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    const num = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0);
    const den = xs.reduce((t, x) => t + (x - mx) ** 2, 0);
    slope = den ? num / den : 0;
  }
  return { daysInMonth, elapsed, remaining, avgDailyRevenue: roundMoney(avgRevenue), mtdRevenue: roundMoney(mtdRevenue), projectedRevenue, trendSlope: roundMoney(slope) };
}

// ─── Yatan mal (2.8) ─────────────────────────────────────────────────────────
async function idleProducts(config: Required<DailyReportSettings>, today: string) {
  const since = shiftDate(today, -config.idleDays);
  const stockExpr = sql<number>`coalesce((select sum(${productVariants.stock}) from ${productVariants} where ${productVariants.productId} = ${products.id}), 0)`;
  const rows = await db.select({
    id: products.id, name: products.name,
    lastSale: sql<string | null>`(select max(${orders.createdAt}) from ${orderItems} oi join ${orders} o on o.id = ${orderItems.orderId}
      where ${orderItems.productId} = ${products.id} and o.status in ('CONFIRMED','PREPARING','READY_FOR_DELIVERY','OUT_FOR_DELIVERY','DELIVERED'))`,
  }).from(products).where(sql`${stockExpr} > 0`);
  return rows.filter(r => {
    if (!r.lastSale) return true;
    return tsDay(r.lastSale) < since;
  }).map(r => r.name).slice(0, 20);
}

// ─── Public API ──────────────────────────────────────────────────────────────
export async function dailyRangeReport(from: string, to: string) {
  const range = operationRange(from, to);
  if (to > bakuToday()) throw new RangeError('Gələcək tarix seçilə bilməz');
  const today = bakuToday();
  const config = await readDailySettings();
  const [days, prevDays, monthDays, closedRows, idle] = await Promise.all([
    rangeDays(from, to),
    rangeDays(shiftDate(from, -range.days), shiftDate(from, -1)),
    rangeDays(`${today.slice(0, 7)}-01`, today),
    db.select({ day: dailySummaries.date }).from(dailySummaries).orderBy(sql`${dailySummaries.date} desc`).limit(1),
    idleProducts(config, today),
  ]);
  const t = totals(days);
  const pt = totals(prevDays);
  const kpis = {
    revenue: { value: t.revenue, previous: pt.revenue, change: percentageChange(t.revenue, pt.revenue) },
    orders: { value: t.orders, previous: pt.orders, change: percentageChange(t.orders, pt.orders) },
    netProfit: { value: t.netProfit, previous: pt.netProfit, change: percentageChange(t.netProfit, pt.netProfit) },
    avgTicket: { value: t.avgTicket, previous: pt.avgTicket, change: percentageChange(t.avgTicket, pt.avgTicket) },
    grossMargin: { value: t.grossMargin, previous: pt.grossMargin, change: t.grossMargin !== null && pt.grossMargin ? roundMoney(t.grossMargin - pt.grossMargin) : null },
    netMargin: { value: t.netMargin, previous: pt.netMargin, change: t.netMargin !== null && pt.netMargin ? roundMoney(t.netMargin - pt.netMargin) : null },
    expenses: { value: t.expenses, previous: pt.expenses, change: percentageChange(t.expenses, pt.expenses) },
    spoilage: { value: t.spoilage, previous: pt.spoilage, change: percentageChange(t.spoilage, pt.spoilage) },
    customers: { value: t.customers, previous: pt.customers, change: percentageChange(t.customers, pt.customers) },
  };
  const monthNet = totals(monthDays).netProfit;
  const proj = forecast(monthDays, today);
  const budgetPercent = config.budgetPercent;
  const available = Math.max(0, monthNet);
  const budget = Number((BigInt(Math.round(available * 100)) * BigInt(budgetPercent) + 50n) / 100n) / 100;
  const closedLatest = closedRows[0] ? String(closedRows[0].day).slice(0, 10) : null;
  return {
    from, to, days: range.days, today,
    totals: t, kpis, daily: days,
    comparison: { previousFrom: shiftDate(from, -range.days), previousTo: shiftDate(from, -1), totals: pt },
    alerts: buildAlerts(t, config, closedLatest, today, idle),
    budget: { monthNet: roundMoney(monthNet), percent: budgetPercent, newStockBudget: roundMoney(budget), reserve: roundMoney(available - budget), isLoss: monthNet < 0 },
    forecast: { ...proj, target: config.monthlySalesTarget, targetProgress: config.monthlySalesTarget > 0 ? roundMoney(Math.min(100, proj.mtdRevenue / config.monthlySalesTarget * 100)) : null },
    settings: config,
    lockedThrough: closedLatest,
    idleProducts: idle,
  };
}
