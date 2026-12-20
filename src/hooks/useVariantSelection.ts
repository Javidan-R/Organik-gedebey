'use client';
import { useCallback, useState } from 'react';
import { productOffer, type OfferProduct, type OfferVariant } from '@/lib/commerce/product-offer';

/** Selection follows UUIDs across reorder/refetch. A removed explicit choice is never silently replaced. */
export function useVariantSelection<V extends OfferVariant>(product: OfferProduct<V> & { id?: string }, initialVariantId?: string) {
  const [selection, setSelection] = useState<{ productId?: string; initialVariantId?: string; id: string }>();
  const initialId = product.variants?.some(variant => variant.id === initialVariantId) ? initialVariantId : undefined;
  const selectedId = selection && selection.productId === product.id && selection.initialVariantId === initialVariantId
    ? selection.id : initialId;
  const offer = productOffer(product, selectedId);
  const selectId = useCallback((id: string) => {
    if (product.variants?.some(variant => variant.id === id)) setSelection({ productId: product.id, initialVariantId, id });
  }, [product.id, product.variants, initialVariantId]);
  const selectIndex = useCallback((index: number) => {
    const variant = product.variants?.[index];
    if (variant) selectId(variant.id);
  }, [product.variants, selectId]);
  return { selectedId, offer, selectedIndex: (product.variants ?? []).findIndex(variant => variant.id === offer.variant?.id),
    selectId, selectIndex, missing: Boolean(selectedId && !offer.variant) };
}
