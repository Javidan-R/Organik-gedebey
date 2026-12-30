import { saleUnitSnapshot } from '@/lib/commerce/stock-measure';
import { db, type DB } from '@/lib/db';
import { products, productVariants } from '@/lib/db/schema';
import { and, inArray } from 'drizzle-orm';
import { productOffer } from '@/lib/commerce/product-offer';
import { visibleProducts } from '@/lib/db/product-visibility';
import { groupBy } from '@/lib/utils/groupBy';

export interface ResolvedVariant {
  productName: string;
  variantName: string | null;
  variantId: string;
  productId: string;
  price: number;
  stock: number;
  costPrice?: number;
  unit: string;
  isDefault: boolean;
  isProductFallback: boolean;
}

type ProductRow = typeof products.$inferSelect;
type VariantRow = typeof productVariants.$inferSelect;

function resolveProductVariant(
  product: ProductRow | undefined,
  variants: VariantRow[],
  variantId: string | null | undefined,
  quotedAt: Date,
): ResolvedVariant {
  if (!product) throw new Error('Məhsul tapılmadı');
  const selectedId = variantId && variantId !== 'default' ? variantId : undefined;
  if (selectedId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selectedId)) {
    throw new Error('Variant formatı düzgün deyil');
  }
  const offer = productOffer({
    ...product,
    discountValue: Number(product.discountValue ?? 0),
    variants: variants.map(variant => ({ ...variant, price: Number(variant.basePrice), stock: variant.stock ?? 0 })),
  }, selectedId, quotedAt);
  if (!offer.variant) throw new Error('Seçilmiş variant tapılmadı');
  if (!Number.isFinite(Number(offer.variant.basePrice)) || Number(offer.variant.basePrice) < 0) {
    throw new Error('Variant qiyməti düzgün deyil');
  }
  /* Vaxtı keçmiş partiya satışı: açıq seçimdə biznes xətası, avtomatik
     seçimdə isə stok 0-a endirilir ki, assertStock sifarişi saxlasın. */
  const expiryMs = offer.variant.expiryDate ? new Date(offer.variant.expiryDate).getTime() : NaN;
  const expired = Number.isFinite(expiryMs) && expiryMs < quotedAt.getTime();
  if (selectedId && expired) throw new Error('Bu partiyanın son istifadə tarixi keçib — başqa variant seçin');
  return {
    productName: product.name,
    variantName: offer.variant.name ?? null,
    variantId: offer.variant.id,
    productId: product.id,
    price: offer.price,
    stock: expired ? 0 : offer.stock,
    costPrice: offer.variant.costPrice != null ? Number(offer.variant.costPrice) : undefined,
    unit: saleUnitSnapshot({ ...offer.variant, unit: offer.variant.unit || product.unit }),
    isDefault: Boolean(offer.variant.isDefault),
    isProductFallback: false,
  };
}

export async function loadVariantResolver(productIds: readonly string[], database: Pick<DB, 'query'> = db) {
  const ids = [...new Set(productIds)];
  const [productRows, variantRows] = ids.length ? await Promise.all([
    database.query.products.findMany({ where: and(inArray(products.id, ids), visibleProducts) }),
    database.query.productVariants.findMany({
      where: inArray(productVariants.productId, ids),
      orderBy: (rows, { asc }) => [asc(rows.createdAt), asc(rows.id)],
    }),
  ]) : [[], []];
  const productById = new Map(productRows.map(product => [product.id, product]));
  const variantsByProduct = groupBy(variantRows, variant => variant.productId);
  const quotedAt = new Date();
  const resolved = new Map<string, ResolvedVariant>();

  return (productId: string, variantId?: string | null) => {
    const key = `${productId}:${variantId === 'default' ? '' : variantId ?? ''}`;
    const cached = resolved.get(key);
    if (cached) return cached;
    const variant = resolveProductVariant(productById.get(productId), variantsByProduct.get(productId) ?? [], variantId, quotedAt);
    resolved.set(key, variant);
    return variant;
  };
}

export async function resolveVariant(productId: string, variantId: string | null | undefined): Promise<ResolvedVariant> {
  const resolve = await loadVariantResolver([productId]);
  return resolve(productId, variantId);
}

export function validateStock(variant: ResolvedVariant, requestedQty: number): boolean {
  return variant.stock >= requestedQty;
}
