// src/app/api/products/fresh/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { products, categories, productImages, productVariants } from '@/lib/db/schema';
import { eq, and, desc, or, gt, sql, SQL } from 'drizzle-orm';
import { z } from 'zod';
import { formatPublicProducts } from '@/lib/utils/productFormatter';
import { visibleCategories, visibleProducts } from '@/lib/db/product-visibility';
import { logger } from '@/lib/logger';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const parsed = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20), offset: z.coerce.number().int().min(0).max(10000).default(0), days: z.coerce.number().int().min(1).max(90).default(7) }).safeParse(Object.fromEntries(searchParams));
    if (!parsed.success) return NextResponse.json({ error: 'Sorğu parametrləri düzgün deyil' }, { status: 400 });
    const { limit, offset } = parsed.data;
    const categorySlug = searchParams.get('categorySlug') || '';
    const days = parsed.data.days;

    const dateThreshold = new Date();
    dateThreshold.setDate(dateThreshold.getDate() - days);
    const dateThresholdISO = dateThreshold.toISOString();

    const whereConditions: SQL[] = [
      visibleProducts!,
      or(
        eq(products.isNewArrival, true),
        gt(products.createdAt, dateThreshold)
      )!,
    ];

    if (categorySlug) {
      const category = await db.query.categories.findFirst({
        where: eq(categories.slug, categorySlug),
        columns: { id: true },
      });
      if (!category) {
        return NextResponse.json({
          products: [],
          pagination: { total: 0, limit, offset, hasMore: false },
          categories: [],
        });
      }
      whereConditions.push(eq(products.categoryId, category.id));
    }

    const finalWhere = and(...whereConditions);

    const [freshProducts, totalRow] = await Promise.all([
      db.query.products.findMany({
        where: finalWhere,
        with: {
          category: { columns: { id: true, name: true, slug: true } },
          images: { orderBy: [productImages.displayOrder], limit: 3 },
          tags: { columns: { tag: true }, limit: 10 },
          variants: { orderBy: [desc(productVariants.isDefault)] },
        },
        orderBy: [desc(products.createdAt)],
        limit,
        offset,
      }),
      db.select({ count: sql<number>`count(*)::int` }).from(products).where(finalWhere),
    ]);

    const total = totalRow[0]?.count ?? 0;

    const categoryIds = [...new Set(freshProducts.map(p => p.categoryId).filter(Boolean))] as string[];
    const freshCategories = categoryIds.length > 0
      ? await db.query.categories.findMany({
          where: visibleCategories,
          columns: { id: true, name: true, slug: true },
        })
      : [];

    const normalizedProducts = formatPublicProducts(freshProducts);

    return NextResponse.json({
      products: normalizedProducts,
      pagination: { total: Number(total), limit, offset, nextOffset: offset + limit, hasMore: offset + limit < Number(total) },
      categories: freshCategories,
      meta: { dateThreshold: dateThresholdISO, daysConsidered: days },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('[API] GET /api/products/fresh error:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'Server xətası', message: 'Təzə məhsulları yükləmək mümkün olmadı' },
      { status: 500 }
    );
  }
}