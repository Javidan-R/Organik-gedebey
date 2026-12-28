import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { and, asc, desc, eq, exists, gt, inArray, isNotNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { products, productImages, productVariants } from '@/lib/db/schema';
import { visibleProducts } from '@/lib/db/product-visibility';
import { matchesRegion, productRegions, regionById, type ProductRegion } from '@/lib/commerce/regions';
import { getRuntimeSettings } from '@/lib/storefront/runtime-settings';
import { logger } from '@/lib/logger';
import { withDbRetry } from '@/lib/db/retry';

const getRegionCatalog = unstable_cache(async (regions: ProductRegion[]) => {
  const availablePack = db.select({ id: productVariants.id }).from(productVariants)
    .where(and(eq(productVariants.productId, products.id), gt(productVariants.stock, 0)));
  const rows = await withDbRetry(() => db.select({
    id: products.id, origin: products.originRegion, name: products.name, slug: products.slug,
  }).from(products).where(and(
    visibleProducts, isNotNull(products.originRegion), exists(availablePack),
  )).orderBy(desc(products.isFeatured), desc(products.createdAt), asc(products.id)),
  { retries: 3, baseDelayMs: 200, maxDelayMs: 2200 });

  const counts: Record<string, number> = {};
  const samples: Record<string, typeof rows> = {};
  for (const { id } of regions) {
    const matches = rows.filter(row => matchesRegion(row.origin, id, regions));
    counts[id] = matches.length;
    samples[id] = matches.slice(0, 3);
  }
  return { counts, samples };
}, ['region-availability-v3'], { revalidate: 60, tags: ['catalog'] });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const regionId = params.get('region');
  const registry = productRegions((await getRuntimeSettings()).productRegions);
  if (regionId !== null && !regionById(regionId, registry)) {
    return NextResponse.json({ error: 'Bölgə tapılmadı.' }, { status: 404 });
  }
  try {
    const { counts, samples } = await getRegionCatalog(registry);
    if (regionId) {
      const sample = samples[regionId];
      if (params.get('view') === 'ids') {
        return NextResponse.json({ products: sample.map(({ id }) => ({ id })) });
      }
      if (!sample.length) return NextResponse.json({ products: [] });
      const images = await withDbRetry(() => db.selectDistinctOn([productImages.productId], {
        productId: productImages.productId, url: productImages.url,
      }).from(productImages).where(inArray(productImages.productId, sample.map(product => product.id)))
        .orderBy(asc(productImages.productId), asc(productImages.displayOrder), asc(productImages.id)),
      { retries: 2, baseDelayMs: 200, maxDelayMs: 1500 });
      const byProduct = new Map(images.map(image => [image.productId, image.url]));
      return NextResponse.json({
        products: sample.map(({ id, name, slug }) => ({ id, name, slug, image: byProduct.get(id) ?? null })),
      });
    }
    return NextResponse.json({ counts }, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (error) {
    logger.error('Regional catalog availability failed', { error });
    return NextResponse.json({ error: 'Bölgə məlumatı yüklənmədi.' }, { status: 503 });
  }
}
