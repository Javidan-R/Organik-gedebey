import { productOffer } from './product-offer';
import { variantLabels } from './variant-labels';
import { getFirstImageUrl } from '@/utils/product';
import type { Product } from '@/types/products';

export const ACCOUNT_OFFER_LIMIT = 12;

export type AccountOffer = {
  id: string;
  href: string;
  name: string;
  image: string;
  region: string | null;
  pack: string | null;
  price: number;
  regularPrice: number;
  discounted: boolean;
  saved: boolean;
  purchased: boolean;
  featured: boolean;
};

export type AccountOffersResponse = { offers: AccountOffer[] };

export function buildAccountOffers(
  products: readonly Product[],
  favorites: ReadonlyMap<string, string | null>,
  purchased: ReadonlySet<string>,
  at: Date,
): AccountOffer[] {
  const offers: AccountOffer[] = [];
  for (const product of products) {
    const saved = favorites.has(product.id);
    const previouslyPurchased = purchased.has(product.id);
    const savedPackId = favorites.get(product.id);
    const savedPack = savedPackId ? productOffer(product, savedPackId, at) : null;
    const offer = savedPack?.available ? savedPack : productOffer(product, undefined, at);
    if (!offer.available || !offer.variant) continue;

    const discounted = offer.price < offer.basePrice;
    if (!saved && !previouslyPurchased && !discounted && !product.isFeatured) continue;

    const variantIndex = product.variants.findIndex(variant => variant.id === offer.variant?.id);
    offers.push({
      id: product.id,
      href: `/products/${encodeURIComponent(product.slug || product.id)}?variant=${encodeURIComponent(offer.variant.id)}`,
      name: product.name,
      image: getFirstImageUrl(product, ''),
      region: product.originRegion ?? null,
      pack: variantLabels(product.variants)[variantIndex] ?? null,
      price: offer.price,
      regularPrice: offer.basePrice,
      discounted,
      saved,
      purchased: previouslyPurchased,
      featured: product.isFeatured,
    });
  }

  const ranked = offers.sort((a, b) =>
    Number(b.saved && b.discounted) - Number(a.saved && a.discounted) ||
    Number(b.purchased && b.discounted) - Number(a.purchased && a.discounted) ||
    Number(b.saved) - Number(a.saved) ||
    Number(b.discounted) - Number(a.discounted) ||
    Number(b.purchased) - Number(a.purchased) ||
    Math.round((b.regularPrice - b.price) * 100) - Math.round((a.regularPrice - a.price) * 100) ||
    a.id.localeCompare(b.id)
  );
  // Reserve room for every available reason so one large wishlist cannot hide campaigns.
  const shortlist = new Set([
    ...ranked.filter(offer => offer.saved).slice(0, 3),
    ...ranked.filter(offer => offer.discounted).slice(0, 3),
    ...ranked.filter(offer => offer.purchased).slice(0, 3),
  ]);
  for (const offer of ranked) {
    if (shortlist.size >= ACCOUNT_OFFER_LIMIT) break;
    shortlist.add(offer);
  }
  return ranked.filter(offer => shortlist.has(offer));
}
