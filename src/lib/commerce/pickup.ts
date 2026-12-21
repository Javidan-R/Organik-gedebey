export function calendarDay(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit', day: '2-digit' }).format(value);
}
export function pickupDayRange(day: string): { start: Date; end: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Götürmə tarixi düzgün deyil');
  const start = new Date(`${day}T00:00:00+04:00`);
  if (!Number.isFinite(start.getTime()) || calendarDay(start) !== day) throw new Error('Götürmə tarixi düzgün deyil');
  return { start, end: new Date(start.getTime() + 86400000 - 1) };
}
export function pickupTimeForSlot(slot: { date: Date; startTime: string; endTime: string; status: string; booked: number; capacity: number; isHoliday?: boolean | null; isLunchBreak?: boolean | null; metadata?: unknown }, day: string, time?: string | null, now = new Date()): string {
  pickupDayRange(day);
  if (calendarDay(slot.date) !== day) throw new Error('Götürmə tarixi vaxt aralığına uyğun deyil');
  if (slot.status !== 'AVAILABLE' || slot.booked >= slot.capacity || slot.isHoliday || slot.isLunchBreak) throw new Error('Götürmə vaxtında yer qalmayıb');
  const upcomingMinute = new Date(Math.floor(now.getTime() / 60_000) * 60_000 + 60_000);
  const localTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baku', hour: '2-digit', minute: '2-digit' }).format(upcomingMinute);
  const start = slot.startTime.slice(0, 5);
  const earliest = isScheduledPickup(slot) && calendarDay(now) === day
    ? (calendarDay(upcomingMinute) !== day ? '24:00' : localTime > start ? localTime : start)
    : start;
  const selected = (time ?? earliest).slice(0, 5);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(selected) || selected < slot.startTime.slice(0, 5) || selected >= slot.endTime.slice(0, 5)) throw new Error('Götürmə vaxtı düzgün deyil');
  if (new Date(`${day}T${selected}:00+04:00`) <= now) throw new Error('Keçmiş götürmə vaxtını seçmək olmaz');
  return selected;
}

export const PICKUP_BOOKING_DAYS = 14;

export function pickupOpeningHours(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  const startTime = `${match[1]}:${match[2]}`;
  const endTime = `${match[3]}:${match[4]}`;
  return startTime < endTime ? { startTime, endTime } : null;
}

export function isScheduledPickup(slot: { metadata?: unknown }) {
  return typeof slot.metadata === 'object' && slot.metadata !== null && 'source' in slot.metadata
    && slot.metadata.source === 'working-hours';
}
