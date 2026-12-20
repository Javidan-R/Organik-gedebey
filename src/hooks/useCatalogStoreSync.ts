'use client';

import { useEffect, useMemo } from 'react';
import { useApp, type Category, type Product } from '@/lib/store';

// Hər sync scope-u üçün son imza — səhifə remount-larında saxlanır.
// Eyni katalog datası ilə setProducts→normalize→bütün products-selector
// abunəçilərinin yenidən render-indən qaçınır (boş rerender burst-ü).
const lastSignatures = new Map<string, string>();

function signatureOf(products: readonly Product[], categories?: readonly Category[]): string {
  let sig = products.map(p => `${p.id}:${p.updatedAt ?? ''}`).join('|');
  if (categories?.length) sig += '::' + categories.map(c => c.id).join('|');
  return sig;
}

/**
 * Catalog datasını Zustand store-a sinxronlayır — yalnız data həqiqətən
 * dəyişəndə (id+updatedAt imzası). `mode: 'upsert'` mövcud store məhsullarını
 * qoruyub yalnız gələnləri merge edir (progressive/paginated catalog üçün).
 */
export function useCatalogStoreSync(
  scope: string,
  products: readonly Product[] | undefined,
  options?: { categories?: readonly Category[]; mode?: 'replace' | 'upsert' },
) {
  const categories = options?.categories;
  const mode = options?.mode ?? 'replace';
  const setProducts = useApp(s => s.setProducts);
  const setCategories = useApp(s => s.setCategories);
  const upsertProducts = useApp(s => s.upsertProducts);

  const signature = useMemo(
    () => (products?.length ? signatureOf(products, categories) : ''),
    [products, categories],
  );

  useEffect(() => {
    if (!signature || lastSignatures.get(scope) === signature) return;
    lastSignatures.set(scope, signature);
    if (mode === 'upsert') {
      upsertProducts(products as Product[]);
    } else {
      setProducts(products as Product[]);
    }
    if (categories?.length) setCategories(categories as Category[]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, scope, mode]);
}
