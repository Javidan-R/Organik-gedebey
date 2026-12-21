// src/app/(storefront)/baskets/[slug]/page.tsx
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { baskets, basketContents, basketExtras } from '@/lib/db/schema';
import { eq, and, asc } from 'drizzle-orm';
import BasketDetailClient from './BasketDetailClient';
import type { Metadata } from 'next';
import type { Basket } from '@/types/basket';
import { formatPublicProducts } from '@/lib/utils/productFormatter';

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ variant?: string | string[] }>;
}

export const revalidate = 0;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (slug === 'build') {
    return { title: 'Fərdi Səbət Konstruktoru | Yaylaq' };
  }

  const basket = await db.query.baskets.findFirst({
    where: and(eq(baskets.slug, slug), eq(baskets.archived, false), eq(baskets.isActive, true)),
  });

  if (!basket) return { title: 'Səbət tapılmadı | Yaylaq' };

  return {
    title: `${basket.name} – Təbii Kənd Səbəti | Yaylaq`,
    description: basket.tagline || basket.description,
  };
}

export default async function BasketDetailPage({ params, searchParams }: Props) {
  const [{ slug }, { variant }] = await Promise.all([params, searchParams]);

  // Əgər istifadəçi səhvən dinamik marşrut üzərindən build-ə daxil olarsa, birbaşa builder-ə yönləndiririk:
  if (slug === 'build') {
    redirect('/baskets/build');
  }

  const basket = await db.query.baskets.findFirst({
    where: and(eq(baskets.slug, slug), eq(baskets.archived, false), eq(baskets.isActive, true)),
    with: {
      media: {
        orderBy: (media, { asc }) => [asc(media.displayOrder)],
      },
      variants: {
        with: {
          contents: {
            orderBy: [asc(basketContents.displayOrder)],
          },
          extras: {
            orderBy: [asc(basketExtras.displayOrder)],
          },
        },
      },
      products: {
        with: {
          product: {
            with: {
              images: { limit: 1 },
              variants: true,
            },
          },
        },
      },
    },
  });

  if (!basket || basket.archived) {
    notFound();
  }

  const products = new Map(basket.products.flatMap(({ product }) =>
    product && !product.archived ? [[product.id, product] as const] : [],
  ));
  const initialProducts = formatPublicProducts([...products.values()]);
  // Decimal sahələri təhlükəsiz string/number çevirməsi ilə client-ə ötürürük:
  const normalizedBasket = {
    ...basket,
    stock: Number(basket.stock || 0),
    discount: Number(basket.discount || 0),
    variants: (basket.variants || []).map((v) => ({
      ...v,
      price: String(v.price || '0'),
      originalPrice: v.originalPrice ? String(v.originalPrice) : null,
      stock: Number(v.stock || 0),
      contents: v.contents || [],
      extras: v.extras || [],
    })),
    products: (basket.products || []).map(({ product, ...row }) => ({
      ...row,
      quantity: String(row.quantity ?? ''),
      productName: product?.name,
    })),
  };

  return <BasketDetailClient key={`${basket.id}:${typeof variant === 'string' ? variant : ''}`} basket={normalizedBasket as unknown as Basket} initialProducts={initialProducts} initialVariantId={typeof variant === 'string' ? variant : undefined} />;
}