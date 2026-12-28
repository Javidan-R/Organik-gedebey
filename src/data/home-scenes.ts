import { yaylaqPhotography } from '@/data/yaylaq-photography';
import { productRegions, regionById, regions, regionPhoto, type ProductRegion } from '@/lib/commerce/regions';
import { resolveHomeSections, isHomeSectionVisible } from '@/lib/storefront/home-layout';
import type { HomeSettings } from "@/lib/public-settings";

const editorialScenes = [
  { id: 'pasture', name: 'Gədəbəy yaylaqları', title: 'Təbiətin', accent: 'Ən Saf Dadı', text: 'Azərbaycan dağlarından birbaşa süfrənizə', image: '/images/home/yaylaq-shepherd.webp', href: '/products?region=gencebasar', action: 'Bölgəyə bax', position: '69% 48%' },
  { id: 'breakfast', name: 'Bulaq başı', title: 'Səhər açılır,', accent: 'süfrə qurulur', text: 'Kənd pendiri, bal və çayla günə öz zövqünüzə uyğun başlayın.', image: yaylaqPhotography.table, href: '#table-planner', action: 'Süfrəni qur', position: '57% 52%' },
  { id: 'honey', name: 'Arıçı həyəti', title: 'Bir qaşıq bal,', accent: 'bir yaylaq dadı', text: 'Çayınıza və səhər süfrənizə uyğun bal çeşidini seçin.', image: '/images/home/collection/hero-beekeeper.webp', href: '/products?q=bal', action: 'Bala bax', position: 'center 52%' },
  { id: 'gift', name: 'Yaylaq yolları', title: 'Bir səbət', accent: 'doğma dad', text: 'Sevdiyiniz üçün kənd nemətlərindən öz hədiyyə səbətinizi yığın.', image: '/images/home/collection/hero-wildflower-horses.webp', href: '/baskets/build', action: 'Sovqatı hazırla', position: 'center 56%' },
] as const;

const regionLandscapes: Record<(typeof regions)[number]['id'], string> = {
  naxcivan: 'Araz vadisindən dağ kəndlərinə',
  'quba-qusar': 'Bağlar və Böyük Qafqaz',
  gencebasar: 'Göygöldən dağ yaylaqlarına',
  zaqatala: 'Meşəlik yamaclar',
  'qebele-oguz': 'Dağ çayları və yaşıl vadilər',
  cenub: 'Talış dağlarının ətəkləri',
  sheki: 'Böyük Qafqazın dağətəyi kəndləri',
  shamakhi: 'Dağətəyi bağlar və otlaqlar',
  qarabag: 'Daşaltı vadisi və yaşıl yaylalar',
  aran: 'Kür boyu düzənliklər',
};

const regionalScenes = regions.map(region => ({
  id: region.id,
  name: region.name === 'Cənub' ? 'Lənkəran–Astara' : region.name,
  title: region.name === 'Cənub' ? 'Lənkəran–Astara' : region.name,
  accent: regionLandscapes[region.id],
  text: 'Bu bölgədən gələn nemətlərə baxın.',
  image: `/images/home/yaylaq-region-${region.id}.webp`,
  fallbackImage: regionPhoto(region.id),
  href: `/products?region=${region.id}`,
  action: 'Bölgəyə bax',
  position: '60% 50%',
  regionId: region.id,
}));

export const homeScenes = [...editorialScenes, ...regionalScenes];
export type HomeEditorialSceneId = (typeof editorialScenes)[number]['id'];
export const editorialSceneIds = editorialScenes.map(scene => scene.id);
export type HomeSceneId = (typeof homeScenes)[number]['id'];
export const homeSceneIds = homeScenes.map(scene => scene.id);

function storefrontHref(value: string | undefined) {
  const href = value?.trim();
  return href && /^(?:\/(?![/\\])|#[a-z])/i.test(href) && !/[\u0000-\u001f\\]/.test(href) ? href : undefined;
}

export function getHomeScene(index: number, settings: HomeSettings, registry: readonly ProductRegion[] = productRegions(settings.productRegions), mobile?: boolean) {
  const scene = homeScenes[index] ?? homeScenes[0];
  const first = scene.id === 'pasture';
  const override = settings.heroSlides?.find(entry => entry.id === scene.id);
  const region = regionById(override?.regionId || ('regionId' in scene ? scene.regionId : undefined), registry);
  const regionalName = region?.id === 'cenub' && region.name === 'Cənub' ? 'Lənkəran–Astara' : region?.name;
  const legacyTitle = first ? settings.heroTitle?.trim() : undefined;
  const legacySubtitle = first ? settings.heroSubtitle?.trim() : undefined;
  const legacyAction = first ? settings.heroButtonText?.trim() : undefined;
  const title = override?.title?.trim()
    || (legacyTitle === 'Təbii məhsullar bir klik uzağınızda' ? '' : legacyTitle);
  const subtitle = legacySubtitle === 'Bal, pendir və kənd nemətləri gündəlik süfrəniz üçün.' ? '' : legacySubtitle;

  const configuredImage = override?.image || (first ? settings.heroImageUrl : settings.heroSceneImages?.[scene.id]);
  const previousDefaults: Partial<Record<HomeSceneId, string[]>> = {
    pasture: ['/images/home/yaylaq-dawn-market.webp', '/images/home/yaylaq-sheep-meadow.webp'],
    breakfast: ['/images/home/yaylaq-breakfast-v2.jpg', '/images/home/yaylaq-cattle-meadow.webp'],
    gift: ['/images/home/yaylaq-sovqat.jpg'],
  };

  const layout = resolveHomeSections(settings.homeSectionLayout);
  const tableVisible = settings.heroTableEnabled !== false && layout.some(section => section.id === 'table' && (mobile === undefined ? section.visible : isHomeSectionVisible(section, mobile)));
  const valuesLink = layout.some(section => section.id === 'values' && (mobile === undefined ? section.visible : isHomeSectionVisible(section, mobile))) ? '#yaylaq-values' : '/products';
  const href = storefrontHref(override?.ctaLink) || (first && storefrontHref(settings.heroButtonLink)) || (region ? `/products?region=${region.id}` : scene.href);

  const tableUnavailable = href === '#table-planner' && !tableVisible;

  return {
    ...scene,
    name: override?.label?.trim() || regionalName || scene.name,
    regionId: region?.id,
    kicker: (override?.kicker?.trim() || (first ? 'Yaylaq' : scene.name)).replace(/organik\s+yaylaq/gi, 'Yaylaq'),
    title: title || regionalName || scene.title,
    accent: override?.accent ?? (title ? '' : scene.accent),
    text: override?.text?.trim() || subtitle || scene.text,
    image: configuredImage && !previousDefaults[scene.id]?.includes(configuredImage) ? configuredImage : (!first && region?.image) || scene.image,
    action: tableUnavailable ? 'Məhsullara bax' : override?.ctaText?.trim() || (legacyAction === 'Sifariş et' ? '' : legacyAction) || scene.action,
    href: tableUnavailable ? '/products' : href,
    secondaryText: override?.secondaryText?.trim() || 'Kəşf et',
    secondaryLink: storefrontHref(override?.secondaryLink) || valuesLink,
    position: override?.position || scene.position,
  };
}
