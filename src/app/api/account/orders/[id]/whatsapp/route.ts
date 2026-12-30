import { NextRequest, NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { fulfillmentSummary } from '@/lib/commerce/order-view';
import { db } from '@/lib/db';
import { orders } from '@/lib/db/schema';
import { logger } from '@/lib/logger';
import { whatsappLink } from '@/lib/whatsapp-link';

const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireCustomerAuth(request);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Sifariş tapılmadı' }, { status: 404, headers });

    const owner = and(eq(orders.id, id), eq(orders.userId, user.id));
    const order = await db.query.orders.findFirst({
      where: owner,
      with: { items: { columns: { productName: true, variantName: true, qty: true, subtotal: true } } },
    });
    if (!order) return NextResponse.json({ error: 'Sifariş tapılmadı' }, { status: 404, headers });

    const [handoff] = await db.update(orders).set({ whatsappHandoffAt: sql`coalesce(${orders.whatsappHandoffAt}, now() AT TIME ZONE 'UTC')` }).where(owner).returning({ id: orders.id });
    if (!handoff) return NextResponse.json({ error: 'Sifariş tapılmadı' }, { status: 404, headers });
    const fulfillment = fulfillmentSummary({
      ...order,
      pickupDate: order.pickupDate?.toISOString() ?? null,
      deliveryDate: order.deliveryDate?.toISOString() ?? null,
    });
    const lines = order.items.map(item =>
      `${item.qty} × ${item.productName}${item.variantName ? ` (${item.variantName})` : ''} · ${item.subtotal} AZN`
    );
    const message = [
      `Salam! ${order.orderNumber} nömrəli sifarişim barədə yazıram.`,
      order.customerName,
      order.customerPhone,
      `${fulfillment.label} · ${fulfillment.detail}`,
      ...lines,
      `Məhsul cəmi · ${order.subtotal} AZN`,
      Number(order.discountAmount) > 0 ? `Endirim · ${order.discountAmount} AZN` : '',
      Number(order.deliveryFee) > 0 ? `Çatdırılma · ${order.deliveryFee} AZN` : '',
      `Yekun · ${order.total} AZN`,
      order.customerNotes ? `Qeyd · ${order.customerNotes}` : '',
    ].filter(Boolean).join('\n');

    return NextResponse.json({ url: whatsappLink('994773676021', message) }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('WhatsApp order handoff failed', { error });
    return NextResponse.json({ error: 'WhatsApp keçidi hazırda açıla bilmədi' }, { status: 503, headers });
  }
}
