'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RusticProductCard } from '@/components/ui/organisms/RusticProductCard';
import { HomePhotoStoryCard } from '@/components/ui/organisms/HomePhotoStories';
import { BasketIdeasCatalog } from '@/components/ui/organisms/BasketIdeasCatalog';
import type { Product } from '@/lib/store';
import { useApp } from '@/lib/store';
import { productOffer } from '@/lib/commerce/product-offer';
import { resolveImageUrl } from '@/utils/product';
import { requestJson } from '@/lib/api/client';
import { resolveHomeSections } from '@/lib/storefront/home-layout';
import { filterBreakfastProducts } from '@/utils/storefront_home';

type RecommendationCatalog = {
  products: Product[];
  latest: string[];
  organic: string[];
  breakfast: string[];
  bestsellers: string[];
};

type Pick = {
  id: string;
  label: string;
  name: string;
  image: string;
  price: number;
  href: string;
  product?: Product;
};

export function CartUpsell({ products, inCartIds, inBasketIds }: {
  products: Product[];
  inCartIds: string[];
  inBasketIds: string[];
}) {
  const settings = useApp(state => state.storefrontConfig);
  const addToCart = useApp(state => state.addToCart);
  const layout = settings.homeSectionLayout;
  const breakfastVisible = resolveHomeSections(layout).some(section => section.id === 'breakfast' && section.visible && (!section.device || section.device === 'all'));
  const catalog = useQuery({
    queryKey: ['cart-recommendations'],
    queryFn: ({ signal }) => requestJson<RecommendationCatalog>('/api/products/cart-recommendations', { signal }),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const picks = useMemo(() => {
    const data = catalog.data;
    const candidates = [...new Map([...products, ...(data?.products ?? [])].map(product => [product.id, product])).values()]
      .filter(product => !inCartIds.includes(product.id) && productOffer(product).available);
    const byId = new Map(candidates.map(product => [product.id, product]));
    const latest = [...candidates].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const used = new Set<string>();
    const result: Pick[] = [];
    function choose(ids: string[], label: string, link?: string): boolean {
      const product = ids.map(id => byId.get(id)).find(product => product && !used.has(product.id));
      if (!product) return false;
      used.add(product.id);
      const offer = productOffer(product);
      result.push({
        id: product.id,
        label,
        name: product.name,
        image: resolveImageUrl(product.images?.[0] || product.image, '/placeholder.jpg'),
        price: offer.price,
        href: link ?? `/products/${encodeURIComponent(product.slug)}?${new URLSearchParams({ variant: offer.variant?.id ?? 'default' })}`,
        product: link ? undefined : product,
      });
      return true;
    }

    const breakfastIds = data?.breakfast ?? [...new Set([...filterBreakfastProducts(candidates), ...candidates.filter(product => /bal|qaymaq|pendir|yağ|yumurta|qatıq|süd|kəsmik/i.test(product.name))].map(product => product.id))];
    const bestsellers = data?.bestsellers ?? latest.filter(product => product.soldCount > 0).sort((a, b) => b.soldCount - a.soldCount).map(product => product.id);
    const organic = data?.organic ?? latest.filter(product => product.isOrganic).map(product => product.id);
    const newest = data?.latest ?? latest.map(product => product.id);
    // Reserve verified merchandising categories before filling any general slots.
    const hasBestseller = choose(bestsellers, 'Ən çox satılan');
    choose(newest, 'Ən yeni');
    choose(breakfastIds, 'Səhər süfrəsi', breakfastVisible ? '/#breakfast' : '/products?tag=s%C9%99h%C9%99r%20yem%C9%99yi');
    const hasOrganic = choose(organic, 'Organik');
    if (!catalog.isPending && !hasBestseller) choose(newest, 'Yaylaq seçimi');
    if (!catalog.isPending && !hasOrganic) choose(newest, 'Digər seçim');

    const displayOrder = ['Səhər süfrəsi', 'Ən çox satılan', 'Yaylaq seçimi', 'Ən yeni', 'Organik', 'Digər seçim'];
    result.sort((a, b) => displayOrder.indexOf(a.label) - displayOrder.indexOf(b.label));
    return result;
  }, [catalog.data, catalog.isPending, products, inCartIds, breakfastVisible]);

  const breakfast = picks.find(pick => pick.label === 'Səhər süfrəsi');
  const productPicks = picks.filter(pick => pick.product !== undefined);

  return (
    <section className="cart-recommendations cart-recommendations-compact" aria-labelledby="cart-recommendations-title">
      <header className="cart-recommendations-heading">
        <h2 id="cart-recommendations-title">Süfrənizi tamamlayın</h2>
        <p>Səbətinizə uyğun seçilmiş kənd nemətləri.</p>
      </header>
      <div className="cart-recommendation-editorial">
        {breakfast && <HomePhotoStoryCard storyId="morning" settings={settings} hrefOverride={breakfast.href}
          compact preview={{ name: breakfast.name, image: breakfast.image, price: breakfast.price }} />}
        <BasketIdeasCatalog variant="cart" excludeIds={inBasketIds} />
      </div>
      {productPicks.length > 0 && (
        <ul className="cart-recommendation-products">
          {productPicks.map((pick, index) => (
            <li key={pick.id}>
              <span className="cart-product-category">{pick.label}</span>
              <RusticProductCard product={pick.product!} addToCart={addToCart} index={index} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
