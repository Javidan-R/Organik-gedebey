import type { Transaction } from '@/lib/db';
import { inventoryLogs } from '@/lib/db/schema';
import { CommerceError } from '@/lib/commerce/errors';

type StockSnapshot = {
  id: string;
  stock: number;
  unit: string | null;
};

export function catalogStockChange(
  productId: string,
  before: number,
  after: StockSnapshot,
  actorId: string,
): typeof inventoryLogs.$inferInsert | null {
  if (!Number.isSafeInteger(after.stock) || after.stock < 0 || after.stock > 2_147_483_647) {
    throw new CommerceError('Stok miqdarı düzgün deyil');
  }
  if (after.stock === before) return null;
  return {
    productId,
    variantId: after.id,
    type: 'ADJUSTMENT',
    qtyChange: after.stock - before,
    qtyBefore: before,
    qtyAfter: after.stock,
    unit: after.unit,
    refType: 'CATALOG_EDIT',
    refId: productId,
    notes: before === 0 && after.stock > 0 ? 'Kataloqda stok təyin edildi' : 'Kataloqda stok düzəlişi',
    createdBy: actorId,
  };
}

export async function writeCatalogStockChanges(tx: Transaction, changes: readonly (typeof inventoryLogs.$inferInsert | null)[]) {
  const rows = changes.filter(change => change !== null);
  if (rows.length) await tx.insert(inventoryLogs).values(rows);
}
