import type { getHomeScene } from '@/data/home-scenes';

export type HeroScene = ReturnType<typeof getHomeScene>;

export function sceneCatalogHref(scene: HeroScene) {
  if (scene.regionId) return `/products?region=${encodeURIComponent(scene.regionId)}`;
  return scene.id === 'honey' ? '/products?q=bal' : '/products';
}
