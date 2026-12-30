import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';

import { APP_CONFIG } from '@/lib/config';
import { AppProviders } from '@/components/AppProviders';
import { ServiceWorkerRegister } from '@/components/performance/ServiceWorkerRegister';
import { WebVitals } from '@/components/performance/WebVitals';
import { SpeedInsights } from '@vercel/speed-insights/next';

export const metadata: Metadata = {
  title: {
    default: 'Yaylaq – Təbii Kənd Məhsulları',
    template: '%s | Yaylaq',
  },
  description: 'Yaylaqda bal, pendir, qaymaq və Azərbaycanın digər kənd nemətlərini seçin. Ünvana çatdırılma və mağazadan təhvil mövcuddur.',
  keywords: [
    'organik məhsullar',
    'kənd məhsulları',
    'Gədəbəy bal',
    'təbii bal',
    'qaymaq',
    'pendir',
  ],
  authors: [{ name: 'Yaylaq', url: 'https://yaylaq.az' }],
  metadataBase: new URL(APP_CONFIG.url),
  openGraph: {
    title: 'Yaylaq – Təbii Kənd Məhsulları',
    description: 'Azərbaycanın kənd nemətləri, gündəlik və bayram süfrəniz üçün.',
    url: APP_CONFIG.url,
    siteName: 'Yaylaq',
    locale: 'az_AZ',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Yaylaq',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Yaylaq',
    description: 'Təbii kənd məhsulları',
    images: ['/og-image.jpg'],
    creator: '@yaylaq',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#20392c',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;

  return (
    <html lang="az" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Yaylaq" />
        <meta name="format-detection" content="telephone=no" />
        <meta name="msapplication-TileColor" content="#4f9f4f" />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        <link rel="icon" href="/yaylaq-mark.jpg" />
        <link rel="apple-touch-icon" href="/yaylaq-mark.jpg" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="preconnect" href="https://res.cloudinary.com" />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link rel="preconnect" href="https://images.unsplash.com" />
        <link rel="dns-prefetch" href="https://images.unsplash.com" />

        {gaId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
              strategy="afterInteractive"
            />
            <Script id="ga-init" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${gaId}', {
                  page_path: window.location.pathname,
                });
              `}
            </Script>
          </>
        )}
      </head>
      <body suppressHydrationWarning>
        <WebVitals />
        <ServiceWorkerRegister />
        <AppProviders>{children}</AppProviders>
        <SpeedInsights />
      </body>
    </html>
  );
}
