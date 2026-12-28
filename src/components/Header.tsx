import { Suspense } from 'react';
import { unstable_cache } from 'next/cache';
import { HeaderClient } from './HeaderClient';
import { db } from '@/lib/db';
import { categories } from '@/lib/db/schema';
import { visibleCategories } from '@/lib/db/product-visibility';
import { desc } from 'drizzle-orm';
import type { Category } from '@/lib/types';
import { logger } from '@/lib/logger';
import { withDbRetry } from '@/lib/db/retry';
import { getRuntimeSettings } from '@/lib/storefront/runtime-settings';

const categoryCollator = new Intl.Collator('az');

function readHeaderCategories() {
  return db
    .select()
    .from(categories)
    .where(visibleCategories)
    .orderBy(desc(categories.isFeatured), desc(categories.displayOrder), desc(categories.createdAt), categories.id)
    .limit(20);
}

const getCategories = unstable_cache(async (): Promise<Category[]> => {
  const cats = await withDbRetry(readHeaderCategories, { retries: 3, baseDelayMs: 200, maxDelayMs: 2200 });

  return cats.map((cat) => ({
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    description: cat.description ?? undefined,
    image: cat.imageUrl ?? undefined,
    imageUrl: cat.imageUrl ?? undefined,
    imageId: cat.imageId ?? undefined,
    imageAlt: cat.imageAlt ?? undefined,
    color: cat.color ?? undefined,
    icon: cat.icon ?? undefined,
    parentId: cat.parentId ?? undefined,
    displayOrder: cat.displayOrder ?? 0,
    isFeatured: cat.isFeatured ?? false,
    isActive: cat.isActive ?? true,
    archived: cat.archived ?? false,
    metaTitle: cat.metaTitle ?? undefined,
    metaDescription: cat.metaDescription ?? undefined,
    metaKeywords: cat.metaKeywords ?? undefined,
    createdAt: cat.createdAt?.toISOString() ?? new Date(0).toISOString(),
    updatedAt: cat.updatedAt?.toISOString() ?? undefined,
    createdBy: cat.createdBy ?? undefined,
    updatedBy: cat.updatedBy ?? undefined,
    _count: { products: 0 },
    productsCount: 0,
  })).sort((a, b) => categoryCollator.compare(a.name, b.name));
}, ['storefront-header-categories-v2'], { revalidate: 60, tags: ['categories'] });

const getStorefrontChrome = unstable_cache(async () => {
  const runtime = await getRuntimeSettings();
  const navSource = Array.isArray(runtime.mainNavigation) && runtime.mainNavigation.length
    ? runtime.mainNavigation
    : Array.isArray(runtime.navItems) ? runtime.navItems : [];
  const navItems = navSource
    .filter(item => item && typeof item.label === 'string' && typeof item.href === 'string' && item.href.startsWith('/'))
    .slice(0, 8)
    .map(item => ({ label: item.label.slice(0, 40), href: item.href, icon: item.icon }));
  return {
    navItems,
    brand: {
      name: runtime.siteTitle?.trim() || runtime.storeName?.trim() || 'Yaylaq',
      logo: runtime.logoUrl?.trim() || '/yaylaq-mark.jpg',
    },
  };
}, ['storefront-header-chrome-v5'], { revalidate: 60, tags: ['settings'] });

export default async function Header() {
  // connection() yoxdur — header-in dynamic rendering-ə məcbur etməsinə
  // ehtiyac yoxdur: bütün datalar unstable_cache (60s) ilə gəlir.
  // Bu, storefront səhifələrinin statik prerender edə bilməsini açır.
  const [categories, { navItems, brand }] = await Promise.all([
    getCategories().catch(error => {
      logger.error('Header: Kateqoriyalar alınarkən xəta:', { error });
      return [];
    }),
    getStorefrontChrome().catch(() => ({ navItems: [], brand: { name: 'Yaylaq', logo: '/yaylaq-mark.jpg' } })),
  ]);

  return (
    <Suspense
      fallback={
        <div className="h-20 bg-white/80 animate-pulse border-b border-emerald-100/50" />
      }
    >
      <HeaderClient
        categories={categories}
        navItems={navItems}
        brand={brand}
      />
    </Suspense>
  );
}
