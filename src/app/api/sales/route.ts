import { assertManagedPermission } from '@/lib/auth/role-policy-server';
import { createHash, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { orders, orderItems, productVariants, products, inventoryLogs, adminLogs, financeAccounts, financeLedger } from '@/lib/db/schema';
import { and, eq, inArray, asc, sql } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { CommerceError } from '@/lib/commerce/errors';
import { posPayment, posQuantities } from '@/lib/commerce/pos';
import { lineTotal } from '@/lib/commerce/rules';
import { saleUnitSnapshot } from '@/lib/commerce/stock-measure';
import { finalPrice } from '@/lib/calc';

const schema = z.object({
  saleId: z.uuid().optional(),
  expectedTotalCents: z.number().int().nonnegative().optional(),
  items: z.array(z.object({ productId: z.string().uuid(), variantId: z.string().uuid(), qty: z.number().int().min(1).max(100) })).min(1).max(100),
  customerName: z.string().trim().min(1).max(200).default('Mağaza müştərisi'),
  customerPhone: z.string().trim().max(20).default(''),
  note: z.string().max(2000).nullish(),
  paymentMethod: z.enum(['cash', 'card', 'mixed']),
  cashAmount: z.number().finite().min(0).max(99999999).default(0),
  cardAmount: z.number().finite().min(0).max(99999999).default(0),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER', 'WAREHOUSE_STAFF', 'SELLER']);
    await assertManagedPermission(user.role, 'orders:create');
    await requireCsrf(request);
    const input = schema.parse(await request.json().catch(() => null));
    const quantities = posQuantities(input.items);
    const now = new Date();
    const saleId = input.saleId ?? randomUUID();
    const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const amount = (cents: number) => (cents / 100).toFixed(2);
    const result = await db.transaction(async tx => {
      if (input.saleId) {
        await tx.execute(sql`select pg_advisory_xact_lock(3, hashtext(${saleId}))`);
        const existing = await tx.query.orders.findFirst({ where: eq(orders.id, saleId), with: { items: true } });
        if (existing) {
          const [log] = await tx.select({ details: adminLogs.details }).from(adminLogs)
            .where(and(eq(adminLogs.entityId, saleId), eq(adminLogs.userId, user.id), eq(adminLogs.action, 'POS_SALE'))).limit(1);
          const saved = log?.details as { fingerprint?: string; receipt?: unknown; payment?: unknown } | undefined;
          if (saved?.fingerprint !== fingerprint || !saved.receipt || !saved.payment) {
            throw new CommerceError('Satış sorğusu artıq istifadə olunub', 409);
          }
          return { order: existing, payment: saved.payment, receipt: saved.receipt };
        }
      }
      // Lock variants in a stable order so concurrent POS and admin writes cannot oversell.
      const variants = await tx.select().from(productVariants).where(inArray(productVariants.id, [...quantities.keys()])).orderBy(asc(productVariants.id)).for('update');
      if (variants.length !== quantities.size) throw new CommerceError('Variant tapılmadı');
      const catalog = await tx.select().from(products).where(inArray(products.id, [...new Set(variants.map(variant => variant.productId))]));
      const productMap = new Map(catalog.map(product => [product.id, product]));
      const lines = variants.map(variant => {
        const requested = quantities.get(variant.id)!;
        const product = productMap.get(variant.productId);
        if (!product || product.archived || requested.productId !== product.id) throw new CommerceError('Məhsul və variant uyğun deyil və ya arxivdədir');
        if (requested.qty > variant.stock) throw new CommerceError(`${product.name}: stok kifayət deyil`);
        const discountActive = (!product.discountStart || product.discountStart <= now) && (!product.discountEnd || product.discountEnd >= now);
        const price = finalPrice(Number(variant.basePrice), discountActive ? product.discountType : null, Number(product.discountValue ?? 0));
        return { productId: product.id, variantId: variant.id, productName: product.name, variantName: variant.name,
          qty: requested.qty, unit: saleUnitSnapshot({ ...variant, unit: variant.unit ?? product.unit }), price, cost: Number(variant.costPrice ?? product.costPrice ?? 0),
          cents: lineTotal(price, requested.qty), previousStock: variant.stock };
      });
      const totalCents = lines.reduce((sum, line) => sum + line.cents, 0);
      if (input.expectedTotalCents !== undefined && totalCents !== input.expectedTotalCents) {
        throw new CommerceError('Məhsul qiyməti dəyişdi. Yeni məbləği yoxlayın.', 409);
      }
      const payment = posPayment(totalCents, input.paymentMethod, input.cashAmount, input.cardAmount);
      const accounts = await tx.select().from(financeAccounts).where(inArray(financeAccounts.type, ['cash', 'pos'])).orderBy(asc(financeAccounts.id));
      const cashAccount = accounts.find(account => account.type === 'cash');
      const cardAccount = accounts.find(account => account.type === 'pos');
      if ((payment.cashCents > 0 && !cashAccount) || (payment.cardCents > 0 && !cardAccount)) throw new CommerceError('Ödəniş üçün nağd/POS hesabı qurulmayıb', 409);
      const orderNumber = `POS-${saleId}`;
      const [order] = await tx.insert(orders).values({
        id: saleId, orderNumber, userId: null, customerName: input.customerName, customerPhone: input.customerPhone,
        customerEmail: null, deliveryAddressText: 'POS — mağaza daxili satış', subtotal: (totalCents / 100).toFixed(2),
        total: (totalCents / 100).toFixed(2), discountAmount: '0', deliveryFee: '0', couponDiscount: '0',
        paymentMethod: input.paymentMethod === 'cash' ? 'CASH_ON_DELIVERY' : input.paymentMethod === 'card' ? 'CARD' : 'BANK_TRANSFER',
        paymentStatus: 'PAID', status: 'DELIVERED', confirmedAt: now, deliveredAt: now,
        customerNotes: input.note ?? null, adminNotes: `POS: nağd ${(payment.cashCents / 100).toFixed(2)}, kart ${(payment.cardCents / 100).toFixed(2)}; operator ${user.id}`,
      }).returning();
      if (!order) throw new Error('Order insert returned no row');
      const items = await tx.insert(orderItems).values(lines.map(line => ({
        orderId: order.id, productId: line.productId, variantId: line.variantId, productName: line.productName,
        variantName: line.variantName, qty: line.qty, unit: line.unit, priceAtOrder: line.price.toFixed(2),
        costAtOrder: line.cost.toFixed(2), subtotal: (line.cents / 100).toFixed(2),
      }))).returning();
      for (const line of lines) {
        await tx.update(productVariants).set({ stock: line.previousStock - line.qty, updatedAt: now }).where(eq(productVariants.id, line.variantId));
      }
      await tx.insert(inventoryLogs).values(lines.map(line => ({
        productId: line.productId, variantId: line.variantId, type: 'SALE' as const, qtyChange: -line.qty,
        qtyBefore: line.previousStock, qtyAfter: line.previousStock - line.qty, unit: line.unit,
        refType: 'ORDER', refId: order.id, costPerUnit: line.cost.toFixed(2), totalCost: (line.cost * line.qty).toFixed(2),
        notes: `POS #${orderNumber}`, createdBy: user.id,
      })));
      const ledger = [
        ...(payment.cashCents > 0 && cashAccount ? [{ accountId: cashAccount.id, amount: (payment.cashCents / 100).toFixed(2) }] : []),
        ...(payment.cardCents > 0 && cardAccount ? [{ accountId: cardAccount.id, amount: (payment.cardCents / 100).toFixed(2) }] : []),
      ];
      if (ledger.length) await tx.insert(financeLedger).values(ledger.map(entry => ({ ...entry, date: now, type: 'in', refKind: 'order', refId: order.id, memo: `POS #${orderNumber}` })));
      const paymentSummary = {
        subtotal: amount(totalCents), total: amount(totalCents), paid: amount(payment.tenderedCents),
        change: amount(payment.changeCents), method: input.paymentMethod, cash: amount(payment.cashCents), card: amount(payment.cardCents),
      };
      const receipt = {
        orderNumber, date: now.toISOString(),
        items: lines.map(line => ({ productName: line.productName, variantName: line.variantName, qty: line.qty, unit: line.unit, unitPrice: line.price.toFixed(2), lineTotal: amount(line.cents) })),
        subtotal: paymentSummary.subtotal, total: paymentSummary.total, paid: paymentSummary.paid, change: paymentSummary.change, paymentMethod: input.paymentMethod,
      };
      await tx.insert(adminLogs).values({
        userId: user.id, action: 'POS_SALE', entityType: 'ORDER', entityId: order.id,
        details: { orderNumber, total: order.total, paymentMethod: input.paymentMethod, fingerprint, receipt, payment: paymentSummary },
      });
      return { order: { ...order, items }, payment: paymentSummary, receipt };
    });
    return NextResponse.json({ success: true, message: 'Satış tamamlandı', ...result }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (error instanceof AuthError || error instanceof CommerceError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validasiya xətası', details: error.issues }, { status: 400 });
    logger.error('[sales] POS failed', { error });
    return NextResponse.json({ error: 'Satış tamamlanmadı. Yenidən cəhd edin.' }, { status: 500 });
  }
}
