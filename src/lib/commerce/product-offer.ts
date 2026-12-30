import { finalPrice, isDiscountActive } from '../calc';
import { MAX_LINE_QUANTITY } from './rules';

export type OfferVariant = {
  id: string; price?: number; basePrice?: string | number; stock?: number;
  isDefault?: boolean | null; name?: string; unit?: string | null;
  expiryDate?: string | Date | null;
};
export type OfferProduct<V extends OfferVariant = OfferVariant> = {
  variants?: V[]; price?: number; basePrice?: number | string; archived?: boolean | null; isActive?: boolean | null;
  discountType?: string | null; discountValue?: number | null;
  discountStart?: string | Date | null; discountEnd?: string | Date | null;
};

/** One selected sellable pack, not the sum of unrelated variants' stock. */
export function productOffer<V extends OfferVariant>(product: OfferProduct<V>, variantId?: string, at = new Date()) {
  const variants = product.variants ?? [];
  const validPrice = (variant: V) => {
    const value = Number(variant.price ?? variant.basePrice ?? product.price ?? product.basePrice);
    return Number.isFinite(value) && value >= 0;
  };
  /* Vaxtı keçmiş partiya fiziki olaraq satıla bilməz — anbar qəbulunda
     qeyd olunan expiryDate buradan etibarən satışa bağlanır. */
  const isExpired = (v: V) => {
    if (!v.expiryDate) return false;
    const t = new Date(v.expiryDate).getTime();
    return Number.isFinite(t) && t < at.getTime();
  };
  const variant = variantId ? variants.find(v => v.id === variantId)
    : variants.find(v => v.isDefault && (v.stock ?? 0) > 0 && !isExpired(v) && validPrice(v))
      ?? variants.find(v => (v.stock ?? 0) > 0 && !isExpired(v) && validPrice(v))
      ?? variants.find(v => v.isDefault) ?? variants[0];
  const raw = Number(variant?.price ?? variant?.basePrice ?? product.price ?? product.basePrice ?? 0);
  const basePrice = Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) / 100 : 0;
  const rawStock = Number(variant?.stock ?? 0);
  const stock = Number.isFinite(rawStock) ? Math.max(0, Math.floor(rawStock)) : 0;
  const activeDiscount = isDiscountActive(product, at);
  const price = finalPrice(basePrice, activeDiscount ? product.discountType : null, product.discountValue);
  return { variant, basePrice, price, stock, available: Boolean(variant && validPrice(variant) && stock > 0 && !isExpired(variant) && !product.archived && product.isActive !== false),
    discountPercent: basePrice > 0 && price < basePrice ? Math.round((basePrice - price) / basePrice * 100) : 0 };
}

export function remainingPackQuantity(stock: number, alreadyInCart = 0): number {
  if (!Number.isFinite(stock) || !Number.isSafeInteger(alreadyInCart) || alreadyInCart < 0) return 0;
  return Math.max(0, Math.min(MAX_LINE_QUANTITY, Math.floor(stock)) - alreadyInCart);
}

/** Merge partial page/detail responses without deleting other products used by the cart. */
export function mergeProductSnapshots<T extends { id: string }>(previous: T[], incoming: T[]): T[] {
  const byId = new Map(previous.map(item => [item.id, item]));
  for (const item of incoming) byId.set(item.id, item);
  return [...byId.values()];
}
