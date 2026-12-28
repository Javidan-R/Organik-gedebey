import { yaylaqBrandText } from '@/lib/storefront-contact';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { db } from '@/lib/db';
import { aboutUsSections, aboutUsRegions, aboutUsStats } from '@/lib/db/schema';
import { eq, asc } from 'drizzle-orm';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { AboutUsClient } from './AboutUsClient';

export interface Section {
  id: string;
  title: string;
  subtitle: string | null;
  description: string;
  imageUrl: string | null;
  videoUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  sectionType: string;
  metadata?: unknown;
}

export interface Region {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  featuredProducts: string[] | null;
  displayOrder: number;
  isActive: boolean;
}

export interface Stat {
  id: string;
  label: string;
  value: string;
  description: string | null;
  icon: string | null;
  displayOrder: number;
  isActive: boolean;
}

// Təkrarın qarşısını alan unikal massiv filtri
function dedupeBy<T>(array: T[], keyFn: (item: T) => string): T[] {
  const map = new Map<string, T>();
  for (const item of array) {
    const key = keyFn(item);
    if (!map.has(key)) {
      map.set(key, item);
    }
  }
  return Array.from(map.values());
}

const FALLBACK_SECTIONS: Section[] = [
  {
    id: 'f-hero',
    title: 'Gədəbəyin Şəfalı Yaylaqlarından',
    subtitle: 'Süfrənizə 2200 Metr Yüksəklikdən Saf Təbiət',
    description:
      'Yaylaq Azərbaycanın kənd süfrəsindən ilham alır. Bal, süd məhsulları və süfrəlik ərzaqları gündəlik bazarlıq və hədiyyə üçün bir araya gətiririk.',
    imageUrl: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?q=80&w=1600&auto=format&fit=crop',
    videoUrl: null,
    displayOrder: 1,
    isActive: true,
    sectionType: 'hero',
  },
  {
    id: 'f-story',
    title: 'Dağların Qoynunda Başlayan Hekayəmiz',
    subtitle: 'Təbiətin ahəngi ilə yaşayan zəhmətkeş fermerlər',
    description:
      'Yaylaq brendi olaraq məqsədimiz Gədəbəyin və qonşu dağ kəndlərinin min bir dərdə dəva olan çiçək balını, qatqısız nehrə yağını, ətirli kəklikotunu və motal pendirlərini heç bir sənaye qatqısı olmadan birbaşa kənd evindən şəhər süfrələrinə çatdırmaqdır.',
    imageUrl: 'https://images.unsplash.com/photo-1542838132-92c53300491e?q=80&w=1200&auto=format&fit=crop',
    videoUrl: null,
    displayOrder: 2,
    isActive: true,
    sectionType: 'story',
  },
  {
    id: 'f-values',
    title: 'Təmiz Qida, Vicdanlı Əmək',
    subtitle: 'Kompromissiz Təbiilik Fəlsəfəmiz',
    description:
      'Heç bir süni kimyəvi gübrə, sintetik hormon və ya rəngləndirici istifadə etmirik. Hər bir qablaşdırma laboratoriya analizindən keçirilir və ekoloji təmiz termo-bağlamalarda sizə çatdırılır.',
    imageUrl: 'https://images.unsplash.com/photo-1516253593875-bd7ba052fbc5?q=80&w=1200&auto=format&fit=crop',
    videoUrl: null,
    displayOrder: 3,
    isActive: true,
    sectionType: 'values',
  },
  {
    id: 'f-cta',
    title: 'Kəndimizin Ətrini Evinizdə Hiss Edin',
    subtitle: 'Bu gün sifariş verin, sabah süfrənizdə olsun',
    description:
      'Əsl dağ balının, təzə nehrə yağının və isti kənd çörəyinin unudulmaz bərəkətini ailənizlə birlikdə yaşayın.',
    imageUrl: 'https://images.unsplash.com/photo-1488459716781-31db52582fe9?q=80&w=1200&auto=format&fit=crop',
    videoUrl: null,
    displayOrder: 4,
    isActive: true,
    sectionType: 'cta',
  },
];

const FALLBACK_REGIONS: Region[] = [
  {
    id: 'r-1',
    name: 'Gədəbəy Yaylaqları',
    description: 'Yüksək alp çəmənlikləri, çiçək balı və mineral sularla bəslənən qara torpaq sahələri.',
    imageUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=800&auto=format&fit=crop',
    featuredProducts: ['Dağ Çiçək Balı', 'Kənd Kərə Yağı', 'Motal Pendiri', 'Gədəbəy Kartofu'],
    displayOrder: 1,
    isActive: true,
  },
  {
    id: 'r-2',
    name: 'Tovuz & Şəmkir Dərələri',
    description: 'Münbit günəşli vadilər, təbii meyvə bağları və ənənəvi üsulla qaynayan doşablar.',
    imageUrl: 'https://images.unsplash.com/photo-1618160702438-9b02ab6515c9?q=80&w=800&auto=format&fit=crop',
    featuredProducts: ['Tut Doşabı', 'Təbii Alma Sirkəsi', 'Kənd Qoz Ləpəsi'],
    displayOrder: 2,
    isActive: true,
  },
  {
    id: 'r-3',
    name: 'Daşkəsən Dağları',
    description: 'Sərin kanyonlar, kəklikotu, yabanı çobanyastığı və şəfalı bitki örtüyü.',
    imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?q=80&w=800&auto=format&fit=crop',
    featuredProducts: ['Yabanı Kəklikotu', 'Dağ Nanəsi', 'Gicitkən Çayı'],
    displayOrder: 3,
    isActive: true,
  },
];

// Admin About Us mutasiyaları 'about-us' tag-ını invalidate edir —
// storefront sorğuları 5 dəq ərzində DB-yə getmir.
const fetchAboutUsRows = unstable_cache(async () => {
  const [rawSections, rawRegions, rawStats] = await Promise.all([
    db
      .select()
      .from(aboutUsSections)
      .where(eq(aboutUsSections.isActive, true))
      .orderBy(asc(aboutUsSections.displayOrder)),
    db
      .select()
      .from(aboutUsRegions)
      .where(eq(aboutUsRegions.isActive, true))
      .orderBy(asc(aboutUsRegions.displayOrder)),
    db
      .select()
      .from(aboutUsStats)
      .where(eq(aboutUsStats.isActive, true))
      .orderBy(asc(aboutUsStats.displayOrder)),
  ]);
  return { rawSections, rawRegions, rawStats };
}, ['about-us-content-v1'], { revalidate: 300, tags: ['about-us'] });

const getAboutUsData = cache(async () => {
  await connection();
  try {
    const { rawSections, rawRegions, rawStats } = await fetchAboutUsRows();

    // Baza məlumatları varsa, təkrarları təmizləyirik
    const sourceSections = rawSections.length ? rawSections : FALLBACK_SECTIONS;
    const sourceRegions = rawRegions.length ? rawRegions : FALLBACK_REGIONS;
    const sourceStats = rawStats;

    // Təkrar elementlərin 5 dəfə render olunmasının qarşısını alan qəti filtr
    const sections: Section[] = dedupeBy(
      sourceSections.map((s) => ({
        id: s.id,
        title: yaylaqBrandText(s.title),
        subtitle: s.subtitle ? yaylaqBrandText(s.subtitle) : null,
        description: yaylaqBrandText(s.description ?? ''),
        imageUrl: s.imageUrl ?? null,
        videoUrl: s.videoUrl ?? null,
        displayOrder: s.displayOrder ?? 0,
        isActive: s.isActive ?? false,
        sectionType: s.sectionType,
        metadata: s.metadata ?? null,
      })),
      (item) => item.sectionType || item.id
    );

    const regions: Region[] = dedupeBy(
      sourceRegions.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description ?? null,
        imageUrl: r.imageUrl ?? null,
        featuredProducts: r.featuredProducts ?? null,
        displayOrder: r.displayOrder ?? 0,
        isActive: r.isActive ?? false,
      })),
      (item) => item.name
    );

    const stats: Stat[] = dedupeBy(
      sourceStats.map((st) => ({
        id: st.id,
        label: st.label,
        value: st.value,
        description: st.description ?? null,
        icon: st.icon ?? null,
        displayOrder: st.displayOrder ?? 0,
        isActive: st.isActive ?? false,
      })),
      (item) => item.label
    );

    return { sections, regions, stats };
  } catch (error) {
    console.error('[AboutUs Page] Xəta baş verdi, təhlükəsiz fallback istifadə olunur:', error);
    return {
      sections: FALLBACK_SECTIONS,
      regions: FALLBACK_REGIONS,
      stats: [],
    };
  }
});

export async function generateMetadata(): Promise<Metadata> {
  const { sections } = await getAboutUsData();
  const hero = sections.find((s) => s.sectionType === 'hero') || sections[0];

  return {
    title: `${hero?.title || 'Haqqımızda'} | Yaylaq`,
    description: hero?.description || 'Yaylaqın kənd məhsulları və süfrə seçimləri ilə tanış olun.',
    openGraph: {
      title: 'Yaylaq – Dağların Bərəkəti Süfrənizdə',
      description: 'Azərbaycanın kənd nemətləri və Yaylaqın alış-veriş xidmətləri.',
      images: hero?.imageUrl ? [hero.imageUrl] : [],
    },
  };
}

export default async function AboutUsPage() {
  const { sections, regions, stats } = await getAboutUsData();
  return <AboutUsClient sections={sections} regions={regions} stats={stats} />;
}