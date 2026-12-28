import type { MetadataRoute } from 'next';
import { APP_CONFIG } from '@/lib/config';
import { getRuntimeSettings } from '@/lib/storefront/runtime-settings';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getRuntimeSettings().catch(() => ({}));
  const seoSettings = settings as unknown as Record<string, unknown>;
  const raw = typeof seoSettings.robotsTxt === 'string' ? seoSettings.robotsTxt : '';
  const disallow = raw
    .split(/\r?\n/)
    .map((line: string) => line.match(/^\s*Disallow:\s*(\S*)/i)?.[1])
    .filter((value: string | undefined): value is string => Boolean(value));
  const sitemapEnabled = seoSettings.sitemapEnabled !== false;
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: disallow.length ? disallow : [
        '/admin', '/api', '/checkout', '/cart', '/account',
        '/login', '/signup', '/forgot-password', '/reset-password',
      ],
    },
    ...(sitemapEnabled ? { sitemap: new URL('/sitemap.xml', APP_CONFIG.url).href } : {}),
  };
}
