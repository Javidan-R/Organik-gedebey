import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { db, type DB } from '@/lib/db';
import { pickupSlots, settings } from '@/lib/db/schema';
import { calendarDay, isScheduledPickup, pickupDayRange, pickupOpeningHours, pickupTimeForSlot, PICKUP_BOOKING_DAYS } from './pickup';

export async function readPickupHours(database: Pick<DB, 'select'>) {
  const [row] = await database.select({ value: settings.value }).from(settings).where(eq(settings.key, 'working_hours'));
  return pickupOpeningHours(row?.value);
}

export async function pickupMatchesSchedule(database: Pick<DB, 'select'>, slot: typeof pickupSlots.$inferSelect) {
  if (!isScheduledPickup(slot)) return true;
  const hours = await readPickupHours(database);
  return hours?.startTime === slot.startTime.slice(0, 5) && hours.endTime === slot.endTime.slice(0, 5);
}

export async function readCheckoutPickupSlots(day: string, now = new Date()) {
  const range = pickupDayRange(day);
  const today = calendarDay(now);
  const lastDay = calendarDay(new Date(now.getTime() + (PICKUP_BOOKING_DAYS - 1) * 86_400_000));
  if (day < today || day > lastDay) return { slots: [], hours: null };

  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(2, hashtext(${day}))`);
    const hours = await readPickupHours(tx);
    const slots = await tx.query.pickupSlots.findMany({
      where: and(gte(pickupSlots.date, range.start), lte(pickupSlots.date, range.end)),
      orderBy: [pickupSlots.startTime],
    });
    const manual = slots.filter(slot => !isScheduledPickup(slot));
    if (manual.length || !hours) return { slots: manual, hours };

    const existing = slots.filter(slot => slot.startTime.slice(0, 5) === hours.startTime && slot.endTime.slice(0, 5) === hours.endTime);
    if (existing.length) return { slots: existing, hours };

    const slotData = { date: range.start, ...hours, capacity: 5, booked: 0, status: 'AVAILABLE' as const, metadata: { source: 'working-hours' } };
    try { pickupTimeForSlot(slotData, day, undefined, now); } catch { return { slots: [], hours }; }
    const [slot] = await tx.insert(pickupSlots).values(slotData).returning();
    return { slots: [slot], hours };
  });
}
