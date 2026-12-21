import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { db } from '@/lib/db';
import { freshWishes, freshReservations, freshCampaigns, products, productVariants } from '@/lib/db/schema';
import { eq, desc } from 'drizzle-orm';
import { customerActionSchema } from '@/lib/fresh/contracts';
import { saveWish, reserveFresh, cancelFresh, saveFreshRequest } from '@/lib/fresh/service';
import { listMyRequests } from '@/lib/fresh/queries';
import { effectiveStatus } from '@/lib/fresh/rules';
import { freshError, privateHeaders } from '@/lib/fresh/http';
export async function GET(request: NextRequest) {
  try {
    const { user } = await requireAuth(request);
    const [wishes, rows, requests] = await Promise.all([
      db.select({ productId: freshWishes.productId, name: products.name, slug: products.slug, archived: products.archived }).from(freshWishes)
        .innerJoin(products, eq(products.id, freshWishes.productId)).where(eq(freshWishes.userId, user.id)).orderBy(desc(freshWishes.createdAt)).limit(200),
      db.select({ reservation: freshReservations, productName: products.name, variantName: productVariants.name,
        arrivalAt: freshCampaigns.arrivalAt, paymentInstructions: freshReservations.paymentInstructions }).from(freshReservations)
        .innerJoin(freshCampaigns, eq(freshCampaigns.id, freshReservations.campaignId)).innerJoin(products, eq(products.id, freshCampaigns.productId))
        .innerJoin(productVariants, eq(productVariants.id, freshCampaigns.variantId)).where(eq(freshReservations.userId, user.id))
        .orderBy(desc(freshReservations.createdAt)).limit(100),
      listMyRequests(user.id),
    ]);
    return NextResponse.json({ wishes, reservations: rows.map(r => ({ ...r, reservation: customerReservation(r.reservation) })), requests }, { headers: privateHeaders });
  } catch (error) { return freshError(error); }
}
export async function POST(request: NextRequest) {
  try {
    const { user } = await requireAuth(request); await requireCsrf(request);
    const input = customerActionSchema.parse(await request.json());
    if (input.action === 'wish') { await saveWish(user.id, input.productId, input.saved); return NextResponse.json({ saved: input.saved }, { headers: privateHeaders }); }
    if (input.action === 'request') { const request = await saveFreshRequest(user.id, input.request); return NextResponse.json({ request }, { headers: privateHeaders }); }
    const reservation = input.action === 'reserve' ? await reserveFresh(user.id, input.reservation) : await cancelFresh(user.id, input.id);
    return NextResponse.json({ reservation: customerReservation(reservation) }, { headers: privateHeaders });
  } catch (error) { return freshError(error); }
}

function customerReservation(row: typeof freshReservations.$inferSelect) {
  const { accountId: _account, updatedBy: _actor, ...reservation } = row;
  return { ...reservation, status: effectiveStatus(row) };
}
