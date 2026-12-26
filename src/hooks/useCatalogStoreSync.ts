'use client';

import { useEffect } from 'react';
import { useApp, type Category, type Product } from '@/lib/store';

/**
 * Synchronize the current query result with the shared cart catalog.
 * Store-level structural sharing preserves unchanged records across scopes.
 */
export function useCatalogStoreSync(
  scope: string,
  products: readonly Product[] | undefined,
  options?: { categories?: readonly Category[]; mode?: 'replace' | 'upsert' },
) {
  const categories = options?.categories;
  const mode = options?.mode ?? 'replace';
  const syncCatalog = useApp(state => state.syncCatalog);

  useEffect(() => {
    syncCatalog({
      products: products?.length ? products : undefined,
      categories: categories?.length ? categories : undefined,
      mode,
    });
  }, [scope, products, categories, mode, syncCatalog]);
}
