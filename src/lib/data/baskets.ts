import { and, asc, count, desc, eq, getTableColumns, inArray, isNull, or } from 'drizzle-orm';
import { db } from '@/lib/db';
import { unstable_cache } from 'next/cache';
import { baskets, basketMedia, basketVariants, basketContents, basketExtras, basketProducts, products } from '@/lib/db/schema';
import { basketOffer } from '@/lib/commerce/basket-offer';
import { groupBy } from '@/lib/utils/groupBy';

// archived/isActive sütunları nullable-dır — NULL dəyərlər "aktiv, arxivdə yox" sayılır
export const visibleBaskets = and(
  or(eq(baskets.archived, false), isNull(baskets.archived)),
  or(eq(baskets.isActive, true), isNull(baskets.isActive)),
);

export async function loadBasketRelations<T extends { id: string }>(rows: readonly T[]) {
  if (!rows.length) return [];
  const ids = rows.map(row => row.id);
  const variantsQuery = db.select().from(basketVariants)
    .where(inArray(basketVariants.basketId, ids))
    .orderBy(asc(basketVariants.createdAt), asc(basketVariants.id));
  const variantIds = db.select({ id: basketVariants.id }).from(basketVariants)
    .where(inArray(basketVariants.basketId, ids));
  const [media, variants, composition, contents, extras] = await Promise.all([
    db.select().from(basketMedia).where(inArray(basketMedia.basketId, ids))
      .orderBy(asc(basketMedia.displayOrder), asc(basketMedia.createdAt), asc(basketMedia.id)),
    variantsQuery,
    db.select({ ...getTableColumns(basketProducts), productName: products.name })
      .from(basketProducts).leftJoin(products, eq(products.id, basketProducts.productId))
      .where(inArray(basketProducts.basketId, ids))
      .orderBy(asc(basketProducts.displayOrder), asc(basketProducts.createdAt), asc(basketProducts.id)),
    db.select().from(basketContents).where(inArray(basketContents.basketVariantId, variantIds))
      .orderBy(asc(basketContents.displayOrder), asc(basketContents.createdAt), asc(basketContents.id)),
    db.select().from(basketExtras).where(inArray(basketExtras.basketVariantId, variantIds))
      .orderBy(asc(basketExtras.displayOrder), asc(basketExtras.createdAt), asc(basketExtras.id)),
  ]);
  const mediaByBasket = groupBy(media, item => item.basketId);
  const variantsByBasket = groupBy(variants, item => item.basketId);
  const productsByBasket = groupBy(composition, item => item.basketId);
  const contentsByVariant = groupBy(contents, item => item.basketVariantId);
  const extrasByVariant = groupBy(extras, item => item.basketVariantId);

  return rows.map(basket => ({
    ...basket,
    media: mediaByBasket.get(basket.id) ?? [],
    products: productsByBasket.get(basket.id) ?? [],
    variants: (variantsByBasket.get(basket.id) ?? []).map(variant => ({
      ...variant,
      contents: contentsByVariant.get(variant.id) ?? [],
      extras: extrasByVariant.get(variant.id) ?? [],
    })),
  }));
}


export async function getPublicBasketCatalog({ limit = 50, offset = 0, type }: {
  limit?: number;
  offset?: number;
  type?: typeof baskets.$inferSelect.type;
} = {}) {
  const condition = and(visibleBaskets, type ? eq(baskets.type, type) : undefined);
  const [rows, [totalRow]] = await Promise.all([
    db.select().from(baskets).where(condition)
      .orderBy(desc(baskets.displayOrder), desc(baskets.createdAt), desc(baskets.id)).limit(limit).offset(offset),
    db.select({ total: count() }).from(baskets).where(condition),
  ]);
  const total = totalRow?.total ?? 0;
  const catalog = (await loadBasketRelations(rows)).map(basket => {
    const offer = basketOffer(basket);
    return { ...basket, stock: basket.variants.reduce((sum, variant) => sum + basketOffer(basket, variant.id).stock, 0),
      availability: { available: offer.available, variantId: offer.variant?.id ?? null, price: offer.price, stock: offer.stock } };
  });
  return { baskets: catalog, pagination: { total, limit, offset, totalPages: Math.ceil(total / limit) } };
}


export const getInitialPublicBasketCatalog = unstable_cache(
  () => getPublicBasketCatalog(),
  ['baskets-page-catalog-v2'],
  { revalidate: 15, tags: ['baskets'] },
);
