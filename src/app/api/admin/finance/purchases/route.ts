import { type NextRequest } from 'next/server';
import { revalidateTag } from 'next/cache';
import { replenishedUnitCost } from '@/lib/commerce/replenishment';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { financeAccounts, financeLedger, financePurchases, financeSuppliers, inventoryLogs, products, productVariants } from '@/lib/db/schema';
import { requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { visibleProducts } from '@/lib/db/product-visibility';
import { financeError, financeResponse, financeRoles, purchaseInput } from '@/lib/services/admin-finance';

export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, [...financeRoles]);
    const purchases = await db.select().from(financePurchases).orderBy(desc(financePurchases.date), desc(financePurchases.id));
    return financeResponse({ purchases });
  } catch (error) { return financeError(error); }
}

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, [...financeRoles]);
    await requireCsrf(request);
    const input = purchaseInput.parse(await request.json().catch(() => null));
    const response = await db.transaction(async tx => {
      const [supplier] = await tx.select({ id: financeSuppliers.id }).from(financeSuppliers)
        .where(and(eq(financeSuppliers.id, input.supplierId), eq(financeSuppliers.isActive, true))).for('share');
      if (!supplier) return financeResponse({ error: 'Aktiv tədarükçü seçin.' }, 409);
      const [product] = await tx.select({ id: products.id }).from(products)
        .where(and(eq(products.id, input.productId), visibleProducts)).for('update');
      if (!product) return financeResponse({ error: 'Aktiv məhsul seçin.' }, 409);
      const [variant] = await tx.select().from(productVariants)
        .where(and(eq(productVariants.id, input.variantId), eq(productVariants.productId, input.productId))).for('update');
      if (!variant) return financeResponse({ error: 'Seçilmiş variant bu məhsula aid deyil.' }, 400);
      if (variant.stock + input.qty > 2_147_483_647) return financeResponse({ error: 'Stok həddi aşıldı.' }, 409);
      if (input.accountId) {
        const [account] = await tx.select({ id: financeAccounts.id }).from(financeAccounts)
          .where(and(eq(financeAccounts.id, input.accountId), eq(financeAccounts.currency, 'AZN'))).for('share');
        if (!account) return financeResponse({ error: 'AZN hesabı seçin.' }, 409);
      }
      const date = new Date(input.date);
      const unitCost = input.unitCost.toFixed(2);
      const paid = input.paid.toFixed(2);
      const [purchase] = await tx.insert(financePurchases).values({
        ...input, date, unitCost, paid, accountId: input.paid > 0 ? input.accountId || null : null,
      }).returning();
      const after = variant.stock + input.qty;
      const updatedCost = replenishedUnitCost(variant.stock, variant.costPrice, input.qty, unitCost);
      await tx.update(productVariants).set({ stock: after, costPrice: updatedCost, updatedAt: new Date() }).where(eq(productVariants.id, variant.id));
      if (variant.isDefault) await tx.update(products).set({ costPrice: updatedCost, updatedAt: new Date() }).where(eq(products.id, product.id));
      await tx.insert(inventoryLogs).values({
        productId: product.id, variantId: variant.id, type: 'PURCHASE', qtyChange: input.qty,
        qtyBefore: variant.stock, qtyAfter: after, unit: variant.unit, costPerUnit: unitCost,
        totalCost: (Math.round(input.unitCost * 100) * input.qty / 100).toFixed(2),
        refType: 'FINANCE_PURCHASE', refId: purchase.id, notes: input.note, createdBy: user.id,
      });
      if (purchase.accountId && input.paid > 0) await tx.insert(financeLedger).values({
        date, accountId: purchase.accountId, amount: paid, type: 'out', refKind: 'purchase', refId: purchase.id, memo: input.note,
      });
      return financeResponse({ purchase }, 201);
    });
    if (response.ok) { revalidateTag('home-catalog', { expire: 0 }); revalidateTag('catalog', { expire: 0 }); }
    return response;
  } catch (error) { return financeError(error); }
}
