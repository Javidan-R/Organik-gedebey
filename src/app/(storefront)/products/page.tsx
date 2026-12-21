import { getRuntimeSettings } from '@/lib/storefront/runtime-settings';
import type { FormattedProduct } from './ProductsPageClient';
import { storefrontProductsPageSize } from '@/lib/data/catalog-client';
import { getPublicCatalog } from '@/lib/data/catalog';
// src/app/(storefront)/products/page.tsx
import { Metadata } from 'next';
import { ProductsPageClient } from './ProductsPageClient';

export const revalidate = 0; // Həmişə canlı məlumat

const catalogTitle = 'Kənd məhsulları · Bal, pendir və qaymaq';
const catalogDescription = 'Azərbaycanın bölgələrindən bal, pendir, qaymaq və digər kənd məhsullarını kəşf edin. Qiymət, məhsul növü və mənşəyə görə seçim edin.';

export const metadata: Metadata = {
  title: catalogTitle,
  description: catalogDescription,
  alternates: { canonical: '/products' },
  openGraph: {
    title: `${catalogTitle} | Yaylaq`,
    description: catalogDescription,
    url: '/products',
    images: [{ url: '/images/home/yaylaq-sufre.jpg', alt: 'Yaylaq kənd süfrəsi' }],
    type: 'website',
    siteName: 'Yaylaq',
    locale: 'az_AZ',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${catalogTitle} | Yaylaq`,
    description: catalogDescription,
    images: ['/images/home/yaylaq-sufre.jpg'],
  },
};

async function getInitialData() {
  const data = await getPublicCatalog({ limit: storefrontProductsPageSize }).catch(() => undefined);
  return {
    initialData: data ? { ...data, products: data.products as unknown as FormattedProduct[] } : undefined,
    referenceTime: Date.now(),
  };
}

export default async function ProductsPage() {
  const [{ initialData, referenceTime }, settings] = await Promise.all([getInitialData(), getRuntimeSettings()]);
  return <ProductsPageClient initialData={initialData} regionSettings={settings.productRegions} referenceTime={referenceTime} />;
}
