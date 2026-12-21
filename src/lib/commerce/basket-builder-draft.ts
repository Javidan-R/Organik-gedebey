import { basketOffer } from './basket-offer';
import { productOffer, remainingPackQuantity } from './product-offer';
import { CUSTOM_SIZES } from './rules';
import type { BuilderTemplateItem } from './builder-template';
import type { Basket } from '@/types/basket';
import type { Product } from '@/types/products';
import { resolveImageUrl } from '@/utils/product';

export type CatalogBuilderDraft = {
  baseBasketId: string;
  basketName: string;
  items: BuilderTemplateItem[];
};

export function basketVariantRows(basket: Basket, variantId?: string) {
  return (basket.products ?? []).filter(row => !row.basketVariantId || row.basketVariantId === variantId);
}

export function prepareCatalogBuilderDraft(
  basket: Basket,
  products: readonly Product[],
  selectedVariantId?: string,
): CatalogBuilderDraft {
  if (basket.archived || basket.isActive === false) throw new Error('Bu səbət hazırda əlçatan deyil.');
  const offer = basketOffer(basket, selectedVariantId);
  if (!offer.variant) throw new Error('Səbət variantı tapılmadı.');
  const rows = basketVariantRows(basket, offer.variant.id);
  if (!rows.length) throw new Error('Bu variant üçün fərdiləşdirilə bilən məhsul siyahısı yoxdur.');

  const byProduct = new Map(products.map(product => [product.id, product]));
  const items = new Map<string, BuilderTemplateItem>();
  const quotedAt = new Date();

  for (const row of rows) {
    const product = byProduct.get(row.productId);
    const label = product?.name || row.productName || 'Səbətdəki məhsullardan biri';
    const amount = Number(row.quantity);
    if (!Number.isSafeInteger(amount) || amount < 1) {
      throw new Error(`${label} üçün miqdar düzgün təyin edilməyib.`);
    }
    if (!product) throw new Error(`${label} hazırda kataloqda əlçatan deyil.`);
    const pack = productOffer(product, row.productVariantId || undefined, quotedAt);
    if (!pack.variant || !pack.available) throw new Error(`${label} üçün seçilən variant stokda yoxdur.`);

    const key = `${product.id}:${pack.variant.id}`;
    const existing = items.get(key);
    if (amount > remainingPackQuantity(pack.stock, existing?.quantity ?? 0)) {
      throw new Error(`${label} üçün səbətin tələb etdiyi miqdar stokda yoxdur.`);
    }
    if (existing) {
      existing.quantity += amount;
      continue;
    }

    items.set(key, {
      productId: product.id,
      variantId: pack.variant.id,
      productName: product.name,
      unitPrice: pack.price,
      quantity: amount,
      unit: pack.variant.unit || row.unit || product.unit || 'ədəd',
      image: resolveImageUrl(product.images?.[0] || product.image, '/placeholder.jpg'),
      originRegion: product.originRegion,
      stock: pack.stock,
    });
  }

  if (items.size > CUSTOM_SIZES.family.maxProducts) {
    throw new Error(`Bu səbətdə qurucunun dəstəklədiyi ${CUSTOM_SIZES.family.maxProducts} məhsuldan çox seçim var.`);
  }
  return { baseBasketId: basket.id, basketName: basket.name, items: [...items.values()] };
}
