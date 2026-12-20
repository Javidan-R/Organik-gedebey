import type { MetadataRoute } from 'next';
import { APP_CONFIG } from '@/lib/config';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin', '/api', '/checkout', '/cart', '/account',
        '/login', '/signup', '/forgot-password', '/reset-password',
      ],
    },
    sitemap: new URL('/sitemap.xml', APP_CONFIG.url).href,
  };
}
