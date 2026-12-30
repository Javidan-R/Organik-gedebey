import { db } from '@/lib/db';
import { storefrontPresence, orders, orderItems, baskets, products } from '@/lib/db/schema';
import { and, eq, gte, lte, inArray, like, sql } from 'drizzle-orm';
import { ACTIVE_WINDOW_SECONDS, CONFIRMED_ORDER_STATUSES, safeCount, type ActivityScope, type ActivitySummary } from './contracts';

const pending = new Map<string, { until: number; value: Promise<ActivitySummary> }>();
export function invalidateActivitySummaries() { pending.clear(); }
export function getActivitySummary(scope: ActivityScope, path?: string): Promise<ActivitySummary> {
  const key = `${scope}:${path ?? '*'}`;
  const hit = pending.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = readSummary(scope, path).catch(error => { pending.delete(key); throw error; });
  if (pending.size > 1000) pending.clear();
  pending.set(key, { until: Date.now() + 10_000, value });
  return value;
}
async function readSummary(scope: ActivityScope, path?: string): Promise<ActivitySummary> {
  const now = new Date();
  const pathFilter = path ? eq(storefrontPresence.path, path) : scope === 'cart' ? eq(storefrontPresence.path, '/cart')
    : scope === 'baskets' ? like(storefrontPresence.path, '/baskets%') : undefined;
  const slug = path ? decodeURIComponent(path.split('/')[2] ?? '') : undefined;
  const resourceFilter = path?.startsWith('/baskets/') && slug !== 'build'
    ? sql`exists (select 1 from ${orderItems} inner join ${baskets} on ${baskets.id} = ${orderItems.basketId} where ${orderItems.orderId} = ${orders.id} and ${baskets.slug} = ${slug})`
    : path?.startsWith('/products/')
      ? sql`exists (select 1 from ${orderItems} inner join ${products} on ${products.id} = ${orderItems.productId} where ${orderItems.orderId} = ${orders.id} and ${products.slug} = ${slug})`
      : scope === 'baskets' ? sql`exists (select 1 from ${orderItems} where ${orderItems.orderId} = ${orders.id} and ${orderItems.basketId} is not null)` : undefined;
  const [[presence], [purchases], [delivered]] = await Promise.all([
    db.select({ count: sql<number>`count(distinct ${storefrontPresence.sessionHash})` }).from(storefrontPresence)
      .where(and(gte(storefrontPresence.lastSeenAt, new Date(now.getTime() - ACTIVE_WINDOW_SECONDS * 1000)), pathFilter)),
    db.select({ count: sql<number>`count(*)` }).from(orders).where(and(
      gte(orders.createdAt, new Date(now.getTime() - 86_400_000)),
      lte(orders.createdAt, now),
      inArray(orders.status, [...CONFIRMED_ORDER_STATUSES]),
      resourceFilter,
    )),
    /* Bütün zamanların təhvil olunmuş sifarişləri — sosial sübut
       göstəricisi (marketinq). Scope-dan asılı olmayaraq eyni qlobal
       rəqəm qaytarılır. */
    db.select({ count: sql<number>`count(*)` }).from(orders).where(eq(orders.status, 'DELIVERED')),
  ]);
  return { activeSessions: safeCount(presence?.count), confirmedOrders24h: safeCount(purchases?.count), deliveredTotal: safeCount(delivered?.count), activeWindowSeconds: ACTIVE_WINDOW_SECONDS, measuredAt: now.toISOString(), scope, ...(path ? { path } : {}) };
}
