// Calendar dates are plain 'YYYY-MM-DD' strings read in local time. Never pass one to
// new Date(string): that reads it as UTC, which lands a day early in the Americas.

const pad = (n: number) => String(n).padStart(2, '0');

export const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function fromDay(day: string, time = '12:00'): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
}

export function addDays(day: string, n: number): string {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

export const daysBetween = (a: string, b: string) =>
  Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000);

export const timeOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** 12:40 AM belongs to the night before when the kitchen's day starts at 4 AM. */
export function businessDay(now: Date, dayStartsAt: string): string {
  const day = toDay(now);
  return timeOf(now) < dayStartsAt ? addDays(day, -1) : day;
}

/** The real moment of a clock time inside a business day. */
export const momentOf = (day: string, time: string, dayStartsAt: string) =>
  fromDay(time < dayStartsAt ? addDays(day, 1) : day, time);

export const showTime = (v: string | Date) =>
  new Date(v).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export const showClock = (time: string) => showTime(fromDay('2026-01-01', time));

export const showDay = (day: string, long = false) =>
  fromDay(day).toLocaleDateString([], long
    ? { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
    : { weekday: 'short', month: 'short', day: 'numeric' });

export function showGap(ms: number): string {
  const min = Math.max(0, Math.round(Math.abs(ms) / 60_000));
  const h = Math.floor(min / 60);
  if (h >= 48) return `${Math.round(h / 24)} days`;
  return h ? `${h}h ${min % 60}m` : `${min}m`;
}
