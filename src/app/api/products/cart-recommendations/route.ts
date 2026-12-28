import { NextResponse } from 'next/server';
import { and, asc, desc, eq, exists, gt, inArray, or, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { orderItems, orders, products, productTags, productVariants } from '@/lib/db/schema';
import { getPublicCatalog } from '@/lib/data/catalog';
import { visibleProducts } from '@/lib/db/product-visibility';
import { BREAKFAST_TAGS } from '@/const';
import { logger } from '@/lib/logger';

const candidateLimit = 10;

export async function GET() {
  try {
    const available = and(visibleProducts, exists(
      db.select({ id: productVariants.id }).from(productVariants)
        .where(and(eq(productVariants.productId, products.id), gt(productVariants.stock, 0))),
    ));
    const newest = () => db.select({ id: products.id }).from(products)
      .where(available).orderBy(desc(products.createdAt), asc(products.id)).limit(candidateLimit);
    const [latest, organic, breakfast, bestsellers] = await Promise.all([
      newest(),
      db.select({ id: products.id }).from(products).where(and(available, eq(products.isOrganic, true)))
        .orderBy(desc(products.createdAt), asc(products.id)).limit(candidateLimit),
      db.select({ id: products.id }).from(products).where(and(available, or(
        exists(db.select({ id: productTags.id }).from(productTags).where(and(
          eq(productTags.productId, products.id), inArray(productTags.tag, [...BREAKFAST_TAGS]),
        ))),
        sql`${products.name} ~* 'bal|qaymaq|pendir|yağ|yumurta|qatıq|süd|kəsmik'`,
      ))).orderBy(desc(products.createdAt), asc(products.id)).limit(candidateLimit),
      db.select({ id: products.id }).from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .innerJoin(products, eq(products.id, orderItems.productId))
        .where(and(available, eq(orders.status, 'DELIVERED')))
        .groupBy(products.id).orderBy(desc(sql`sum(${orderItems.qty})`), asc(products.id)).limit(candidateLimit),
    ]);

    const ids = [...new Set([...latest, ...organic, ...breakfast, ...bestsellers].map(row => row.id))];
    const catalog = ids.length ? await getPublicCatalog({ ids, limit: ids.length, includeCategories: false }) : { products: [] };
    return NextResponse.json({
      products: catalog.products,
      latest: latest.map(row => row.id),
      organic: organic.map(row => row.id),
      breakfast: breakfast.map(row => row.id),
      bestsellers: bestsellers.map(row => row.id),
    }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } });
  } catch (error) {
    logger.error('Cart recommendations failed', { error });
    return NextResponse.json({ error: 'Tövsiyələr yüklənmədi' }, { status: 503 });
  }
}
