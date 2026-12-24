import { and, eq, gte, inArray, lte, sql } from 'drizzle-orm';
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
  if (!hours) return false;
  // İş saatlarından avtomatik yaradılan slotlar (tam gün və ya 2 saatlıq
  // pəncərələr) cari iş saatları daxilində olmalıdır.
  const start = slot.startTime.slice(0, 5);
  const end = slot.endTime.slice(0, 5);
  return start >= hours.startTime && end <= hours.endTime && start < end;
}

/* ─── İş saatı pəncərələri ────────────────────────────────────────────────
   Checkout-da müştəriyə iş saatları tək böyük aralıq (məs. 08:00–23:00)
   əvəzinə 2 saatlıq vaxt pəncərələri göstərilir: 08–10, 10–12, …
   Hər pəncərə öz `pickup_slots` sətri ilə track olunur (booked/capacity). */
export const PICKUP_WINDOW_MINUTES = 120;
export const PICKUP_WINDOW_CAPACITY = 3;

function timeToMinutes(value: string): number {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function pickupHourWindows(hours: { startTime: string; endTime: string }) {
  const windows: { startTime: string; endTime: string }[] = [];
  const end = timeToMinutes(hours.endTime);
  let cursor = timeToMinutes(hours.startTime);
  while (end - cursor >= 30) {
    const next = Math.min(cursor + PICKUP_WINDOW_MINUTES, end);
    windows.push({ startTime: minutesToTime(cursor), endTime: minutesToTime(next) });
    cursor = next;
  }
  return windows;
}

const slotStart = (slot: typeof pickupSlots.$inferSelect) => slot.startTime.slice(0, 5);
const slotEnd = (slot: typeof pickupSlots.$inferSelect) => slot.endTime.slice(0, 5);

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

    // Yalnız cari iş saatları daxilində olan avtomatik slotlar relevant-dir;
    // köhnə saat konfiqurasiyasından qalan pəncərələr checkout-da gizlənir.
    const withinHours = (slot: typeof pickupSlots.$inferSelect) =>
      isScheduledPickup(slot) && slotStart(slot) >= hours.startTime && slotEnd(slot) <= hours.endTime && slotStart(slot) < slotEnd(slot);
    const scheduled = slots.filter(withinHours);

    // Cari saat konfiqurasiyasına uyğun gələn pəncərə açarları.
    const windows = pickupHourWindows(hours);
    const windowKeys = new Set(windows.map(w => `${w.startTime}-${w.endTime}`));
    const slotKey = (slot: typeof pickupSlots.$inferSelect) => `${slotStart(slot)}-${slotEnd(slot)}`;

    // Köhnə formatlı (tam gün və ya artıq saat dilimində qalan) avtomatik
    // slotlar: rezervi olmayanlar silinir — 2 saatlıq pəncərələrlə əvəz olunur.
    // Rezervi olanlar saxlanılır ki, mövcud sifarişlər pozulmasın.
    const exact = scheduled.filter(slot => windowKeys.has(slotKey(slot)));
    const stale = scheduled.filter(slot => !windowKeys.has(slotKey(slot)));
    const staleBooked = stale.filter(slot => slot.booked > 0);
    const staleEmpty = stale.filter(slot => slot.booked === 0);
    if (staleEmpty.length > 0) {
      await tx.delete(pickupSlots).where(inArray(pickupSlots.id, staleEmpty.map(slot => slot.id)));
    }

    // Bu gün artıq keçmiş pəncərələr yaradılmır.
    const created: (typeof pickupSlots.$inferSelect)[] = [];
    const have = new Set([...exact, ...staleBooked].map(slotKey));
    for (const window of windows) {
      const key = `${window.startTime}-${window.endTime}`;
      if (have.has(key)) continue;
      const slotData = {
        date: range.start,
        ...window,
        capacity: PICKUP_WINDOW_CAPACITY,
        booked: 0,
        status: 'AVAILABLE' as const,
        metadata: { source: 'working-hours' },
      };
      try { pickupTimeForSlot(slotData, day, undefined, now); } catch { continue; }
      const [slot] = await tx.insert(pickupSlots).values(slotData).returning();
      created.push(slot);
    }
    return { slots: [...exact, ...staleBooked, ...created].sort((a, b) => slotStart(a).localeCompare(slotStart(b))), hours };
  });
}
