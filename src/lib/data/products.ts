import { cache } from 'react';
import { getPublicCatalog } from './catalog';

/** Request-level memoization shares the detail query with generateMetadata. */
export const getProductBySlug = cache(async (slug: string) => {
  const data = await getPublicCatalog({ slug, limit: 1, includeCategories: false });
  return data.products[0] ?? null;
});
