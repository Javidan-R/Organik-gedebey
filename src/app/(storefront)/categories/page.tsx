import { getCategoryIndex } from '@/lib/data/category-index';
import { getRuntimeSettings } from '@/lib/storefront/runtime-settings';
import { CategoriesPageClient } from './CategoriesPageClient';

export default async function CategoriesPage() {
  const [initialCategories, settings] = await Promise.all([
    getCategoryIndex().catch(() => undefined),
    getRuntimeSettings(),
  ]);
  return <CategoriesPageClient initialCategories={initialCategories} siteTitle={settings.siteTitle} />;
}
