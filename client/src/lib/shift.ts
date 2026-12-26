import { useEffect, useState } from 'react';
import type { CycleMenu, Profile, Shift, ShiftType } from '../types';
import { businessDay, daysBetween, fromDay, momentOf, timeOf } from './dates';
import { newId, useRows } from './store';
import type { ShiftData } from './reports';

/** The clock, refreshed twice a minute so deadlines stay honest. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const t = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}

export function useOpenShift(): Shift | undefined {
  return useRows('shifts').filter((s) => !s.closedAt).sort((a, b) => b.openedAt.localeCompare(a.openedAt))[0];
}

export function useShiftData(profile: Profile, shift: Shift): ShiftData {
  return { profile, shift, entries: useRows('entries'), temps: useRows('temps'), cooling: useRows('cooling'), prep: useRows('prep'), plates: useRows('plates') };
}

/** The shift type whose start time is closest to now. */
export function likelyShiftType(p: Profile, now: Date): ShiftType {
  const day = businessDay(now, p.dayStartsAt);
  const gap = (t: ShiftType) => Math.abs(momentOf(day, t.start, p.dayStartsAt).getTime() - now.getTime());
  return [...p.shiftTypes].sort((a, b) => gap(a) - gap(b))[0];
}

export function startShift(p: Profile, type: ShiftType, now: Date): Shift {
  return {
    id: newId(), profileId: p.id, date: businessDay(now, p.dayStartsAt), shiftTypeId: type.id, shiftName: type.name, lead: p.me,
    openedAt: now.toISOString(), checks: {}, numbers: {}, answers: {},
    checklists: structuredClone(p.checklists.filter((c) => c.shiftTypeId === type.id)),
  };
}

export const cycleWeek = (c: CycleMenu, day: string) => {
  const w = Math.floor(daysBetween(c.startDate, day) / 7);
  return ((w % c.weeks) + c.weeks) % c.weeks;
};
export const cycleKey = (week: number, weekday: number, meal: string) => `${week}.${weekday}.${meal}`;
export const MEALS = ['Breakfast', 'Lunch', 'Dinner'];
export const weekdayOf = (day: string) => fromDay(day).getDay();
export const isLate = (p: Profile, s: Shift, due: string, now: Date) => momentOf(s.date, due, p.dayStartsAt) < now;
export { timeOf };
