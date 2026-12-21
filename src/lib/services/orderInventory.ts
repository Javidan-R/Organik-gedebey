import type { Transaction } from '@/lib/db';
import { baskets, basketVariants, inventoryLogs, productVariants } from '@/lib/db/schema';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { CommerceError } from '@/lib/commerce/errors';

type OrderStockLine = {
  productId: string | null;
  basketId: string | null;
  variantId: string | null;
  basketVariantId: string | null;
  qty: number;
  unit: string | null;
};

type Movement = { kind: 'basket' | 'product'; id: string; ownerId: string | null; qty: number; unit: string | null };

function movements(lines: readonly OrderStockLine[]) {
  const changes = new Map<string, Movement>();
  for (const line of lines) {
    if (line.variantId && line.basketVariantId) throw new CommerceError('Stok sətrində iki variant göstərilib', 409);
    const kind = line.basketVariantId ? 'basket' : 'product';
    const id = line.basketVariantId ?? line.variantId;
    if (!id) continue;
    const key = `${kind}:${id}`;
    const previous = changes.get(key);
    const ownerId = kind === 'basket' ? line.basketId : line.productId;
    if (ownerId && previous?.ownerId && ownerId !== previous.ownerId) {
      throw new CommerceError('Variantın mənşəyi sifarişlə uyğun gəlmir', 409);
    }
    const qty = (previous?.qty ?? 0) + line.qty;
    if (!Number.isSafeInteger(line.qty) || line.qty < 1 || qty > 2_147_483_647) {
      throw new CommerceError('Sifarişdə stok miqdarı düzgün deyil', 409);
    }
    changes.set(key, { kind, id, ownerId: ownerId ?? previous?.ownerId ?? null, qty, unit: previous?.unit ?? line.unit });
  }
  return [...changes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, movement]) => movement);
}

export async function moveOrderInventory(
  tx: Transaction,
  lines: readonly OrderStockLine[],
  context: { orderId: string; orderNumber: string; actorId: string; direction: 'sale' | 'return' },
) {
  const changes = movements(lines);
  const now = new Date();
  const sale = context.direction === 'sale';
  const basketIds = changes.flatMap(change => change.kind === 'basket' ? [change.id] : []);
  const packages = basketIds.length
    ? await tx.select({ id: basketVariants.id, basketId: basketVariants.basketId }).from(basketVariants)
      .where(inArray(basketVariants.id, basketIds))
    : [];
  if (packages.length !== basketIds.length) throw new CommerceError('Sifarişdəki səbət variantı tapılmadı', 409);
  const packageOwner = new Map(packages.map(pack => [pack.id, pack.basketId]));
  const parentIds = [...new Set(packages.map(pack => pack.basketId))];
  // Catalogue editors also lock the basket before updating its variants.
  if (parentIds.length) {
    await tx.select({ id: baskets.id }).from(baskets).where(inArray(baskets.id, parentIds))
      .orderBy(asc(baskets.id)).for('update');
  }

  const journal: (typeof inventoryLogs.$inferInsert)[] = [];
  for (const { kind, id, ownerId, qty, unit } of changes) {
    if (kind === 'basket') {
      if (ownerId && packageOwner.get(id) !== ownerId) throw new CommerceError('Variant başqa səbətə aiddir', 409);
      const [pack] = await tx.update(basketVariants)
        .set({ stock: sale ? sql`stock - ${qty}` : sql`stock + ${qty}`, updatedAt: now })
        .where(and(eq(basketVariants.id, id), sale ? sql`stock >= ${qty}` : undefined))
        .returning({ id: basketVariants.id });
      if (!pack) throw new CommerceError('Səbət variantının stoku dəyişib və ya kifayət deyil', 409);
      continue;
    }

    const [variant] = await tx.update(productVariants)
      .set({ stock: sale ? sql`stock - ${qty}` : sql`stock + ${qty}`, updatedAt: now })
      .where(and(eq(productVariants.id, id), ownerId ? eq(productVariants.productId, ownerId) : undefined,
        sale ? sql`stock >= ${qty}` : undefined))
      .returning({ stock: productVariants.stock, productId: productVariants.productId });
    if (!variant) throw new CommerceError('Məhsul variantının stoku dəyişib və ya kifayət deyil', 409);
    const delta = sale ? -qty : qty;
    journal.push({
      productId: variant.productId, variantId: id, type: sale ? 'SALE' : 'RETURN',
      qtyChange: delta, qtyBefore: variant.stock - delta, qtyAfter: variant.stock, unit: unit || 'ədəd',
      refType: 'ORDER', refId: context.orderId,
      notes: sale ? `Sifariş #${context.orderNumber} təsdiqləndi` : `Sifariş #${context.orderNumber} üzrə stok bərpa edildi`,
      createdBy: context.actorId, createdAt: now,
    });
  }
  if (journal.length) await tx.insert(inventoryLogs).values(journal);

  if (parentIds.length) {
    const variants = await tx.select({ basketId: basketVariants.basketId, stock: basketVariants.stock })
      .from(basketVariants).where(inArray(basketVariants.basketId, parentIds));
    const totals = new Map<string, number>();
    for (const variant of variants) totals.set(variant.basketId, (totals.get(variant.basketId) ?? 0) + (variant.stock ?? 0));
    for (const id of parentIds) {
      await tx.update(baskets).set({ stock: totals.get(id) ?? 0, updatedAt: now }).where(eq(baskets.id, id));
    }
  }
}
