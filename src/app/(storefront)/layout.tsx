// app/(storefront)/layout.tsx

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StorefrontActivityTracker } from '@/components/activity/StorefrontActivity';
import { StorefrontSocialProof } from '@/components/activity/StorefrontSocialProof';
import Header from '@/components/Header';
import { StorefrontThemeProvider } from './StorefrontThemeProvider';
import ChatWidget from '@/components/ChatWidget';
import StoreFooter from '@/components/StoreFooter';
import { StorefrontSupportBar } from '@/components/storefront/StorefrontSupportBar';
import { StorefrontFrame } from '@/components/auth/StorefrontFrame';
import { StorefrontRuntime } from '@/components/storefront/StorefrontRuntime';
import { StorefrontWidgets } from '@/components/storefront/StorefrontWidgets';
import { ScrollToTop } from '@/components/storefront/ScrollToTop';
import { MaintenanceScreen } from '@/components/storefront/MaintenanceScreen';
import { storefrontAppearanceKeys } from '@/lib/storefront/appearance';
import { getRuntimeSettings, sanitizeCss, sanitizeJs } from '@/lib/storefront/runtime-settings';

export async function generateMetadata(): Promise<Metadata> {
  const s = await getRuntimeSettings().catch(() => ({}) as Awaited<ReturnType<typeof getRuntimeSettings>>);
  const title = s.metaTitle || s.siteTitle || undefined;
  const description = s.metaDescription || s.siteDescription || undefined;
  const keywords = Array.isArray(s.metaKeywords) && s.metaKeywords.length ? s.metaKeywords : undefined;
  const ogImage = typeof s.ogImage === 'string' && s.ogImage ? s.ogImage : undefined;
  return {
    ...(title ? { title: { absolute: title } } : {}),
    ...(description ? { description } : {}),
    ...(keywords ? { keywords } : {}),
    ...(s.canonicalUrl ? { alternates: { canonical: s.canonicalUrl } } : {}),
    ...(ogImage ? { openGraph: { images: [{ url: ogImage }] } } : {}),
  };
}

export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const runtime = await getRuntimeSettings();

  if (runtime.maintenanceMode === true) {
    return <MaintenanceScreen message={runtime.maintenanceMessage} />;
  }

  const appearance = Object.fromEntries(storefrontAppearanceKeys.map(key => [key, runtime[key]]));

  return (
    <StorefrontThemeProvider appearance={appearance}>
        <StorefrontRuntime
          customCss={sanitizeCss(runtime.customCss)}
          customJs={sanitizeJs(runtime.customJs)}
          showAnnouncementBanner={runtime.showAnnouncementBanner}
          announcementText={runtime.announcementText}
          announcementColor={runtime.announcementColor}
          topBannerText={runtime.topBannerText}
          topBannerLink={runtime.topBannerLink}
          topBannerEnabled={runtime.topBannerEnabled}
        />
        <StorefrontFrame header={<Suspense fallback={<div className="h-24 border-b border-emerald-100 bg-ui-surface" aria-label="Menyu yüklənir" />}><Header /></Suspense>} footer={<><StorefrontSocialProof /><StorefrontSupportBar /><StoreFooter /></>} chat={<ChatWidget/>}>
          {children}
        </StorefrontFrame>
        <StorefrontWidgets />
        <ScrollToTop />
        <StorefrontActivityTracker />
    </StorefrontThemeProvider>
  );
}
