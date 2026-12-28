import { type NextRequest, NextResponse } from 'next/server';
import { and, asc, desc, eq, exists, gt, isNotNull, isNull, lte, gte, or, sql } from 'drizzle-orm';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import { orderItems, orders, products, productVariants, wishlist } from '@/lib/db/schema';
import { getPublicCatalog } from '@/lib/data/catalog';
import { visibleProducts } from '@/lib/db/product-visibility';
import { ACCOUNT_OFFER_LIMIT, buildAccountOffers } from '@/lib/commerce/account-offers';
import { logger } from '@/lib/logger';

const privateHeaders = { 'Cache-Control': 'private, no-store' };

export async function GET(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const at = new Date();
    const hasStock = exists(db.select({ id: productVariants.id }).from(productVariants)
      .where(and(eq(productVariants.productId, products.id), gt(productVariants.stock, 0))));
    const sellable = and(visibleProducts, hasStock);
    const activeDiscount = and(isNotNull(products.discountType), gt(products.discountValue, '0'),
      or(isNull(products.discountStart), lte(products.discountStart, at)),
      or(isNull(products.discountEnd), gte(products.discountEnd, at)));

    const [favorites, purchased, campaigns] = await Promise.all([
      db.select({ productId: wishlist.productId, variantId: wishlist.variantId }).from(wishlist)
        .innerJoin(products, eq(products.id, wishlist.productId))
        .where(and(eq(wishlist.userId, user.id), sellable))
        .orderBy(desc(wishlist.createdAt), asc(wishlist.id)).limit(ACCOUNT_OFFER_LIMIT),
      db.select({ productId: products.id }).from(orders)
        .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
        .innerJoin(products, eq(products.id, orderItems.productId))
        .where(and(eq(orders.userId, user.id), eq(orders.status, 'DELIVERED'), sellable))
        .groupBy(products.id).orderBy(desc(sql`max(${orders.createdAt})`), asc(products.id)).limit(ACCOUNT_OFFER_LIMIT),
      db.select({ productId: products.id }).from(products)
        .where(and(sellable, or(activeDiscount, eq(products.isFeatured, true))))
        .orderBy(desc(sql`coalesce((${activeDiscount}), false)`), desc(products.updatedAt), asc(products.id))
        .limit(ACCOUNT_OFFER_LIMIT * 2),
    ]);

    const ids = [...new Set([...favorites, ...purchased, ...campaigns].map(item => item.productId))];
    if (!ids.length) return NextResponse.json({ offers: [] }, { headers: privateHeaders });

    const catalog = await getPublicCatalog({ ids, limit: ids.length, includeCategories: false });
    const offers = buildAccountOffers(catalog.products,
      new Map(favorites.map(({ productId, variantId }) => [productId, variantId])),
      new Set(purchased.map(({ productId }) => productId)),
      at);
    return NextResponse.json({ offers }, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: privateHeaders });
    }
    logger.error('Account offers failed', { error });
    return NextResponse.json({ error: 'Təkliflər yüklənmədi.' }, { status: 503, headers: privateHeaders });
  }
}
