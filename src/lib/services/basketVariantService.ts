import type { Transaction } from '@/lib/db';
import { baskets, basketVariants, basketContents, basketExtras, basketProducts, orderItems, products, productVariants } from '@/lib/db/schema';
import { and, eq, inArray } from 'drizzle-orm';
import type { z } from 'zod';
import type { basketVariantsWriteSchema, basketCompositionWriteSchema } from '@/lib/validations/variantSchemas';
import { planBasketVariants } from '@/lib/commerce/variant-edit-plan';
import { CommerceError } from '@/lib/commerce/errors';

type PackageWrites = z.infer<typeof basketVariantsWriteSchema>;
export async function writeBasketVariants(tx: Transaction, basketId: string, incoming: PackageWrites) {
  const existing = await tx.select().from(basketVariants).where(eq(basketVariants.basketId, basketId)).for('update');
  const submittedIds = incoming.flatMap(v => v.id ? [v.id] : []);
  if (submittedIds.length) {
    const claimed = await tx.select().from(basketVariants).where(inArray(basketVariants.id, submittedIds));
    if (claimed.some(row => row.basketId !== basketId)) throw new CommerceError('Variant başqa səbətə aiddir');
  }
  const references = existing.length ? await tx.select({ id: orderItems.basketVariantId }).from(orderItems)
    .where(inArray(orderItems.basketVariantId, existing.map(v => v.id))) : [];
  const { planned, removed } = planBasketVariants(existing, incoming, references.flatMap(row => row.id ? [row.id] : []), () => crypto.randomUUID());
  if (removed.length) await tx.delete(basketVariants).where(inArray(basketVariants.id, removed));
  const aliases = new Map<string, string>();
  for (const [index, variant] of planned.entries()) {
    const previous = existing.find(row => row.id === variant.id);
    if (incoming[index].id) aliases.set(incoming[index].id!, variant.id);
    const values = { variant: variant.variant, price: variant.price, originalPrice: variant.originalPrice,
      stock: variant.stock ?? previous?.stock ?? 0, gift: variant.gift === undefined ? previous?.gift ?? null : variant.gift, updatedAt: new Date() };
    if (previous) await tx.update(basketVariants).set(values).where(and(eq(basketVariants.id, previous.id), eq(basketVariants.basketId, basketId)));
    else await tx.insert(basketVariants).values({ ...values, id: variant.id, basketId });
    // Omitted collections preserve data; an explicit [] clears it.
    if (variant.contents !== undefined) {
      await tx.delete(basketContents).where(eq(basketContents.basketVariantId, variant.id));
      if (variant.contents.length) await tx.insert(basketContents).values(variant.contents.map(content => ({ ...content, basketVariantId: variant.id })));
    }
    if (variant.extras !== undefined) {
      await tx.delete(basketExtras).where(eq(basketExtras.basketVariantId, variant.id));
      if (variant.extras.length) await tx.insert(basketExtras).values(variant.extras.map(extra => ({ ...extra, basketVariantId: variant.id })));
    }
  }
  await tx.update(baskets).set({ stock: planned.reduce((sum, variant) => sum + (variant.stock ?? existing.find(row => row.id === variant.id)?.stock ?? 0), 0) }).where(eq(baskets.id, basketId));
  return { ids: planned.map(v => v.id), aliases };
}
export async function writeBasketComposition(tx: Transaction, basketId: string, incoming: z.infer<typeof basketCompositionWriteSchema>, aliases = new Map<string, string>()) {
  const productIds = [...new Set(incoming.map(row => row.productId))];
  const [catalog, variants, packages] = await Promise.all([
    productIds.length ? tx.select().from(products).where(inArray(products.id, productIds)) : [],
    productIds.length ? tx.select().from(productVariants).where(inArray(productVariants.productId, productIds)) : [],
    tx.select().from(basketVariants).where(eq(basketVariants.basketId, basketId)),
  ]);
  const rows = incoming.map((item, index) => {
    const product = catalog.find(p => p.id === item.productId);
    if (!product || product.archived) throw new CommerceError('Tərkibdəki məhsul artıq satışda deyil');
    const choices = variants.filter(v => v.productId === item.productId);
    const variant = item.productVariantId ? choices.find(v => v.id === item.productVariantId) : choices.find(v => v.isDefault) ?? choices[0];
    if (!variant) throw new CommerceError('Tərkibdə seçilmiş variant məhsula aid deyil və ya mövcud deyil');
    const scope = item.basketVariantId ? aliases.get(item.basketVariantId) ?? item.basketVariantId : null;
    if (scope && !packages.some(v => v.id === scope)) throw new CommerceError('Tərkib sətri başqa səbət paketinə aiddir');
    return { ...item, basketId, basketVariantId: scope, productVariantId: variant.id, displayOrder: item.displayOrder ?? index };
  });
  await tx.delete(basketProducts).where(eq(basketProducts.basketId, basketId));
  if (rows.length) await tx.insert(basketProducts).values(rows);
}
