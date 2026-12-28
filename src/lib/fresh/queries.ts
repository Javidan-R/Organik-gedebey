import { and, eq, desc, inArray, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { freshCampaigns, freshReservations, products, productVariants, productTags, freshRequests, users } from '@/lib/db/schema';
import { visibleProducts } from '@/lib/db/product-visibility';
export async function listFreshCampaigns(staff = false) {
  const rows = await db.select({ id: freshCampaigns.id, productId: freshCampaigns.productId, variantId: freshCampaigns.variantId,
    productName: products.name, variantName: productVariants.name, unit: productVariants.unit, unitPrice: productVariants.basePrice,
    arrivalAt: freshCampaigns.arrivalAt, cutoffAt: freshCampaigns.cutoffAt, capacity: freshCampaigns.capacity,
    maxPerCustomer: freshCampaigns.maxPerCustomer, feePercent: freshCampaigns.feePercent, enabled: freshCampaigns.enabled,
    paymentInstructions: freshCampaigns.paymentInstructions, updatedAt: freshCampaigns.updatedAt,
  }).from(freshCampaigns).innerJoin(products, eq(products.id, freshCampaigns.productId))
    .innerJoin(productVariants, eq(productVariants.id, freshCampaigns.variantId))
    .where(staff ? undefined : and(eq(freshCampaigns.enabled, true), visibleProducts, sql`${freshCampaigns.cutoffAt} > now()`,
      sql`exists (select 1 from ${productTags} where ${productTags.productId} = ${products.id} and ${productTags.tag} = 'upcoming')`))
    .orderBy(desc(freshCampaigns.arrivalAt)).limit(100);
  const ids = rows.map(r => r.id);
  const counts = ids.length ? await db.select({ campaignId: freshReservations.campaignId,
    reserved: sql<number>`coalesce(sum(case when ${freshReservations.status} in ('CONFIRMED','READY','FULFILLED') or (${freshReservations.status} = 'AWAITING_PAYMENT' and ${freshReservations.expiresAt} > now()) then ${freshReservations.quantity} else 0 end),0)::int`,
  }).from(freshReservations).where(inArray(freshReservations.campaignId, ids)).groupBy(freshReservations.campaignId) : [];
  return rows.map(row => ({ ...row, paymentInstructions: staff ? row.paymentInstructions : '', available: Math.max(0, row.capacity - Number(counts.find(c => c.campaignId === row.id)?.reserved ?? 0)) }));
}


/** Müştəri görünüşü: öz istək sifarişləri. */
export async function listMyRequests(userId: string) {
  return db.select({
    request: freshRequests,
    productName: products.name, variantName: productVariants.name, slug: products.slug,
  }).from(freshRequests)
    .innerJoin(products, eq(products.id, freshRequests.productId))
    .leftJoin(productVariants, eq(productVariants.id, freshRequests.variantId))
    .where(eq(freshRequests.userId, userId))
    .orderBy(desc(freshRequests.createdAt)).limit(100);
}

/** Admin görünüşü: bütün istək sifarişləri (son 200). */
export async function listAllRequests() {
  return db.select({
    request: freshRequests,
    productName: products.name, variantName: productVariants.name, slug: products.slug,
    customerName: users.firstName, customerEmail: users.email, customerPhone: users.phone,
  }).from(freshRequests)
    .innerJoin(products, eq(products.id, freshRequests.productId))
    .leftJoin(productVariants, eq(productVariants.id, freshRequests.variantId))
    .innerJoin(users, eq(users.id, freshRequests.userId))
    .orderBy(desc(freshRequests.createdAt)).limit(200);
}
