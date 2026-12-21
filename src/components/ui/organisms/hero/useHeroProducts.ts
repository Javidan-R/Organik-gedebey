import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { editorialSceneIds } from '@/data/home-scenes';
import { useStorefrontCatalogSnapshot } from '@/hooks/useStorefrontCatalog';
import { requestJson } from '@/lib/api/client';
import { productOffer } from '@/lib/commerce/product-offer';
import type { ProductRegion } from '@/lib/commerce/regions';
import { homeCatalogLimit } from '@/lib/data/catalog-client';
import type { HomeSettings } from '@/lib/public-settings';
import type { Product } from '@/types/products';
import type { HeroScene } from './types';

import { marketSpotlight } from './market-selection';

function useCatalogProducts(ids: readonly string[]) {
  const key = [...new Set(ids)].slice(0, 50).sort();
  return useQuery({
    queryKey: ['catalog', 'hero-products', key],
    queryFn: ({ signal }) => requestJson<{ products: Product[] }>(`/api/products?ids=${encodeURIComponent(key.join(','))}&includeCategories=false`, { signal }),
    enabled: key.length > 0,
    staleTime: 30_000,
  });
}

export function useHeroProducts(settings: HomeSettings, slide: HeroScene, registry: readonly ProductRegion[]) {
  const preview = useStorefrontCatalogSnapshot<{ products: Product[]; categories: unknown[] }>(homeCatalogLimit);
  const configuredIds = settings.heroMarketProductIds ?? settings.heroTableProductIds;
  const chosenIds = useMemo(() => Array.isArray(configuredIds)
    ? [...new Set(configuredIds)].slice(0, 50) : [], [configuredIds]);
  const pinnedProducts = settings.heroSlideProductIds;
  const editorialId = editorialSceneIds.find(id => id === slide.id);
  const pin = editorialId ? pinnedProducts?.[editorialId] : undefined;
  const spotlightEnabled = settings.heroSpotlightEnabled !== false;
  const shelfEnabled = settings.heroSliderEnabled !== false;
  const regionalProducts = useQuery({
    queryKey: ['catalog', 'hero-region', slide.regionId],
    queryFn: ({ signal }) => requestJson<{ products: { id: string }[] }>(`/api/products/regions?view=ids&region=${encodeURIComponent(slide.regionId ?? '')}`, { signal }),
    enabled: spotlightEnabled && Boolean(slide.regionId),
    staleTime: 60_000,
  });
  const availableIds = new Set(preview.data?.products.map(product => product.id));
  const curated = useCatalogProducts([
    ...(spotlightEnabled && pin ? [pin] : []),
    ...(spotlightEnabled || shelfEnabled ? chosenIds : []),
  ].filter(id => !availableIds.has(id)));

  const loadedIds = new Set([...availableIds, ...(curated.data?.products.map(product => product.id) ?? [])]);
  const regionalPicks = useCatalogProducts((regionalProducts.data?.products ?? []).flatMap(product =>
    loadedIds.has(product.id) ? [] : [product.id]
  ));
  const limit = Math.max(1, Math.min(20, Number(settings.heroSliderProductCount) || 4));
  const { eligible, featured } = useMemo(() => {
    const catalog = new Map<string, Product>();
    for (const product of preview.data?.products ?? []) catalog.set(product.id, product);
    for (const product of curated.data?.products ?? []) catalog.set(product.id, product);
    const eligible = [...catalog.values()].filter(product => productOffer(product).available);
    const byId = new Map(eligible.map(product => [product.id, product]));
    const selected = chosenIds.flatMap(id => byId.get(id) ?? []);
    const promoted = eligible.filter(product => product.isFeatured);
    const featured = chosenIds.length ? selected : promoted.length ? promoted : eligible;
    for (const product of regionalPicks.data?.products ?? []) catalog.set(product.id, product);
    return { eligible: [...catalog.values()].filter(product => productOffer(product).available), featured };
  }, [preview.data?.products, curated.data?.products, regionalPicks.data?.products, chosenIds]);
  const spotlight = useMemo(() => spotlightEnabled
    ? marketSpotlight({ eligible, featured, sceneId: slide.id, regionId: slide.regionId, regions: registry, pin })
    : [], [eligible, featured, pin, registry, slide.id, slide.regionId, spotlightEnabled]);

  const shelf = shelfEnabled ? featured.slice(0, limit) : [];
  return {
    spotlight, shelf, spotlightEnabled, shelfEnabled,
    loading: preview.isPending || regionalProducts.isFetching || regionalPicks.isFetching || curated.isFetching,
    unavailable: preview.isError || regionalProducts.isError || regionalPicks.isError || curated.isError,
  };
}
