import { getProductBySlug as getProductData } from '@/lib/data/products';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { ProductDetailClient } from './ProductDetailClient';
import { ProductStructuredData } from '@/components/seo/ProductStructuredData';
import { Package } from 'lucide-react';

export const revalidate = 0; // Həmişə aktual stok və qiyməti göstər

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductData(slug);

  if (!product) {
    return {
      title: 'Məhsul tapılmadı | Yaylaq',
      description: 'Axtardığınız kənd məhsulu hazırda satışda yoxdur.',
    };
  }

  const imageUrl = product.images?.[0]?.url || '/og-image.jpg';

  return {
    title: `${product.name} | Yaylaq`,
    description: product.shortDescription || product.description?.slice(0, 160) || 'Təbii kənd məhsulu',
    openGraph: {
      title: product.name,
      description: product.shortDescription || product.description || '',
      images: [imageUrl],
      type: 'website',
    },
  };
}

export default async function ProductDetailPage({
  params, searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variant?: string | string[] }>;
}) {
  const [{ slug }, { variant }] = await Promise.all([params, searchParams]);
  const product = await getProductData(slug);

  if (!product) notFound();

  const initialVariantId = typeof variant === "string" ? variant : undefined;
  return (
    <>
      <ProductStructuredData product={product} />
      <ProductDetailClient key={`${product.id}:${initialVariantId ?? ""}`} initialProduct={product} initialVariantId={initialVariantId} />
    </>
  );
}
