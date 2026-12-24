import { calendarDay, pickupDayRange, pickupTimeForSlot } from '@/lib/commerce/pickup';
import { readCheckoutPickupSlots } from '@/lib/commerce/pickup-schedule';
import { z } from 'zod';
// src/app/api/pickup-slots/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { pickupSlots } from '@/lib/db/schema';
import { eq, and, gte, lte, sql } from 'drizzle-orm';
import { requireAuth, AuthError } from '@/lib/auth';
import { requireCsrf } from '@/lib/csrf';
import { logger } from '@/lib/logger';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const dateParam = searchParams.get('date');
    const slotIdParam = searchParams.get('slotId');

    // Əgər slotId verilibsə, tək slot qaytar
    if (slotIdParam) {
      if (!z.uuid().safeParse(slotIdParam).success) return NextResponse.json({ error: 'Götürmə vaxtının identifikatoru düzgün deyil' }, { status: 400 });
      const slot = await db.query.pickupSlots.findFirst({
        where: eq(pickupSlots.id, slotIdParam),
      });
      if (!slot) {
        return NextResponse.json({ error: 'Slot tapılmadı' }, { status: 404 });
      }
      return NextResponse.json({ slot });
    }
 
    if (dateParam && searchParams.get('checkout') === '1') {
      // Qonaqlar da checkout-dan istifadə edir (telefon ilə sifariş) —
      // slot siyahısı ictimai məlumatdır, auth tələb olunmur. Rezerv
      // yaratmaq /api/orders və /api/pickup-slots/book tərəfdə ayrıca
      // yoxlanılır.
      const { slots, hours } = await readCheckoutPickupSlots(dateParam);
      return NextResponse.json({
        date: dateParam,
        hours,
        slots: slots.map(slot => {
          try {
            const availableFrom = pickupTimeForSlot(slot, dateParam);
            return { ...slot, available: slot.capacity - slot.booked, isAvailable: true, availableFrom };
          } catch {
            return { ...slot, available: 0, isAvailable: false };
          }
        }),
      }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    // Tarix verilibsə, həmin tarix üçün slotları qaytar
    if (dateParam) {
      const { start: dateStart, end: dateEnd } = pickupDayRange(dateParam);

      const slots = await db.query.pickupSlots.findMany({
        where: and(
          gte(pickupSlots.date, dateStart),
          lte(pickupSlots.date, dateEnd)
        ),
        orderBy: [pickupSlots.startTime],
      });

      // Hər slot üçün əlçatanlıq məlumatını əlavə et
      const slotsWithAvailability = slots.map((slot) => ({
        ...slot,
        available: Math.max(0, slot.capacity - slot.booked),
        isAvailable: (() => { try { pickupTimeForSlot(slot, dateParam); return true; } catch { return false; } })(),
      }));

      return NextResponse.json({
        date: dateParam,
        slots: slotsWithAvailability,
      });
    }

    // Nə tarix, nə də slotId verilməyibsə, bütün gələcək slotları qaytar (limitli)
    const now = new Date();
    const futureSlots = await db.query.pickupSlots.findMany({
      where: gte(pickupSlots.date, pickupDayRange(calendarDay(now)).start),
      orderBy: [pickupSlots.date, pickupSlots.startTime],
      limit: 100,
    });

    return NextResponse.json({
      slots: futureSlots,
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('düzgün deyil')) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('Pickup slots GET error:', { error });
    return NextResponse.json({ error: 'Server xətası' }, { status: 500 });
  }
}

// ─── ADMIN: Yeni slot yarat (yalnız admin) ──────────────────────────────────
export async function POST(request: NextRequest) {
  try {
    await requireAuth(request, ['ADMIN', 'SUPERADMIN']);
    await requireCsrf(request);
    const body = await request.json().catch(() => null);
    const parsed = z.object({ date: z.iso.date(), startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/),
      endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/), capacity: z.number().int().min(1).max(500).default(5), notes: z.string().max(1000).optional() })
      .refine(v => v.startTime.slice(0, 5) < v.endTime.slice(0, 5), 'Vaxt aralığı düzgün deyil').parse(body);
    const { date, startTime, endTime, capacity, notes } = parsed;
    const range = pickupDayRange(date);
    if (date < calendarDay(new Date())) return NextResponse.json({ error: 'Keçmiş tarixə vaxt aralığı əlavə etmək olmaz' }, { status: 400 });

    const newSlot = await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(2, hashtext(${date}))`);
      const [existing] = await tx.select({ id: pickupSlots.id }).from(pickupSlots).where(and(
        gte(pickupSlots.date, range.start),
        lte(pickupSlots.date, range.end),
        eq(pickupSlots.startTime, startTime.slice(0, 5)),
      )).limit(1);
      if (existing) return null;

      const [created] = await tx.insert(pickupSlots).values({
        date: range.start, startTime: startTime.slice(0, 5), endTime: endTime.slice(0, 5),
        capacity, booked: 0, status: 'AVAILABLE', notes: notes?.trim() || null,
      }).returning();
      return created;
    });
    if (!newSlot) return NextResponse.json({ error: 'Bu başlanğıc vaxtı artıq mövcuddur' }, { status: 409 });
    return NextResponse.json(newSlot, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError || (error instanceof Error && error.message.includes('düzgün deyil'))) return NextResponse.json({ error: 'Vaxt aralığı düzgün deyil' }, { status: 400 });
    logger.error('Pickup slot POST error:', { error });
    return NextResponse.json({ error: 'Slot yaradıla bilmədi' }, { status: 500 });
  }
}