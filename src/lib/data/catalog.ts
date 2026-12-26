import { cache } from 'react';
import { db } from '@/lib/db';
import { products, categories, productImages, productVariants, productTags, reviews } from '@/lib/db/schema';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { formatPublicProducts } from '@/lib/utils/productFormatter';
import { groupBy } from '@/lib/utils/groupBy';
import { withDbRetry } from '@/lib/db/retry';

export const getPublicCategory = cache(async (slug: string) => {
  if (!slug || slug.length > 180) return null;
  const [category] = await withDbRetry(() => db.select({
    id: categories.id,
    name: categories.name,
    slug: categories.slug,
    description: categories.description,
    imageUrl: categories.imageUrl,
    metaTitle: categories.metaTitle,
    metaDescription: categories.metaDescription,
    metaKeywords: categories.metaKeywords,
  }).from(categories).where(and(
    eq(categories.slug, slug), eq(categories.isActive, true), eq(categories.archived, false),
  )).limit(1));
  return category ?? null;
});

export type CatalogOptions = { page?: number; limit?: number; search?: string; categoryId?: string; featured?: boolean; id?: string; slug?: string; ids?: string[]; includeAllCategories?: boolean; includeCategories?: boolean };

/** Shared SSR/API read model. Relations are fetched in batches, never once per product. */
export async function getPublicCatalog({ page = 1, limit = 100, search, categoryId, featured, id, slug, ids: requestedIds, includeAllCategories = true, includeCategories = true }: CatalogOptions = {}) {
  const filter = and(sql`${products.archived} = false`,
    id ? eq(products.id, id) : undefined, requestedIds ? inArray(products.id, requestedIds) : undefined, slug ? eq(products.slug, slug) : undefined,
    categoryId ? eq(products.categoryId, categoryId) : undefined,
    featured ? eq(products.isFeatured, true) : undefined,
    search ? or(ilike(products.name, `%${search.replace(/[\\%_]/g, '\\$&')}%`), ilike(products.shortDescription, `%${search.replace(/[\\%_]/g, '\\$&')}%`)) : undefined);
  // Count the same products that a category link can show, across all catalog pages.
  const categoryCounts = db.select({
    categoryId: products.categoryId,
    total: sql<string>`count(*)`.as('product_count'),
  }).from(products).where(and(sql`${products.archived} = false`,
    !includeAllCategories && categoryId ? eq(products.categoryId, categoryId) : undefined,
  )).groupBy(products.categoryId).as('category_counts');

  const pageQuery = () => db.select({ product: products, category: categories }).from(products)
    .leftJoin(categories, and(eq(categories.id, products.categoryId),
      eq(categories.archived, false), eq(categories.isActive, true)))
    .where(filter).orderBy(desc(products.createdAt), asc(products.id)).limit(limit).offset((page - 1) * limit);

  /* Neon soyuq başlanğıc timeout-larına qarşı retry —
     hər iki mərhələ ayrıca protect olunur. */
  const retry = { retries: 3, baseDelayMs: 200, maxDelayMs: 2200 } as const;
  const [rows, categoryResults, [count]] = await withDbRetry(() => Promise.all([
    pageQuery(),
    includeCategories ? db.select({ category: categories, total: categoryCounts.total }).from(categories)
      .leftJoin(categoryCounts, eq(categoryCounts.categoryId, categories.id))
      .where(and(eq(categories.archived, false), eq(categories.isActive, true),
      includeAllCategories ? undefined : categoryId ? eq(categories.id, categoryId) : inArray(categories.id, db.select({ id: products.categoryId }).from(products).where(filter)),
    )).orderBy(asc(categories.displayOrder), asc(categories.name), asc(categories.id)) : Promise.resolve([]),
    id || slug ? Promise.resolve([]) : db.select({ total: sql<number>`count(*)` }).from(products).where(filter),
  ]), retry);
  const ids = rows.map(({ product }) => product.id);
  const [images, variants, tags, approvedReviews] = ids.length ? await withDbRetry(() => Promise.all([
    db.select().from(productImages).where(inArray(productImages.productId, ids)).orderBy(asc(productImages.displayOrder)),
    db.select().from(productVariants).where(inArray(productVariants.productId, ids)).orderBy(desc(productVariants.isDefault), asc(productVariants.createdAt)),
    db.select().from(productTags).where(inArray(productTags.productId, ids)),
    db.select({ id: reviews.id, productId: reviews.productId, rating: reviews.rating, comment: reviews.comment, isApproved: reviews.isApproved, createdAt: reviews.createdAt })
      .from(reviews).where(and(inArray(reviews.productId, ids), eq(reviews.isApproved, true))),
  ]), retry) : [[], [], [], []];
  const imageMap = groupBy(images, row => row.productId);
  const variantMap = groupBy(variants, row => row.productId);
  const tagMap = groupBy(tags, row => row.productId);
  const reviewMap = groupBy(approvedReviews, row => row.productId);
  const result = formatPublicProducts(rows.map(({ product, category }) => ({ ...product,
    category,
    images: imageMap.get(product.id) ?? [], variants: variantMap.get(product.id) ?? [],
    tags: tagMap.get(product.id) ?? [], reviews: reviewMap.get(product.id) ?? [],
  })));
  const total = Number(count?.total ?? result.length);
  return { products: result, categories: categoryResults.map(({ category: row, total: productCount }) => ({
      id: row.id, name: row.name, slug: row.slug, description: row.description,
      image: row.imageUrl, imageUrl: row.imageUrl, color: row.color, icon: row.icon,
      parentId: row.parentId, displayOrder: row.displayOrder ?? 0,
      isFeatured: row.isFeatured ?? false, isActive: row.isActive ?? true,
      archived: row.archived ?? false,
      _count: { products: Number(productCount ?? 0) },
      createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasMore: page * limit < total } };
}
