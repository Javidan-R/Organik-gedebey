import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, gte, inArray, sql } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { db } from '@/lib/db';
import { orderItems, orders, productImages, productVariants, products } from '@/lib/db/schema';
import { visibleProducts } from '@/lib/db/product-visibility';
import { SALES_STATUSES } from '@/lib/commerce/reporting';
import { logger } from '@/lib/logger';

const headers = { 'Cache-Control': 'private, no-store' };
const HISTORY_DAYS = 30;
const MAX_PRODUCTS = 300;

/**
 * Real DB forecast datapeni: son 30 günün (Bakı vaxtı) gündəlik satışı
 * və cari stok. Proqnoz riyaziyyatı client-də `forecastFromDaily` ilə
 * aparılır — alpha/lead parametrləri sorğu yeniləmədən dəyişə bilir.
 */
export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);

    const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000);
    const dayExpr = sql`to_char(${orders.createdAt} at time zone 'UTC' at time zone 'Asia/Baku', 'YYYY-MM-DD')`;

    const [productRows, stockRows, demandRows, imageRows] = await Promise.all([
      db.select({
        id: products.id,
        name: products.name,
        slug: products.slug,
      }).from(products)
        .where(visibleProducts)
        .orderBy(asc(products.name), asc(products.id))
        .limit(MAX_PRODUCTS),
      db.select({
        productId: productVariants.productId,
        stock: sql<number>`coalesce(sum(${productVariants.stock}), 0)`.mapWith(Number),
      }).from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(visibleProducts)
        .groupBy(productVariants.productId),
      db.select({
        productId: orderItems.productId,
        day: sql<string>`${dayExpr}`,
        qty: sql<number>`sum(${orderItems.qty})`.mapWith(Number),
      }).from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(and(
          inArray(orders.status, [...SALES_STATUSES]),
          gte(orders.createdAt, since),
        ))
        .groupBy(orderItems.productId, dayExpr),
      db.select({
        productId: productImages.productId,
        url: productImages.url,
        displayOrder: productImages.displayOrder,
      }).from(productImages)
        .orderBy(asc(productImages.displayOrder), asc(productImages.id)),
    ]);

    // Baku tarix seriyası — hər gün üçün sabit 30 nöqtə (boş günlər 0).
    const days: string[] = [];
    for (let i = HISTORY_DAYS - 1; i >= 0; i--) {
      days.push(new Date(Date.now() - i * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Baku' }));
    }
    const dayIndex = new Map(days.map((day, index) => [day, index]));

    const stockByProduct = new Map(stockRows.map(row => [row.productId, row.stock]));
    const imageByProduct = new Map<string, string>();
    for (const image of imageRows) {
      if (!imageByProduct.has(image.productId)) imageByProduct.set(image.productId, image.url);
    }
    const demandByProduct = new Map<string, number[]>();
    for (const row of demandRows) {
      if (!row.productId) continue;
      const series = demandByProduct.get(row.productId) ?? new Array<number>(HISTORY_DAYS).fill(0);
      const index = dayIndex.get(row.day);
      if (index !== undefined) series[index] += row.qty;
      demandByProduct.set(row.productId, series);
    }

    return NextResponse.json({
      days,
      historyDays: HISTORY_DAYS,
      products: productRows.map(product => ({
        id: product.id,
        name: product.name,
        slug: product.slug,
        image: imageByProduct.get(product.id) ?? null,
        onHand: stockByProduct.get(product.id) ?? 0,
        daily: demandByProduct.get(product.id) ?? new Array<number>(HISTORY_DAYS).fill(0),
      })),
    }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('[admin/forecast] GET error:', error);
    return NextResponse.json({ error: 'Proqnoz məlumatı yüklənmədi' }, { status: 503, headers });
  }
}
