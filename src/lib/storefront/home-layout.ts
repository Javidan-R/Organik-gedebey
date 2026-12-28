export const homeSections = {
  hero: 'Vitrin və Yaylaq bazarı',
  values: 'Dəyərlərimiz',
  shopping: 'Alış üçün qısa yollar',
  fresh: 'Kənddən yeni gələnlər',
  categories: 'Kateqoriyalar',
  delivery: 'Çatdırılma',
  stories: 'Süfrə və sovqat hekayələri',
  featured: 'Seçilmiş məhsullar',
  catalog: 'Məhsul seçimləri',
  regions: 'Bölgə bələdçisi',
  table: 'Süfrə planlayıcısı',
  gifts: 'Hədiyyə bələdçisi',
  wishlist: 'Bəyəndikləriniz',
  deals: 'Endirimlər',
  breakfast: 'Səhər süfrəsi',
  gedebey: 'Gədəbəy seçimi',
  mustTry: 'Mütləq dadılmalı',
  village: 'Kənd hekayəsi',
  trust: 'Mağazanın üstünlükləri',
  popular: 'Ən çox sevilənlər',
  recent: 'Son baxılanlar',
  testimonials: 'Müştəri rəyləri',
  invitation: 'Alışa dəvət',
  faq: 'Tez-tez verilən suallar',
  guide: 'Sifariş bələdçisi',
  social: 'Sosial şəbəkələr',
} as const;

export type HomeSectionId = keyof typeof homeSections;
export const homeSectionWidths = ['default', 'compact', 'wide'] as const;
export const homeSectionSpacings = ['default', 'compact', 'roomy'] as const;
export const homeSectionSurfaces = ['default', 'paper', 'tint', 'outline'] as const;
export const homeSectionColumns = ['default', '2', '3', '4'] as const;
export const homeSectionMobileColumns = ['default', '1', '2'] as const;
export const homeSectionDevices = ['all', 'mobile', 'desktop'] as const;

export type HomeSectionPlacement = {
  id: HomeSectionId;
  visible: boolean;
  width?: typeof homeSectionWidths[number];
  spacing?: typeof homeSectionSpacings[number];
  device?: typeof homeSectionDevices[number];
  surface?: typeof homeSectionSurfaces[number];
  columns?: typeof homeSectionColumns[number];
  mobileColumns?: typeof homeSectionMobileColumns[number];
};

export function isHomeSectionVisible(section: HomeSectionPlacement | undefined, mobile: boolean): boolean {
  return Boolean(section?.visible && (
    !section.device || section.device === 'all' ||
    section.device === (mobile ? 'mobile' : 'desktop')
  ));
}

export const homeSectionIds = Object.keys(homeSections) as HomeSectionId[];

export function resolveHomeSections(saved: readonly HomeSectionPlacement[] | undefined): HomeSectionPlacement[] {
  const sections = new Map<HomeSectionId, HomeSectionPlacement>();
  if (Array.isArray(saved)) {
    for (const row of saved) {
      if (row && Object.hasOwn(homeSections, row.id) && !sections.has(row.id)) {
        sections.set(row.id, {
          id: row.id,
          visible: row.visible !== false,
          ...(row.width && homeSectionWidths.includes(row.width) ? { width: row.width } : {}),
          ...(row.spacing && homeSectionSpacings.includes(row.spacing) ? { spacing: row.spacing } : {}),
          ...(row.surface && homeSectionSurfaces.includes(row.surface) ? { surface: row.surface } : {}),
          ...(row.columns && homeSectionColumns.includes(row.columns) ? { columns: row.columns } : {}),
          ...(row.mobileColumns && homeSectionMobileColumns.includes(row.mobileColumns) ? { mobileColumns: row.mobileColumns } : {}),
          ...(row.device && homeSectionDevices.includes(row.device) ? { device: row.device } : {}),
        });
      }
    }
  }
  // The hero used to be outside all saved layouts. Preserve its original top position.
  if (!sections.has('hero')) {
    const legacy = new Map<HomeSectionId, HomeSectionPlacement>([['hero', { id: 'hero', visible: true }], ...sections]);
    sections.clear();
    for (const [id, row] of legacy) sections.set(id, row);
  }
  for (const id of homeSectionIds) {
    if (!sections.has(id)) sections.set(id, { id, visible: true });
  }
  return [...sections.values()];
}

export const productGridSections = new Set<HomeSectionId>(['featured', 'catalog', 'wishlist', 'deals', 'breakfast', 'gedebey', 'mustTry', 'popular', 'recent']);

export const homeSectionDescriptions: Record<HomeSectionId, string> = {
  hero: 'Əsas slayder, bölgələr və vitrin məhsulları', values: 'Mağazanın dəyərləri', shopping: 'Kataloq, süfrə və səbət keçidləri',
  fresh: 'Yeni gələn məhsulların hekayələri', categories: 'Məhsul kateqoriyaları', delivery: 'Pulsuz çatdırılmaya qalan məbləğ',
  stories: 'Foto hekayələr', featured: 'Seçilmiş məhsullar', catalog: 'Axtarışlı məhsul kataloqu', regions: 'Bölgələr üzrə seçim',
  table: 'Tərkibi dəyişdirilən süfrə dəstləri', gifts: 'Hazır hədiyyə ideyaları', wishlist: 'Müştərinin bəyəndikləri',
  deals: 'Aktiv endirimlər', breakfast: 'Səhər süfrəsi məhsulları', gedebey: 'Gədəbəy mənşəli məhsullar',
  mustTry: 'Tövsiyə olunan məhsullar', village: 'Mağazanın kənd hekayəsi', trust: 'Xidmət üstünlükləri',
  popular: 'Populyar məhsullar', recent: 'Son baxılan məhsullar', testimonials: 'Müştəri rəyləri',
  invitation: 'Kataloqa çağırış', faq: 'Suallar və cavablar', guide: 'Sifariş addımları', social: 'Sosial hesab keçidləri',
};

export function moveHomeSection(rows: readonly HomeSectionPlacement[], id: HomeSectionId, target: HomeSectionId) {
  const from = rows.findIndex(row => row.id === id);
  const to = rows.findIndex(row => row.id === target);
  if (from < 0 || to < 0 || from === to) return [...rows];
  const result = [...rows];
  const [row] = result.splice(from, 1);
  result.splice(to, 0, row);
  return result;
}

export function homeSectionEnabled(id: HomeSectionId, settings: { heroTableEnabled?: boolean; heroPhotoStoriesEnabled?: boolean; heroRegionCollectionEnabled?: boolean }) {
  if (id === 'table') return settings.heroTableEnabled !== false;
  if (id === 'stories') return settings.heroPhotoStoriesEnabled !== false;
  if (id === 'regions') return settings.heroRegionCollectionEnabled !== false;
  return true;
}

export function usesLeadingHero(rows: readonly HomeSectionPlacement[]) {
  const hero = rows.find(row => row.visible);
  return hero?.id === 'hero' && (!hero.width || hero.width === 'default') &&
    (!hero.spacing || hero.spacing === 'default') && (!hero.device || hero.device === 'all') &&
    (!hero.surface || hero.surface === 'default');
}
