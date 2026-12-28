import type { Basket } from '@/types/basket';
import type { Product } from '@/lib/store';
import { basketOffer } from './basket-offer';
import { basketVariantRows } from './basket-builder-draft';
import { productOffer } from './product-offer';
import { resolveImageUrl } from '@/utils/product';

export interface BasketCompositionRow {
  key: string;
  productId: string;
  productVariantId: string | null;
  name: string;
  qty: number;
  unit?: string;
  variantName?: string;
  unitPrice: number | null;
  lineTotal: number | null;
  image: string;
  origin?: string;
  highlight: boolean;
  stock?: number;
}

/**
 * Səbətin REAL tərkibini məhsul kataloqu ilə birləşdirir.
 * Card preview, contents modal və comparison — hamısı eyni mənbəni istifadə edir.
 * `variantId` verilməyibsə `basketOffer`-ın seçdiyi variant istifadə olunur.
 */
export function basketComposition(
  basket: Basket,
  variantId: string | undefined,
  products: readonly Product[],
): BasketCompositionRow[] {
  const rows = basketVariantRows(basket, variantId ?? basketOffer(basket).variant?.id);
  const byId = new Map(products.map(product => [product.id, product]));
  const quotedAt = new Date();
  return rows.flatMap((comp, index) => {
    const qty = Number(comp.quantity);
    if (!Number.isSafeInteger(qty) || qty < 1) return [];
    const product = byId.get(comp.productId);
    const offer = product ? productOffer(product, comp.productVariantId || undefined, quotedAt) : undefined;
    const unitPrice = offer?.available ? offer.price : null;
    const rawImage = product?.images?.[0] ?? product?.image;
    return [{
      key: comp.id || `${comp.productId}-${comp.productVariantId ?? 'base'}-${index}`,
      productId: comp.productId,
      productVariantId: comp.productVariantId ?? null,
      name: product?.name || comp.productName || 'Kənd məhsulu',
      qty,
      unit: offer?.variant?.unit || comp.unit || product?.unit || undefined,
      variantName: offer?.variant?.name,
      unitPrice,
      lineTotal: unitPrice === null ? null : Math.round(unitPrice * 100) * qty / 100,
      image: resolveImageUrl(
        typeof rawImage === 'string' ? rawImage : (rawImage as { url?: string } | undefined)?.url,
        '',
      ),
      origin: product?.originRegion || basket.origin || undefined,
      highlight: Boolean(comp.highlight),
      stock: offer?.variant ? offer.stock : undefined,
    }];
  });
}

/** Variant-ın mətni kimi yazılmış tərkibi (məhsul sətri yoxdursa). */
export function basketTextContents(basket: Basket, variantId: string | undefined): string[] {
  const variant = basket.variants?.find(v => v.id === variantId);
  return (variant?.contents ?? [])
    .map(item => (typeof item === 'string' ? item : item?.content ?? '').trim())
    .filter(Boolean);
}
