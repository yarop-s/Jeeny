import type { Booking, Language } from '../state/RiderContext';

export function isFutureSchedule(value: unknown, now = Date.now()): value is number {
  return typeof value === 'number' && Number.isFinite(value) &&
    !Number.isNaN(new Date(value).getTime()) && value > now;
}

/** Parse device-local wall time, rejecting invalid dates and DST-skipped times. */
export function parseLocalSchedule(date: string, time: string, now = Date.now()): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [, year, month, day] = d.map(Number);
  const [, hour, minute] = t.map(Number);
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59) return null;
  const value = new Date(0);
  value.setFullYear(year, month - 1, day);
  value.setHours(hour, minute, 0, 0);
  if (value.getFullYear() !== year || value.getMonth() !== month - 1 ||
      value.getDate() !== day || value.getHours() !== hour || value.getMinutes() !== minute) return null;
  return isFutureSchedule(value.getTime(), now) ? value.getTime() : null;
}

export function localTimeZone(at = Date.now()) {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone) return zone;
  } catch { /* Older device Intl implementations can omit the IANA name. */ }
  return offsetLabel(new Date(at).getTimezoneOffset());
}

function offsetLabel(offset: number) {
  const magnitude = Math.abs(offset);
  return `UTC${offset <= 0 ? '+' : '−'}${String(Math.floor(magnitude / 60)).padStart(2, '0')}:${String(magnitude % 60).padStart(2, '0')}`;
}

/** Keep the originally selected wall time readable after a device-zone change. */
export function formatBookingTime(booking: Pick<Booking, 'scheduledAt' | 'timeZone' | 'utcOffsetMinutes'>, language: Language): string {
  if (booking.scheduledAt == null) return language === 'ar'
    ? 'لم يُسجل موعد لهذا الحجز القديم' : 'No time recorded for this older booking';
  const offset = booking.utcOffsetMinutes ?? new Date(booking.scheduledAt).getTimezoneOffset();
  const local = new Date(booking.scheduledAt - offset * 60_000);
  const date = local.toISOString().slice(0, 16).replace('T', ' ');
  return `${date} · ${booking.timeZone ?? offsetLabel(offset)} (${offsetLabel(offset)})`;
}
