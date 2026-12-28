import { productOffer, type OfferProduct } from './product-offer';
import { CUSTOM_SIZES, customExtrasPrice, MAX_LINE_QUANTITY } from './rules';

export type CustomSelection = { kind?: 'table'; templateId?: string; tableName?: string; basketSize?: string; gifts?: string[]; deliverySpeed?: string;
  products?: Array<{ productId: string; variantId: string; quantity: number }> };
/** Reprice a custom cart snapshot from current product offers, including every component's stock. */
export function customBasketQuote(config: CustomSelection | undefined, catalog: Array<OfferProduct & { id: string }>) {
  if (!config?.products?.length) return null;
  const isTable = config.kind === 'table';
  if (!Object.hasOwn(CUSTOM_SIZES, config.basketSize ?? '')) return null;
  if (isTable && ((config.gifts?.length ?? 0) > 0 || (config.deliverySpeed && config.deliverySpeed !== 'standard'))) return null;
  if (config.products.length > CUSTOM_SIZES[config.basketSize as keyof typeof CUSTOM_SIZES].maxProducts) return null;
  try {
    let cents = isTable ? 0 : Math.round(customExtrasPrice(config.basketSize!, config.gifts ?? [], config.deliverySpeed ?? 'standard') * 100);
    const components = new Map<string, { quantity: number; stock: number }>();
    for (const selection of config.products) {
      if (!Number.isSafeInteger(selection.quantity) || selection.quantity < 1 || selection.quantity > MAX_LINE_QUANTITY) return null;
      const product = catalog.find(p => p.id === selection.productId);
      if (!product) return null;
      const offer = productOffer(product, selection.variantId);
      if (!offer.variant || product.archived || product.isActive === false) return null;
      const sourcePrice = offer.variant.price ?? offer.variant.basePrice ?? product.price ?? product.basePrice;
      if (sourcePrice == null || (typeof sourcePrice === 'string' && sourcePrice.trim() === '') || !Number.isFinite(Number(sourcePrice)) || Number(sourcePrice) < 0) return null;
      cents += Math.round(offer.price * 100) * selection.quantity;
      const key = `${selection.productId}:${selection.variantId}`;
      const previous = components.get(key)?.quantity ?? 0;
      components.set(key, { quantity: previous + selection.quantity, stock: offer.stock });
    }
    return { price: cents / 100, stock: Math.min(MAX_LINE_QUANTITY, ...[...components.values()].map(c => Math.floor(Math.min(MAX_LINE_QUANTITY, c.stock) / c.quantity))) };
  } catch { return null; }
}
