import { basketTextContents } from './basket-composition';
import { basketVariantRows } from './basket-builder-draft';
import { basketOffer } from './basket-offer';
import { resolveImageUrl } from '@/utils/product';
import type { Basket } from '@/types/basket';

// Yalnız anlamlı mətn — "-", "–", boş və tək simvol luşları filtrləyir.
const isJunkContent = (value: string) => {
  const trimmed = value.trim();
  return trimmed.length > 1 && /[\p{L}\p{N}]/u.test(trimmed);
};

export function selectBasketIdeas(baskets: readonly Basket[], limit = 4) {
  // Keep the catalog order within each merchandising group.
  const ordered = [...baskets].sort((a, b) => Number(Boolean(b.bestseller)) - Number(Boolean(a.bestseller)));
  return ordered.flatMap(basket => {
    const offer = basketOffer(basket);
    if (basket.source === 'custom' || basket.type === 'custom' || !basket.slug || !offer.available || !offer.variant) return [];
    const variantId = offer.variant.id;
    const composition = basketVariantRows(basket, variantId)
      .map(item => item.productName?.trim()).filter((name): name is string => typeof name === 'string' && isJunkContent(name));
    const configured = basketTextContents(basket, variantId).filter(isJunkContent);
    const contents = [...new Set(composition.length ? composition : configured)];
    const photo = [...(basket.media ?? [])]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .find(item => item.type === 'image' && resolveImageUrl(item.url, ''));
    return [{
      id: basket.id,
      title: basket.name,
      tagline: basket.tagline?.trim() || undefined,
      type: basket.type,
      origin: basket.origin?.trim() || undefined,
      image: resolveImageUrl(photo?.url, ''),
      alt: photo?.altText?.trim() || basket.name,
      contents: contents.slice(0, 8),
      moreContents: Math.max(0, contents.length - 8),
      variant: offer.variant.variant,
      price: offer.price,
      originalPrice: offer.originalPrice,
      discountPercent: offer.discountPercent,
      stock: offer.stock,
      bestseller: Boolean(basket.bestseller),
      href: `/baskets/${encodeURIComponent(basket.slug)}?${new URLSearchParams({ variant: variantId })}`,
    }];
  }).slice(0, limit);
}
