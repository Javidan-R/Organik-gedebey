import { productOffer } from './product-offer';
import { moneyCents } from './rules';
import type { Product } from '@/types/products';

export function suggestBasketProducts(
  products: readonly Product[],
  excludedProductIds: ReadonlySet<string>,
  remainingCents: number,
  slots: number,
) {
  if (!Number.isSafeInteger(remainingCents) || remainingCents <= 0 || slots <= 0) return [];
  const seen = new Set(excludedProductIds);
  const candidates = products.flatMap(product => {
    if (seen.has(product.id)) return [];
    const offer = productOffer(product);
    if (!offer.available || !offer.variant || offer.price <= 0) return [];
    seen.add(product.id);
    return [{ product, variant: offer.variant, priceCents: moneyCents(offer.price) }];
  }).sort((a, b) => a.priceCents - b.priceCents || a.product.id.localeCompare(b.product.id));

  const selected: typeof candidates = [];
  let balance = remainingCents;
  for (const candidate of candidates) {
    if (selected.length >= slots || candidate.priceCents > balance) break;
    selected.push(candidate);
    balance -= candidate.priceCents;
  }
  return selected;
}
