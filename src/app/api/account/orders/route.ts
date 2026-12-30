import { NextRequest, NextResponse } from 'next/server';
import { orderOverviewColumns } from '@/lib/db/order-overview';
import { db } from '@/lib/db';
import { orders, orderItems, orderReturns, productImages, basketMedia } from '@/lib/db/schema';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { and, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
const headers = { 'Cache-Control': 'private, no-store' };
const input = z.object({ filter: z.enum(['all','active','completed']).default('all'), page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(50).default(10), orderId: z.uuid().optional(), search: z.string().trim().max(100).optional() });
const active = ['PENDING','CONFIRMED','PREPARING','READY_FOR_DELIVERY','OUT_FOR_DELIVERY'] as const;
const completed = ['DELIVERED','CANCELLED','REFUNDED'] as const;
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const params = input.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!params.success) return NextResponse.json({ error: 'Sifariş filtrləri düzgün deyil' }, { status: 400, headers });
    const { filter, page, limit, orderId, search } = params.data;
    const where = and(eq(orders.userId,user.id), orderId ? eq(orders.id, orderId) : undefined,
      search ? ilike(orders.orderNumber, `%${search.replace(/[\\%_]/g, '\\$&')}%`) : undefined, filter === 'active' ? inArray(orders.status,[...active]) : filter === 'completed' ? inArray(orders.status,[...completed]) : undefined);
    const [rows,[count],[delivered]] = await Promise.all([
      db.select(orderOverviewColumns).from(orders).where(where).orderBy(desc(orders.createdAt),desc(orders.id)).limit(limit).offset((page-1)*limit),
      db.select({ total:sql<number>`count(*)` }).from(orders).where(where),
      /* "İlk 3 sifariş" imtiyazı yalnız DELIVERED sifarişləri sayır */
      db.select({ total:sql<number>`count(*)` }).from(orders).where(and(eq(orders.userId,user.id),eq(orders.status,'DELIVERED'))),
    ]);
    const ids = rows.map(row=>row.id);
    const [items, returns] = ids.length ? await Promise.all([
      db.select({ id: orderItems.id, orderId: orderItems.orderId, productId: orderItems.productId, basketId: orderItems.basketId, productName: orderItems.productName, variantName: orderItems.variantName, qty: orderItems.qty, unit: orderItems.unit, priceAtOrder: orderItems.priceAtOrder, subtotal: orderItems.subtotal }).from(orderItems).where(inArray(orderItems.orderId,ids)),
      db.select({ id: orderReturns.id, orderId: orderReturns.orderId, orderItemId: orderReturns.orderItemId, qty: orderReturns.qty, status: orderReturns.status, reason: orderReturns.reason, createdAt: orderReturns.createdAt }).from(orderReturns).where(inArray(orderReturns.orderId, ids)),
    ]) : [[], []];
    /* Sətir şəkilləri: məhsul → products.images[0], səbət → baskets.images[0].
       Iki yüngül sorğu ilə bütün səhifə üçün bir dəfəyə resolving olunur. */
    const productIds = [...new Set(items.flatMap(item => item.productId ? [item.productId] : []))];
    const basketIds = [...new Set(items.flatMap(item => item.basketId ? [item.basketId] : []))];
    const [productRows, basketRows] = await Promise.all([
      productIds.length ? db.select({ productId: productImages.productId, url: productImages.url, displayOrder: productImages.displayOrder }).from(productImages).where(inArray(productImages.productId, productIds)) : [],
      basketIds.length ? db.select({ basketId: basketMedia.basketId, url: basketMedia.url, displayOrder: basketMedia.displayOrder }).from(basketMedia).where(inArray(basketMedia.basketId, basketIds)) : [],
    ]);
    const firstImage = <T extends { url: string; displayOrder: number | null }>(rows: T[], key: (row: T) => string | null) => {
      const best = new Map<string, { order: number; url: string }>();
      for (const row of rows) {
        const id = key(row);
        if (!id) continue;
        const order = row.displayOrder ?? 0;
        const current = best.get(id);
        if (!current || order < current.order) best.set(id, { order, url: row.url });
      }
      return best;
    };
    const productImage = firstImage(productRows, row => row.productId);
    const basketImage = firstImage(basketRows, row => row.basketId);
    const byOrder = new Map<string,typeof items>();
    for (const item of items) {
      const group = byOrder.get(item.orderId);
      const withImage = { ...item, image: (item.productId && productImage.get(item.productId)?.url) || (item.basketId && basketImage.get(item.basketId)?.url) || null };
      if (group) group.push(withImage);
      else byOrder.set(item.orderId, [withImage]);
    }
    const returnsByOrder = new Map<string, typeof returns>();
    for (const ret of returns) {
      const group = returnsByOrder.get(ret.orderId);
      if (group) group.push(ret);
      else returnsByOrder.set(ret.orderId, [ret]);
    }
    const total = Number(count?.total??0);
    return NextResponse.json({ orders:rows.map(row=>({...row,items:byOrder.get(row.id)??[],returns:returnsByOrder.get(row.id)??[]})), deliveredTotal:Number(delivered?.total??0), pagination:{ page,limit,total,totalPages:Math.ceil(total/limit),hasMore:page*limit<total } },{headers});
  } catch(error) {
    if(error instanceof AuthError)return NextResponse.json({error:error.message},{status:error.status,headers});
    return NextResponse.json({error:'Sifarişlər yüklənmədi. Yenidən cəhd edin.'},{status:503,headers});
  }
}
