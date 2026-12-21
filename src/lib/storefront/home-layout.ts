export const homeSections = {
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
} as const;

export type HomeSectionId = keyof typeof homeSections;
export type HomeSectionPlacement = { id: HomeSectionId; visible: boolean };

export const homeSectionIds = Object.keys(homeSections) as HomeSectionId[];

export function resolveHomeSections(saved: readonly HomeSectionPlacement[] | undefined): HomeSectionPlacement[] {
  const sections = new Map<HomeSectionId, HomeSectionPlacement>();
  if (Array.isArray(saved)) {
    for (const row of saved) {
      if (row && Object.hasOwn(homeSections, row.id) && !sections.has(row.id)) {
        sections.set(row.id, { id: row.id, visible: row.visible !== false });
      }
    }
  }
  for (const id of homeSectionIds) {
    if (!sections.has(id)) sections.set(id, { id, visible: true });
  }
  return [...sections.values()];
}
