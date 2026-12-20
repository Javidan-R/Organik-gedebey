import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { freshReservations, freshCampaigns, freshWishes, products, productVariants, users, financeAccounts } from '@/lib/db/schema';
import { and, eq, desc, sql } from 'drizzle-orm';
import { z } from 'zod';
import { adminActionSchema } from '@/lib/fresh/contracts';
import { saveCampaign, administerReservation, cancelFresh, setRequestStatus } from '@/lib/fresh/service';
import { listFreshCampaigns, listAllRequests } from '@/lib/fresh/queries';
import { effectiveStatus } from '@/lib/fresh/rules';
import { freshError, privateHeaders } from '@/lib/fresh/http';
export async function GET(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN', 'MANAGER']);
    const { page, status } = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1), status: z.enum(['all','AWAITING_PAYMENT','CONFIRMED','READY','REFUND_PENDING','FULFILLED','REFUNDED','CANCELLED','EXPIRED']).default('all') }).parse(Object.fromEntries(new URL(request.url).searchParams));
    const where = status === 'all' ? undefined : status === 'EXPIRED'
      ? sql`${freshReservations.status} = 'AWAITING_PAYMENT' and ${freshReservations.expiresAt} <= now()`
      : status === 'AWAITING_PAYMENT' ? and(eq(freshReservations.status, status), sql`${freshReservations.expiresAt} > now()`) : eq(freshReservations.status, status);
    const [campaigns, rows, accounts, wishes, requests] = await Promise.all([
      listFreshCampaigns(true),
      db.select({ reservation: freshReservations, productName: products.name, variantName: productVariants.name,
        customerName: users.firstName, customerEmail: users.email, customerPhone: users.phone }).from(freshReservations)
        .innerJoin(freshCampaigns, eq(freshCampaigns.id, freshReservations.campaignId)).innerJoin(products, eq(products.id, freshCampaigns.productId))
        .innerJoin(productVariants, eq(productVariants.id, freshCampaigns.variantId)).innerJoin(users, eq(users.id, freshReservations.userId))
        .where(where).orderBy(desc(freshReservations.createdAt)).limit(51).offset((page - 1) * 50),
      db.select({ id: financeAccounts.id, name: financeAccounts.name }).from(financeAccounts).where(eq(financeAccounts.currency, 'AZN')),
      db.select({ productId: freshWishes.productId, productName: products.name, count: sql<number>`count(*)::int` }).from(freshWishes)
        .innerJoin(products, eq(products.id, freshWishes.productId)).groupBy(freshWishes.productId, products.name).orderBy(sql`count(*) desc`).limit(100),
      listAllRequests(),
    ]);
    return NextResponse.json({ campaigns, reservations: rows.slice(0,50).map(r => ({ ...r, reservation: { ...r.reservation, status: effectiveStatus(r.reservation) } })), accounts, wishes, requests, hasMore: rows.length > 50 }, { headers: privateHeaders });
  } catch (error) { return freshError(error); }
}
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request, ['ADMIN', 'SUPERADMIN']); await requireCsrf(request);
    const input = adminActionSchema.parse(await request.json());
    if (input.action === 'campaign') return NextResponse.json({ campaign: await saveCampaign(input.campaign) }, { headers: privateHeaders });
    if (input.action === 'close') {
      await db.update(freshCampaigns).set({ enabled: false, updatedAt: new Date() }).where(eq(freshCampaigns.id, input.id));
      return NextResponse.json({ success: true }, { headers: privateHeaders });
    }
    if (input.action === 'request-status') {
      const request = await setRequestStatus(input.id, input.status, input.adminNote, user.id);
      return NextResponse.json({ request }, { headers: privateHeaders });
    }
    const reservation = input.action === 'cancel' ? await cancelFresh(user.id, input.id, true) : await administerReservation(input, user.id);
    return NextResponse.json({ reservation }, { headers: privateHeaders });
  } catch (error) { return freshError(error); }
}
