// src/app/api/products/upcoming/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { products, productImages, productTags, productVariants } from '@/lib/db/schema';
import { eq, and, desc, exists, sql } from 'drizzle-orm';
import { z } from 'zod';
import { formatPublicProducts } from '@/lib/utils/productFormatter';
import { visibleProducts } from '@/lib/db/product-visibility';
import { logger } from '@/lib/logger';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const parsed = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20), offset: z.coerce.number().int().min(0).max(10000).default(0), days: z.coerce.number().int().min(1).max(90).default(7) }).safeParse(Object.fromEntries(searchParams));
    if (!parsed.success) return NextResponse.json({ error: 'Sorğu parametrləri düzgün deyil' }, { status: 400 });
    const { limit, offset } = parsed.data;

    const whereCondition = and(
      visibleProducts,
      exists(
        db.select({ id: productTags.id })
          .from(productTags)
          .where(and(
            eq(productTags.productId, products.id),
            eq(productTags.tag, 'upcoming')
          ))
      )
    );

    const [upcomingProducts, totalRow] = await Promise.all([
      db.query.products.findMany({
        where: whereCondition,
        with: {
          category: { columns: { id: true, name: true, slug: true } },
          images: { orderBy: [productImages.displayOrder], limit: 1 },
          tags: { columns: { tag: true }, limit: 10 },
          variants: { orderBy: [desc(productVariants.isDefault)] },
        },
        orderBy: [desc(products.createdAt)],
        limit,
        offset,
      }),
      db.select({ count: sql<number>`count(*)::int` }).from(products).where(whereCondition),
    ]);

    const total = totalRow[0]?.count ?? 0;

    const normalizedProducts = formatPublicProducts(upcomingProducts);

    return NextResponse.json({
      products: normalizedProducts,
      pagination: { total: Number(total), limit, offset, nextOffset: offset + limit, hasMore: offset + limit < Number(total) },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('[API] GET /api/products/upcoming error:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'Server xətası', message: 'Gələcək məhsulları yükləmək mümkün olmadı' },
      { status: 500 }
    );
  }
}