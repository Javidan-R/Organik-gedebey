// src/lib/storefront/runtime-settings.ts
// Storefront layout-un server tərəfdə oxuduğu runtime ayarlar (settings cədvəli).
import { unstable_cache } from 'next/cache';
import { db } from '@/lib/db';
import { settings } from '@/lib/db/schema';
import { inArray } from 'drizzle-orm';
import { storefrontAppearanceKeys, type StorefrontAppearance } from './appearance';
import type { StorefrontConfig } from '@/lib/types';
import { homeSettingKeys, type HomeSettings } from '@/lib/public-settings';
import { withDbRetry } from '@/lib/db/retry';

/* homeSettingKeys və storefrontAppearanceKeys arasında təkrarlanan
   açarlar ola bilər (məs. animationSpeed) — dedupe et,
   yoxsa eyni key iki dəfə placeholder olur. */
export const RUNTIME_SETTING_KEYS = [...new Set([
  'maintenanceMode', 'maintenanceMessage', 'customCss', 'customJs',
  'showAnnouncementBanner', 'announcementText', 'announcementColor',
  'headerBanners', 'topBannerText', 'topBannerLink', 'topBannerEnabled',
  'mainNavigation', 'navItems', 'mobileDockItems', 'faq', 'testimonials',
  'siteTitle', 'siteDescription', 'metaTitle', 'metaDescription',
  'metaKeywords', 'ogImage', 'canonicalUrl', 'storeName', 'logoUrl',
  ...homeSettingKeys,
  ...storefrontAppearanceKeys,
])] as const;

export type RuntimeStorefrontSettings = HomeSettings & StorefrontAppearance & Pick<StorefrontConfig,
  | 'maintenanceMode' | 'maintenanceMessage' | 'customCss' | 'customJs'
  | 'showAnnouncementBanner' | 'announcementText' | 'announcementColor'
  | 'headerBanners' | 'topBannerText' | 'topBannerLink' | 'topBannerEnabled'
  | 'mainNavigation' | 'navItems' | 'mobileDockItems' | 'faq' | 'testimonials'
  | 'siteTitle' | 'siteDescription' | 'metaTitle' | 'metaDescription'
  | 'metaKeywords' | 'ogImage' | 'canonicalUrl' | 'storeName' | 'logoUrl'
>;

const getRuntimeSettingsCached = unstable_cache(async (): Promise<RuntimeStorefrontSettings> => {
  /* Neon soyuq başlanğıcda CONNECT_TIMEOUT ata bilər — bir neçə
     retry ilə keçir; real xətalar dərhal atılır. */
  const rows = await withDbRetry(
    () => db.select().from(settings).where(inArray(settings.key, [...RUNTIME_SETTING_KEYS])),
    { retries: 3, baseDelayMs: 200, maxDelayMs: 2000 },
  );
  const out: Record<string, unknown> = {};
  for (const row of rows) out[row.key] = row.value;
  return out as RuntimeStorefrontSettings;
}, ['storefront-runtime-settings-v8'], { revalidate: 60, tags: ['settings'] });

export function getRuntimeSettings() {
  return getRuntimeSettingsCached().catch(() => ({} as RuntimeStorefrontSettings));
}

export function sanitizeCss(css: string | undefined): string {
  if (!css) return '';
  // Admin tərəfindən yazılan CSS — script injection cəhdlərini kəs
  return css.replace(/<\/?(script|iframe|object|embed)[^>]*>/gi, '');
}

export function sanitizeJs(js: string | undefined): string {
  if (!js) return '';
  // XSS-ə qarşı əsas qoruma: adminin öz kodudur, amma açıq <script> tag-larını təmizlə
  return js.replace(/<\/?script[^>]*>/gi, '');
}
