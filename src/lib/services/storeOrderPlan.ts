// src/lib/services/storeOrderPlan.ts
// "Sabahkı Mağaza Sifarişi" — ortaq biznes məntiqi.
// Plan sətri qəbul olunanda: variant stoku artır → inventory_logs-a
// PURCHASE yazılır → məhsul "Bu Gün Gələnlər" (newarrival) statusuna keçir.
import { and, eq, sql } from 'drizzle-orm';
import type { Transaction } from '@/lib/db';
import {
  inventoryLogs,
  productTags,
  products,
  productVariants,
  storeOrderPlans,
} from '@/lib/db/schema';
import { replenishedUnitCost } from '@/lib/commerce/replenishment';
import { isBusinessDate } from '@/lib/commerce/reporting';

export const STORE_ORDER_ROLES = ['ADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SUPERADMIN'] as const;

export function assertPlanDate(value: string): string {
  if (!isBusinessDate(value)) throw new Error('Tarix düzgün deyil (YYYY-MM-DD)');
  return value;
}

type PlanRow = typeof storeOrderPlans.$inferSelect;

/** Plan sətri əlavə olunanda məhsulu "gələcək" kimi işarələ —
 *  fresh-today "Gələcək" tab-ında görünməsi üçün 'upcoming' teqi.
 *  Məhsul artıq "gələnlər"dədirsə (newarrival) toxunmur. */
export async function markProductPlanned(tx: Transaction, productId: string) {
  const tags = await tx
    .select({ tag: productTags.tag })
    .from(productTags)
    .where(eq(productTags.productId, productId));
  const set = new Set(tags.map((t) => t.tag));
  if (set.has('newarrival')) return;
  if (!set.has('upcoming')) {
    await tx
      .insert(productTags)
      .values({ productId, tag: 'upcoming' })
      .onConflictDoNothing({ target: [productTags.productId, productTags.tag] });
  }
}

/** Məhsulu "Bu Gün Gələnlər" statusuna keçir — upcoming teqini silib
 *  newarrival yazır, products.isNewArrival + arrivedAt yeniləyir. */
export async function markProductArrived(tx: Transaction, productId: string) {
  const now = new Date();
  await tx
    .update(products)
    .set({ isNewArrival: true, arrivedAt: now, updatedAt: now })
    .where(eq(products.id, productId));
  await tx
    .delete(productTags)
    .where(and(eq(productTags.productId, productId), eq(productTags.tag, 'upcoming')));
  await tx
    .insert(productTags)
    .values({ productId, tag: 'newarrival' })
    .onConflictDoNothing({ target: [productTags.productId, productTags.tag] });
}

export type ReceiveResult =
  | { id: string; ok: true; newStock: number }
  | { id: string; ok: false; error: string };

/** Bir və ya bir neçə plan sətrini qəbul edir (tx daxilində).
 *  Hər sətir üçün: variant stok kilidi → stok artımı → PURCHASE log →
 *  plan RECEIVED → məhsul fresh. Xətalar sətir səviyyəsində tutulur,
 *  transaction-ı sındırmır. */
export async function receivePlanItems(
  tx: Transaction,
  items: PlanRow[],
  userId: string,
): Promise<ReceiveResult[]> {
  const results: ReceiveResult[] = [];
  const arrivedProducts = new Set<string>();

  for (const item of items) {
    if (item.status !== 'PLANNED') {
      results.push({ id: item.id, ok: false, error: 'Artıq qəbul olunub və ya ləğv edilib' });
      continue;
    }
    const [variant] = await tx
      .select({
        stock: productVariants.stock,
        productId: productVariants.productId,
        unit: productVariants.unit,
        cost: productVariants.costPrice,
        isDefault: productVariants.isDefault,
      })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.id, item.variantId),
          eq(productVariants.productId, item.productId),
        ),
      )
      .limit(1)
      .for('update');

    if (!variant) {
      results.push({ id: item.id, ok: false, error: 'Variant tapılmadı' });
      continue;
    }

    const newStock = variant.stock + item.quantity;
    if (!Number.isSafeInteger(newStock) || newStock > 2_147_483_647) {
      results.push({ id: item.id, ok: false, error: 'Stok həddi aşıldı' });
      continue;
    }

    const unitCost = item.unitCost;
    const updatedCost =
      unitCost != null
        ? replenishedUnitCost(variant.stock, variant.cost, item.quantity, unitCost)
        : variant.cost;
    const totalCost =
      unitCost != null ? (Number(unitCost) * item.quantity).toFixed(2) : null;

    await tx
      .update(productVariants)
      .set({ stock: newStock, costPrice: updatedCost, updatedAt: new Date() })
      .where(eq(productVariants.id, item.variantId));

    if (variant.isDefault && unitCost != null) {
      await tx
        .update(products)
        .set({ costPrice: updatedCost, updatedAt: new Date() })
        .where(eq(products.id, item.productId));
    }

    await tx.insert(inventoryLogs).values({
      productId: item.productId,
      variantId: item.variantId,
      type: 'PURCHASE',
      qtyChange: item.quantity,
      qtyBefore: variant.stock,
      qtyAfter: newStock,
      unit: variant.unit,
      costPerUnit: unitCost,
      totalCost,
      refType: 'MANUAL',
      refId: null,
      notes: `Sabahkı sifariş qəbulu — ${item.planDate}`,
      createdBy: userId,
      createdAt: new Date(),
    });

    await tx
      .update(storeOrderPlans)
      .set({ status: 'RECEIVED', receivedAt: new Date(), updatedAt: new Date() })
      .where(eq(storeOrderPlans.id, item.id));

    if (!arrivedProducts.has(item.productId)) {
      arrivedProducts.add(item.productId);
      await markProductArrived(tx, item.productId);
    }

    results.push({ id: item.id, ok: true, newStock });
  }

  return results;
}

/** Plan sətrini FOR UPDATE ilə kilidləyib qaytarır (receive endpoint-lər üçün). */
export async function lockPlanItem(tx: Transaction, id: string) {
  const [item] = await tx
    .select()
    .from(storeOrderPlans)
    .where(eq(storeOrderPlans.id, id))
    .limit(1)
    .for('update');
  return item ?? null;
}

/** Günün açıq (qəbul olunmamış, ləğv edilməmiş) plan sətirlərini kilidləyir. */
export async function lockOpenPlanItems(tx: Transaction, planDate: string) {
  return tx
    .select()
    .from(storeOrderPlans)
    .where(
      and(
        eq(storeOrderPlans.planDate, planDate),
        sql`${storeOrderPlans.status} in ('PLANNED')`,
      ),
    )
    .orderBy(storeOrderPlans.createdAt, storeOrderPlans.id)
    .for('update');
}
