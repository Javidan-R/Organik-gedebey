import 'server-only';
import { unstable_cache } from 'next/cache';
import { getTableColumns } from 'drizzle-orm';
import { db } from '@/lib/db';
import { categories, products } from '@/lib/db/schema';
import { eq, asc, desc, sql, and } from 'drizzle-orm';
import { withDbRetry } from '@/lib/db/retry';
import { visibleCategories, visibleProducts } from '@/lib/db/product-visibility';

export const getCategoryIndex = unstable_cache(async () => {
  const cats = await withDbRetry(() => db.select({
    ...getTableColumns(categories),
    productsCount: sql<number>`count(${products.id})`.mapWith(Number),
  }).from(categories)
    .leftJoin(products, and(eq(products.categoryId, categories.id), visibleProducts))
    .where(visibleCategories)
    .groupBy(categories.id)
    .orderBy(desc(categories.isFeatured), asc(categories.displayOrder), asc(categories.createdAt)),
  { retries: 3, baseDelayMs: 200, maxDelayMs: 2200 });

  return cats.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description ?? undefined,
    image: cat.imageUrl ?? undefined,
    imageUrl: cat.imageUrl ?? undefined,
    color: cat.color,
    icon: cat.icon,
    parentId: cat.parentId,
    displayOrder: cat.displayOrder,
    isFeatured: cat.isFeatured,
    archived: cat.archived,
    productsCount: cat.productsCount,
    _count: { products: cat.productsCount },
  }));
}, ['public-category-index-v2'], { revalidate: 60, tags: ['categories', 'catalog'] });
