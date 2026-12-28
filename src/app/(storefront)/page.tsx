import { unstable_cache } from 'next/cache';
import { getPublicCatalog } from '@/lib/data/catalog';
import { homeCatalogLimit } from '@/lib/data/catalog-client';
// src/app/(storefront)/page.tsx
import { Metadata } from 'next';
import { Suspense } from 'react';
import { JsonLd } from '@/components/seo/JsonLd';
import { HomePageClient } from './HomePageClient';
import { HomePageIntro } from './HomePageIntro';
import { APP_CONFIG } from '@/lib/config';
import { HOME_MARKET_FAQ } from '@/data/home-marketing';
import { resolveHomeSections, usesLeadingHero } from '@/lib/storefront/home-layout';
import { homeSettingKeys, type HomeSettings } from '@/lib/public-settings';
import { getRuntimeSettings } from '@/lib/storefront/runtime-settings';
import './home.css';
import './home-marketing.css';
import './home-village.css';

// ISR: HTML 15 saniyə keşlənir — keçidlər ana səhifəyə demək olar ki, anlıq olur.
// Məlumatlar da 15s keşdədiri (aşağıda) və admin yazıları 'catalog'/'home-catalog'
// tag-ləri ilə invalidate edir; səbət/qeydiyyat hər zaman canlı qiymət yoxlayır.
export const revalidate = 15;

const homeShareImage = {
  url: '/images/home/yaylaq-shepherd.webp',
  width: 1672,
  height: 941,
  alt: 'Dağ yaylağında çoban və otlayan qoyun sürüsü',
};

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getRuntimeSettings();
  const title = settings.metaTitle?.trim().replace(/organik\s+yaylaq/gi, 'Yaylaq') || 'Yaylaq – Təbiətin Ən Saf Dadı';
  const description = settings.metaDescription?.trim().replace(/organik\s+yaylaq/gi, 'Yaylaq')
    || 'Yaylaqda bal, pendir, qaymaq və kənd nemətlərini seçin. Səbətinizi qurun, ünvana çatdırılma və ya mağazadan təhvil seçin.';
  const image = settings.ogImage?.trim() ? { url: settings.ogImage.trim(), alt: 'Yaylaq' } : homeShareImage;

  return {
    title: { absolute: title },
    description,
    keywords: settings.metaKeywords?.length ? settings.metaKeywords : [
      'Azərbaycan kənd məhsulları', 'dağ balı', 'kənd pendiri', 'hədiyyə səbəti', 'Yaylaq',
    ],
    openGraph: {
      title,
      description,
      images: [image],
      type: 'website',
      url: settings.canonicalUrl?.trim() || '/',
      siteName: 'Yaylaq',
      locale: 'az_AZ',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
    alternates: { canonical: settings.canonicalUrl?.trim() || '/' },
  };
}

// Short preview cache avoids repeating seven database reads on every home visit.
// Cart availability and checkout always verify live prices and stock.
const getInitialData = unstable_cache(
  () => getPublicCatalog({ limit: homeCatalogLimit }),
  ['home-catalog-v3'],
  { revalidate: 15, tags: ['home-catalog', 'catalog', 'categories'] },
);

async function loadHomeCatalog() {
  const data = await getInitialData().catch(() => undefined);
  return { data, referenceTime: Date.now() };
}

async function HomeCatalog({ settings, leadingHero }: { settings: HomeSettings; leadingHero: boolean }) {
  const frame = (children: React.ReactNode) => (
    <div className="restored-home">
      <div className="home-landscape" aria-hidden="true" />
      <div className="home-page-content">{children}</div>
    </div>
  );
  const { data: initialData, referenceTime } = await loadHomeCatalog();
  return frame(
    <HomePageClient initialData={initialData ?? { products: [], categories: [] }} settings={settings}
      initialLoadFailed={!initialData} referenceTime={referenceTime} leadingHero={leadingHero} />
  );
}

export default async function HomePage() {
  const runtime = await getRuntimeSettings();
  const homeSettings = Object.fromEntries(
    homeSettingKeys.flatMap(key => runtime[key] === undefined ? [] : [[key, runtime[key]]])
  ) as HomeSettings;

  const homeLayout = resolveHomeSections(homeSettings.homeSectionLayout);
  const hidden = new Set(homeLayout.filter(section => !section.visible).map(section => section.id));
  const leadingHero = usesLeadingHero(homeLayout);

  const homeUrl = new URL('/', APP_CONFIG.url).href;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Yaylaq',
    url: homeUrl,
    description:
      'Yaylaqda kənd nemətlərini və hədiyyə səbətlərini kəşf edin.',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${homeUrl}products?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Yaylaq',
    url: homeUrl,
    logo: new URL('/yaylaq-mark.jpg', homeUrl).href,
    description:
      'Bal, pendir, qaymaq və Azərbaycan kəndlərindən ilhamlanan süfrə seçimləri.',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Gədəbəy',
      addressRegion: 'Gədəbəy Rayonu',
      addressCountry: 'AZ',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: '+994-77-367-60-21',
      contactType: 'customer service',
      availableLanguage: 'Azerbaijani',
    },
    sameAs: [
      'https://www.facebook.com/yaylaq',
      'https://www.instagram.com/yaylaq',
    ],
  };

  const localBusinessJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'Yaylaq',
    image: new URL('/yaylaq-mark.jpg', homeUrl).href,
    description:
      'Yaylaqda kənd nemətlərini və hədiyyə səbətlərini kəşf edin.',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Gədəbəy',
      addressRegion: 'Gədəbəy Rayonu',
      addressCountry: 'AZ',
    },
    priceRange: '₼₼',
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: [
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
        'Sunday',
      ],
      opens: '08:00',
      closes: '23:00',
    },
    telephone: '+994-77-367-60-21',
    url: homeUrl,
  };

  const faqItems = Array.isArray(runtime.faq) && runtime.faq.length
    ? runtime.faq.filter(item => item && typeof item.question === 'string' && typeof item.answer === 'string')
    : HOME_MARKET_FAQ.map(([question, answer]) => ({ question, answer }));
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <JsonLd data={organizationJsonLd} />
      <JsonLd data={localBusinessJsonLd} />
      {!hidden.has('faq') && <JsonLd data={faqJsonLd} />}

      {leadingHero && <HomePageIntro settings={homeSettings} />}
      <Suspense fallback={<div className="restored-home"><div className="home-landscape" aria-hidden="true" /><div className="home-page-content"><div className="home-catalog-skeleton village-loading" role="status" aria-label="Məhsullar yüklənir">{[1, 2, 3, 4].map(n => <div key={n} />)}</div></div></div>}>
        <HomeCatalog settings={homeSettings} leadingHero={leadingHero} />
      </Suspense>
    </>
  );
}
