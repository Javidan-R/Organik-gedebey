'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { requestJson } from '@/lib/api/client';
import { basketOffer } from '@/lib/commerce/basket-offer';
import { basketVariantRows, prepareCatalogBuilderDraft } from '@/lib/commerce/basket-builder-draft';
import { useBasketStore } from '@/stores/basketStore';
import type { Basket } from '@/types/basket';
import type { Product } from '@/types/products';

export function useCustomizeCatalogBasket() {
  const router = useRouter();
  const activeRequest = useRef<AbortController | null>(null);
  const [pendingBasketId, setPendingBasketId] = useState<string>();

  useEffect(() => () => activeRequest.current?.abort(), []);

  const customize = useCallback(async (basket: Basket, variantId?: string) => {
    if (activeRequest.current) return false;

    const variant = basketOffer(basket, variantId).variant;
    const ids = [...new Set(basketVariantRows(basket, variant?.id).map(row => row.productId))];
    if (!variant || !ids.length) {
      toast.error('Bu variant üçün fərdiləşdirilə bilən məhsul siyahısı yoxdur.');
      return false;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    setPendingBasketId(basket.id);

    try {
      const requests = [];
      for (let offset = 0; offset < ids.length; offset += 50) {
        const params = new URLSearchParams({ ids: ids.slice(offset, offset + 50).join(','), includeCategories: 'false' });
        requests.push(requestJson<{ products: Product[] }>(`/api/products?${params}`, {
          signal: controller.signal,
          cache: 'no-store',
        }));
      }
      const results = await Promise.all(requests);
      if (controller.signal.aborted) return false;

      const draft = prepareCatalogBuilderDraft(basket, results.flatMap(result => result.products), variant.id);
      useBasketStore.setState({ builderDraft: draft });
      toast.success(`${draft.items.length} məhsul səbət qurucusuna köçürüldü.`);
      router.push('/baskets/build');
      return true;
    } catch (error) {
      if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : 'Səbət yüklənmədi.');
      return false;
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setPendingBasketId(undefined);
    }
  }, [router]);

  return { customize, pendingBasketId };
}
