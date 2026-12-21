export const baseRegions = [
  { id: 'naxcivan', name: 'Naxçıvan', note: 'Quru meyvə və bağ nemətləri', match: ['naxcivan', 'ordubad', 'serur', 'sahbuz', 'culfa', 'babek', 'sederek', 'kengerli'] },
  { id: 'quba-qusar', name: 'Quba–Qusar', note: 'Dağ bağlarının meyvələri', match: ['quba', 'qusar', 'guba', 'gusar', 'xinaliq', 'khinalig', 'laza', 'sahdag', 'shahdag'] },
  { id: 'gencebasar', name: 'Gəncəbasar', note: 'Kənd süfrəsinin doğma dadları', match: ['gence', 'gedebey', 'goygol', 'samkir', 'tovuz', 'dashkesen', 'daskesen', 'samux', 'goranboy', 'agstafa', 'qazax'] },
  { id: 'zaqatala', name: 'Zaqatala', note: 'Fındıq və meşə nemətləri', match: ['zaqatala', 'zagatala'] },
  { id: 'qebele-oguz', name: 'Qəbələ–Oğuz', note: 'Böyük Qafqazın yamaclarından', match: ['qebele', 'gabala', 'oguz', 'tufandag', 'salavat'] },
  { id: 'cenub', name: 'Cənub', note: 'Çay bağları və sitrus dadları', match: ['cenub', 'lenkeran', 'astara', 'masalli', 'lerik', 'yardimli', 'celilabad'] },
] as const;

export const regions = [
  ...baseRegions,
  { id: 'sheki', name: 'Şəki', note: 'Dağ ətəyində kəndlər və bağlar', match: ['sheki', 'seki', 'shaki', 'kishi', 'kis'] },
  { id: 'shamakhi', name: 'Şamaxı–İsmayıllı', note: 'Dağətəyi kəndlər və otlaqlar', match: ['samaxi', 'shamakhi', 'ismayilli', 'lahic', 'basqal'] },
  { id: 'qarabag', name: 'Qarabağ', note: 'Yaylalar və dağ vadiləri', match: ['qarabag', 'karabakh', 'susa', 'shusha', 'agdam', 'xankendi', 'xocali', 'xocavend', 'fuzuli', 'terter', 'agcabedi', 'kelbecer', 'lacin', 'qubadli', 'zengilan', 'cebrayil'] },
  { id: 'aran', name: 'Aran', note: 'Çayboyu bağlar və düzənliklər', match: ['aran', 'kurdemir', 'goycay', 'ucar', 'zerdab', 'yevlax', 'mingecevir', 'beyleqan', 'imisli', 'saatli', 'sabirabad', 'salyan', 'neftcala', 'haciqabul', 'agdas', 'berde'] },
] as const;

export type ProductRegion = { id: string; name: string; note: string; match: readonly string[]; image?: string };
export type ProductRegionSetting = Omit<ProductRegion, 'match'> & { match: string[] };

export function productRegions(overrides: readonly ProductRegionSetting[] = []): ProductRegion[] {
  const byId = new Map<string, ProductRegion>(regions.map(region => [region.id, region]));
  for (const region of overrides) byId.set(region.id, region);
  return [...byId.values()];
}

function normalize(value: string) {
  return value.toLowerCase().replace(/ə/g, 'e').replace(/ı/g, 'i').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function regionById(id: string | null | undefined, registry: readonly ProductRegion[] = regions) {
  return registry.find(region => region.id === id);
}

export function matchesRegion(origin: string | null | undefined, id: string, registry: readonly ProductRegion[] = regions) {
  if (!id) return true;
  const region = regionById(id, registry);
  if (!region || !origin) return false;
  const text = ` ${normalize(origin)} `;
  return [region.name, ...region.match].some(place => {
    const alias = normalize(place);
    return alias.length > 0 && text.includes(` ${alias} `);
  });
}

export function cleanProductOrigin(value: string | null | undefined) {
  return value?.normalize('NFC').trim().replace(/\s+/g, ' ') || null;
}

export function regionPhoto(id: string) {
  if (['sheki', 'shamakhi', 'qarabag', 'aran'].includes(id)) return `/images/home/yaylaq-region-${id}.webp`;
  return id === 'qebele-oguz' ? '/images/home/yaylaq-meadow.jpg' : `/images/regions/${id}.webp`;
}
