import type { HomeSceneId } from '@/data/home-scenes';
import { matchesRegion, type ProductRegion } from '@/lib/commerce/regions';
import type { Product } from '@/types/products';

const themedQueries: Partial<Record<HomeSceneId, RegExp>> = {
  breakfast: /pendir|qaymaq|qatıq|yumurta|şor|kərə/i,
  honey: /(?:^|[\s-])bal(?:$|[\s-])|honey|arıçılıq/i,
  gift: /sovqat|səbət|mürəbbə|çərəz|çay|bəhməz/i,
};

export function marketSpotlight({ eligible, featured, sceneId, regionId, regions, pin }: {
  eligible: readonly Product[];
  featured: readonly Product[];
  sceneId: HomeSceneId;
  regionId?: string;
  regions: readonly ProductRegion[];
  pin?: string;
}): Product[] {
  const local = regionId ? eligible.filter(product => matchesRegion(product.originRegion, regionId, regions)) : eligible;
  const pinned = pin ? local.find(product => product.id === pin) : undefined;
  const query = themedQueries[sceneId];
  const themed = !regionId && query
    ? local.filter(product => query.test(`${product.name} ${product.category?.name ?? ''}`))
    : [];
  const candidates = regionId ? local : [...themed, ...featured, ...local];
  const distinct = new Map<string, Product>();
  if (pinned) distinct.set(pinned.id, pinned);
  for (const product of candidates) {
    if (!distinct.has(product.id)) distinct.set(product.id, product);
    if (distinct.size === 3) break;
  }
  return [...distinct.values()];
}
