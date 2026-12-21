import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/lib/db';
import { orders, pickupSlots } from '@/lib/db/schema';
import { AuthError, requireCustomerAuth } from '@/lib/auth';
import { calendarDay } from '@/lib/commerce/pickup';
import { TERMINAL_PICKUP } from '@/lib/commerce/rules';
import { logger } from '@/lib/logger';

const bookingSchema = z.object({
  date: z.iso.date(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  orderId: z.uuid().optional(),
});
const bookingMessage = 'Götürmə vaxtını sifarişi tamamlayarkən rezerv edin';
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireCustomerAuth(request);
    const parsed = bookingSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Götürmə məlumatları düzgün deyil' }, { status: 400, headers });
    const { orderId, date, startTime } = parsed.data;
    if (!orderId) return NextResponse.json({ error: bookingMessage }, { status: 409, headers });
    const order = await db.query.orders.findFirst({
      where: and(eq(orders.id, orderId), eq(orders.userId, user.id)),
      columns: { pickupDate: true, pickupTime: true, pickupStatus: true, pickupSlotId: true },
    });
    if (!order) return NextResponse.json({ error: 'Sifariş tapılmadı' }, { status: 404, headers });
    const slot = order.pickupSlotId
      ? await db.query.pickupSlots.findFirst({ where: eq(pickupSlots.id, order.pickupSlotId) })
      : null;
    if (!slot || !order.pickupDate || calendarDay(order.pickupDate) !== date
      || (order.pickupTime ?? slot.startTime).slice(0, 5) !== startTime
      || TERMINAL_PICKUP.includes(order.pickupStatus ?? '')) {
      return NextResponse.json({ error: bookingMessage }, { status: 409, headers });
    }

    // Checkout reserves capacity and links it to the order in the same transaction.
    const publicSlot = { id: slot.id, date: slot.date, startTime: slot.startTime, endTime: slot.endTime, capacity: slot.capacity, booked: slot.booked, status: slot.status };
    return NextResponse.json({ success: true, slot: publicSlot, remaining: Math.max(0, slot.capacity - slot.booked) }, { headers });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    logger.error('[pickup] Rezervasiya oxunmadı', { error });
    return NextResponse.json({ error: 'Rezervasiya məlumatı yüklənmədi' }, { status: 503, headers });
  }
}
