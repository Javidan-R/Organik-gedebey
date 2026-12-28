import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { storefrontInformation } from '@/data/storefront-information';
import { APP_CONFIG } from '@/lib/config';
import { db } from '@/lib/db';
import { products, categories } from '@/lib/db/schema';
import { visibleCategories, visibleProducts } from '@/lib/db/product-visibility';
import { getRuntimeSettings } from '@/lib/storefront/runtime-settings';

const storefrontPaths = ['/', '/products', '/categories', '/baskets', '/baskets/build', '/fresh-today', '/about-us'] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const settings = await getRuntimeSettings().catch(() => ({}));
  if ((settings as unknown as Record<string, unknown>).sitemapEnabled === false) return [];
  const absoluteUrl = (path: string) => new URL(path, APP_CONFIG.url).href;
  const storefrontPages = [...storefrontPaths, ...Object.keys(storefrontInformation).map(slug => `/${slug}`)]
    .map(path => ({ url: absoluteUrl(path) }));

  try {
    const [productRows, categoryRows] = await Promise.all([
      db.select({ slug: products.slug, updatedAt: products.updatedAt })
        .from(products).where(visibleProducts),
      db.select({ slug: categories.slug, updatedAt: categories.updatedAt })
        .from(categories).where(visibleCategories),
    ]);

    return [
      ...storefrontPages,
      ...productRows.map(({ slug, updatedAt }) => ({
        url: absoluteUrl(`/products/${encodeURIComponent(slug)}`), lastModified: updatedAt,
      })),
      ...categoryRows.map(({ slug, updatedAt }) => ({
        url: absoluteUrl(`/categories/${encodeURIComponent(slug)}`), lastModified: updatedAt,
      })),
    ];
  } catch {
    return storefrontPages;
  }
}
