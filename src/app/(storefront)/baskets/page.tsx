import { unstable_cache } from 'next/cache';
import { getInitialPublicBasketCatalog } from '@/lib/data/baskets';
import { getPublicCatalog } from '@/lib/data/catalog';
import { storefrontProductsPageSize } from '@/lib/data/catalog-client';
import type { Basket } from '@/types/basket';
import BasketsPageClient from './BasketsPageClient';
import '../home-marketing.css';

const initialProducts = unstable_cache(
  () => getPublicCatalog({ limit: storefrontProductsPageSize }),
  ['baskets-page-products-v2'],
  { revalidate: 15, tags: ['catalog'] },
);

export default async function BasketsPage() {
  const [baskets, products] = await Promise.all([
    getInitialPublicBasketCatalog().catch(() => undefined),
    initialProducts().catch(() => undefined),
  ]);
  // The server read model contains Date and numeric database values; use the same JSON contract as the public API.
  const serializedBaskets: Basket[] | undefined = baskets ? JSON.parse(JSON.stringify(baskets.baskets)) : undefined;
  return <BasketsPageClient initialBaskets={serializedBaskets} initialProducts={products} />;
}
