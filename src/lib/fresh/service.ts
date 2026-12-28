import { and, eq, inArray, sql } from 'drizzle-orm';
import { db, type Transaction } from '@/lib/db';
import { freshCampaigns, freshReservations, freshWishes, freshRequests, products, productVariants, productTags, financeAccounts, financeLedger, orders, orderItems } from '@/lib/db/schema';
import { CommerceError } from '@/lib/commerce/errors';
import { assertVariantVersion } from '@/lib/commerce/variant-edit-plan';
import { reservationQuote, committedQuantity, effectiveStatus, cancelReservationStatus } from './rules';
import type { z } from 'zod';
import { visibleProducts } from '@/lib/db/product-visibility';
import type { campaignSchema, reservationSchema, adminActionSchema, requestSchema } from './contracts';

async function lockCampaign(tx: Transaction, id: string) {
  const [campaign] = await tx.select().from(freshCampaigns).where(eq(freshCampaigns.id, id)).for('update');
  if (!campaign) throw new CommerceError('Ayırma təklifi tapılmadı', 404);
  return campaign;
}
async function campaignReservations(tx: Transaction, id: string) {
  return tx.select().from(freshReservations).where(eq(freshReservations.campaignId, id));
}
export async function saveWish(userId: string, productId: string, saved: boolean) {
  if (!saved) {
    await db.delete(freshWishes).where(and(eq(freshWishes.userId, userId), eq(freshWishes.productId, productId)));
    return;
  }
  const [product] = await db.select({ id: products.id }).from(products).innerJoin(productTags, eq(productTags.productId, products.id))
    .where(and(eq(products.id, productId), visibleProducts, eq(productTags.tag, 'upcoming'))).limit(1);
  if (!product) throw new CommerceError('Bu məhsul gələcək məhsullar siyahısında deyil', 409);
  await db.insert(freshWishes).values({ userId, productId }).onConflictDoNothing();
}
export async function reserveFresh(userId: string, input: z.infer<typeof reservationSchema>) {
  return db.transaction(async tx => {
    // The same request ID can be submitted for different campaigns concurrently.
    // A campaign lock alone cannot serialize those inserts against each other.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'fresh-reservation:' + input.id}))`);
    const campaign = await lockCampaign(tx, input.campaignId);
    const [previous] = await tx.select().from(freshReservations).where(eq(freshReservations.id, input.id));
    if (previous) {
      if (previous.userId !== userId || previous.campaignId !== campaign.id || previous.quantity !== input.quantity) throw new CommerceError('Sorğu ID-si artıq istifadə olunub', 409);
      return previous;
    }
    const now = new Date();
    if (!campaign.enabled || campaign.cutoffAt <= now) throw new CommerceError('Bu təklif üçün qəbul bağlanıb', 409);
    if (input.campaignVersion !== campaign.updatedAt.toISOString()) throw new CommerceError('Təklif dəyişib. Yeniləyib yeni şərtləri təsdiqləyin.', 409);
    const [product] = await tx.select().from(products).where(and(eq(products.id, campaign.productId), visibleProducts));
    const [variant] = await tx.select().from(productVariants).where(and(eq(productVariants.id, campaign.variantId), eq(productVariants.productId, campaign.productId)));
    const [tag] = await tx.select().from(productTags).where(and(eq(productTags.productId, campaign.productId), eq(productTags.tag, 'upcoming'))).limit(1);
    if (!product || !variant || !tag) throw new CommerceError('Məhsul artıq əvvəlcədən ayırma üçün açıq deyil', 409);
    const quote = reservationQuote(Number(variant.basePrice), Number(campaign.feePercent), input.quantity);
    if (quote.unitPrice !== input.quotedUnitPrice || quote.feeTotal !== input.quotedFeeTotal) throw new CommerceError('Qiymət dəyişib. Cari qiyməti yenidən təsdiqləyin.', 409);
    const rows = await campaignReservations(tx, campaign.id);
    if (committedQuantity(rows, now) + input.quantity > campaign.capacity) throw new CommerceError('Bu partiyada istənilən qədər yer qalmayıb', 409);
    if (committedQuantity(rows.filter(r => r.userId === userId), now) + input.quantity > campaign.maxPerCustomer) throw new CommerceError(`Bir müştəri üçün limit ${campaign.maxPerCustomer} paketdir`, 409);
    const expiresAt = new Date(Math.min(now.getTime() + 24 * 60 * 60 * 1000, campaign.cutoffAt.getTime()));
    const [reservation] = await tx.insert(freshReservations).values({ id: input.id, campaignId: campaign.id, userId, quantity: input.quantity,
      unitPrice: quote.unitPrice, feePercent: campaign.feePercent, feeTotal: quote.feeTotal, paymentInstructions: campaign.paymentInstructions, termsVersion: 'fresh-percent-v1', updatedBy: userId, expiresAt }).returning();
    await tx.insert(freshWishes).values({ userId, productId: campaign.productId }).onConflictDoNothing();
    return reservation;
  });
}
export async function saveCampaign(input: z.infer<typeof campaignSchema>) {
  return db.transaction(async tx => {
    const existing = input.id ? await lockCampaign(tx, input.id) : undefined;
    if (existing) {
      assertVariantVersion(existing, input);
      if (existing.productId !== input.productId || existing.variantId !== input.variantId) throw new CommerceError('Mövcud partiyanın məhsulunu dəyişmək olmaz', 409);
      if (committedQuantity(await campaignReservations(tx, existing.id)) > input.capacity) throw new CommerceError('Limit artıq ayrılmış paketlərin sayından az ola bilməz', 409);
    }
    const [variant] = await tx.select({ basePrice: productVariants.basePrice }).from(productVariants).innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(eq(productVariants.id, input.variantId), eq(productVariants.productId, input.productId), visibleProducts));
    const [tag] = await tx.select().from(productTags).where(and(eq(productTags.productId, input.productId), eq(productTags.tag, 'upcoming'))).limit(1);
    if (!variant || !tag) throw new CommerceError('Aktiv gələcək məhsul və ona aid variant seçin');
    reservationQuote(Number(variant.basePrice), input.feePercent, 1);
    if (input.enabled && new Date(input.cutoffAt) <= new Date()) throw new CommerceError('Aktiv təklifin qəbul vaxtı gələcəkdə olmalıdır');
    const values = { productId: input.productId, variantId: input.variantId, capacity: input.capacity, maxPerCustomer: input.maxPerCustomer,
      feePercent: input.feePercent.toFixed(2), paymentInstructions: input.paymentInstructions, enabled: input.enabled,
      arrivalAt: new Date(input.arrivalAt), cutoffAt: new Date(input.cutoffAt), updatedAt: new Date() };
    if (existing) return (await tx.update(freshCampaigns).set(values).where(eq(freshCampaigns.id, existing.id)).returning())[0];
    return (await tx.insert(freshCampaigns).values(values).returning())[0];
  });
}
export async function cancelFresh(userId: string, id: string, staff = false) {
  return updateReservation(id, async (tx, row) => {
    if (!staff && row.userId !== userId) throw new CommerceError('Ayırma tapılmadı', 404);
    const status = cancelReservationStatus(effectiveStatus(row));
    return (await tx.update(freshReservations).set({ status, updatedBy: userId, updatedAt: new Date() }).where(eq(freshReservations.id, id)).returning())[0];
  });
}
async function updateReservation<T>(id: string, work: (tx: Transaction, row: typeof freshReservations.$inferSelect, campaign: typeof freshCampaigns.$inferSelect) => Promise<T>) {
  return db.transaction(async tx => {
    const [found] = await tx.select().from(freshReservations).where(eq(freshReservations.id, id));
    if (!found) throw new CommerceError('Ayırma tapılmadı', 404);
    const campaign = await lockCampaign(tx, found.campaignId);
    const [row] = await tx.select().from(freshReservations).where(eq(freshReservations.id, id)).for('update');
    return work(tx, row, campaign);
  });
}
export async function administerReservation(input: Exclude<z.infer<typeof adminActionSchema>, { action: 'campaign' } | { action: 'close' } | { action: 'cancel' } | { action: 'request-status' }>, actorId: string) {
  return updateReservation(input.id, async (tx, row, campaign) => {
    const current = effectiveStatus(row);
    const paymentRef = input.action === 'paid' ? input.paymentReference.trim().toUpperCase() : '';
    const refundRef = input.action === 'refund' ? input.refundReference.trim().toUpperCase() : '';
    let status: string;
    let extra: Partial<typeof freshReservations.$inferInsert> = {};
    if (input.action === 'paid') {
      if (['CONFIRMED', 'READY', 'FULFILLED'].includes(current) && row.paymentReference === paymentRef && row.accountId === input.accountId) return row;
      if (current !== 'AWAITING_PAYMENT') throw new CommerceError('Ödəniş müddəti bitib və ya ayırma bağlanıb. Gecikmiş köçürməni ayrıca yoxlayın.', 409);
      const [account] = await tx.select().from(financeAccounts).where(eq(financeAccounts.id, input.accountId));
      if (!account || account.currency !== 'AZN') throw new CommerceError('AZN maliyyə hesabı seçin');
      await tx.insert(financeLedger).values({ accountId: account.id, date: new Date(), type: 'in', amount: row.feeTotal,
        refKind: 'fresh_reservation', refId: row.id, memo: `Ayırma haqqı · ${paymentRef} · admin ${actorId}` });
      status = 'CONFIRMED'; extra = { accountId: account.id, paymentReference: paymentRef };
    } else if (input.action === 'ready') {
      if (current === 'READY') return row;
      if (current !== 'CONFIRMED') throw new CommerceError('Əvvəl ayırma haqqını təsdiqləyin', 409);
      status = 'READY';
    } else if (input.action === 'refund') {
      if (current === 'REFUNDED') return row;
      if (current !== 'REFUND_PENDING' || !row.accountId) throw new CommerceError('Geri ödəniş gözləyən ayırma seçin', 409);
      await tx.insert(financeLedger).values({ accountId: row.accountId, date: new Date(), type: 'out', amount: row.feeTotal,
        refKind: 'fresh_reservation_refund', refId: row.id, memo: `Ayırma haqqı qaytarıldı · ${refundRef} · admin ${actorId}` });
      status = 'REFUNDED'; extra = { refundReference: refundRef };
    } else {
      if (current === 'FULFILLED' && row.orderId === input.orderId) return row;
      if (current !== 'READY') throw new CommerceError('Yalnız hazır ayırma təhvil verilə bilər', 409);
      // One order cannot be reused concurrently by different campaigns.
      const [order] = await tx.select().from(orders).where(eq(orders.id, input.orderId)).for('update');
      if (!order || order.userId !== row.userId || order.status !== 'DELIVERED' || order.paymentStatus !== 'PAID' || new Date(order.createdAt).getTime() < row.createdAt.getTime() || !Number.isFinite(new Date(order.createdAt).getTime())) throw new CommerceError('Bu müştərinin ödənilmiş və təhvil verilmiş sifarişini seçin');
      const lines = await tx.select().from(orderItems).where(and(eq(orderItems.orderId, order.id), eq(orderItems.variantId, campaign.variantId)));
      const consumed = await tx.select({ quantity: freshReservations.quantity }).from(freshReservations).innerJoin(freshCampaigns, eq(freshCampaigns.id, freshReservations.campaignId))
        .where(and(eq(freshReservations.orderId, order.id), eq(freshCampaigns.variantId, campaign.variantId), eq(freshReservations.status, 'FULFILLED')));
      if (lines.reduce((sum, line) => sum + line.qty, 0) < row.quantity + consumed.reduce((sum, r) => sum + r.quantity, 0)) throw new CommerceError('Sifarişdə bu variantın kifayət qədər ödənilmiş paketi yoxdur');
      status = 'FULFILLED'; extra = { orderId: order.id };
    }
    return (await tx.update(freshReservations).set({ ...extra, status, updatedBy: actorId, updatedAt: new Date() }).where(eq(freshReservations.id, row.id)).returning())[0];
  });
}

// ─── Pulsuz istək sifarişləri (fresh_requests) ─────────────────────────────

const OPEN_REQUEST_STATUSES = ['NEW', 'IN_PROGRESS'] as const;

/** Müştərinin gələcək məhsul üçün pulsuz sifariş niyyəti.
 *  Eyni user+product+variant üçün açıq sorğu varsa yenilənir (upsert),
 *  bağlanmış sorğular yeni sorğuya mane olmur. */
export async function saveFreshRequest(userId: string, input: z.infer<typeof requestSchema>) {
  return db.transaction(async tx => {
    const [product] = await tx.select({ id: products.id, name: products.name }).from(products)
      .where(and(eq(products.id, input.productId), visibleProducts));
    const [tag] = await tx.select({ id: productTags.id }).from(productTags)
      .where(and(eq(productTags.productId, input.productId), eq(productTags.tag, 'upcoming'))).limit(1);
    if (!product || !tag) throw new CommerceError('Bu məhsul gələcək məhsullar siyahısında deyil', 409);

    if (input.variantId) {
      const [variant] = await tx.select({ id: productVariants.id }).from(productVariants)
        .where(and(eq(productVariants.id, input.variantId), eq(productVariants.productId, input.productId))).limit(1);
      if (!variant) throw new CommerceError('Seçilən variant bu məhsula aid deyil', 409);
    }

    const variantFilter = input.variantId ? eq(freshRequests.variantId, input.variantId) : sql`${freshRequests.variantId} is null`;
    const [open] = await tx.select().from(freshRequests)
      .where(and(eq(freshRequests.userId, userId), eq(freshRequests.productId, input.productId), variantFilter,
        inArray(freshRequests.status, [...OPEN_REQUEST_STATUSES])))
      .for('update').limit(1);

    const note = input.note?.trim() || null;
    if (open) {
      const [updated] = await tx.update(freshRequests)
        .set({ quantity: input.quantity, note, updatedAt: new Date() })
        .where(eq(freshRequests.id, open.id)).returning();
      return updated;
    }
    const [created] = await tx.insert(freshRequests)
      .values({ userId, productId: input.productId, variantId: input.variantId ?? null, quantity: input.quantity, note })
      .returning();
    return created;
  });
}

/** Admin: istək sifarişinin statusunu dəyişir. CONVERTED = partiyaya çevrildi. */
export async function setRequestStatus(id: string, status: 'IN_PROGRESS' | 'CONVERTED' | 'DECLINED', adminNote: string | undefined, actorId: string) {
  const [row] = await db.update(freshRequests)
    .set({ status, adminNote: adminNote?.trim() || null, handledBy: actorId, updatedAt: new Date() })
    .where(eq(freshRequests.id, id)).returning();
  if (!row) throw new CommerceError('İstək sifarişi tapılmadı', 404);
  return row;
}
