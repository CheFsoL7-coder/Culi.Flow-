import type { Entry, Metric, Profile, Shift } from '../types';
import { addDays, daysBetween, fromDay, momentOf, showDay, showTime } from './dates';
import { metricValue, showMetric } from './reports';

/** First day of the kitchen's own week, which need not be a Monday. */
export function weekOf(day: string, weekStartsOn = 1): string {
  return addDays(day, -((fromDay(day).getDay() - weekStartsOn + 7) % 7));
}

export interface ShiftFacts { items: number; done: number; safetyMisses: number; mustMisses: number; outLate?: number }

/** What a shift says about itself, with nothing typed in. */
export function shiftFacts(p: Profile, s: Shift): ShiftFacts {
  const items = s.checklists.flatMap((c) => c.items);
  const missed = items.filter((i) => !s.checks[i.id]);
  const end = s.plannedEnd && momentOf(s.date, s.plannedEnd, p.dayStartsAt);
  return {
    items: items.length, done: items.length - missed.length,
    safetyMisses: missed.filter((i) => i.safety).length,
    mustMisses: missed.filter((i) => i.critical && !i.safety).length,
    outLate: s.closedAt && end ? Math.round((new Date(s.closedAt).getTime() - end.getTime()) / 60_000) : undefined,
  };
}

export const grade = (f: ShiftFacts) =>
  f.safetyMisses ? 'Safety miss' : !f.items ? 'No checklists' : f.done === f.items ? 'All done' : f.mustMisses ? 'Must-do missed' : 'Mostly done';

type Numbers = { numbers: Shift['numbers'] };
const averages = (m: Metric) => (m.combine ?? (m.unit === '%' ? 'average' : 'sum')) === 'average';

/** All shifts for one event count as one, so prep-day cost and hours reach its cost per guest. */
export function units(p: Profile, shifts: Shift[]): Numbers[] {
  const events = new Map<string, Shift[]>();
  const single: Numbers[] = [];
  for (const s of shifts) if (s.eventId) events.set(s.eventId, [...(events.get(s.eventId) ?? []), s]); else single.push(s);
  return [...single, ...[...events.values()].map((list) => ({
    numbers: Object.fromEntries(p.metrics.filter((m) => !m.calc).flatMap((m) => { const { value } = combine(m, list); return value === undefined ? [] : [[m.id, value]]; })),
  }))];
}

/**
 * Combines shifts. A calculated number divides totals by totals, using only shifts that have
 * both parts, so one busy night is never outweighed by one quiet one.
 */
export function combine(m: Metric, shifts: Numbers[]): { value?: number; count: number } {
  if (m.calc) {
    const { num, den } = m.calc;
    const both = shifts.filter((s) => s.numbers[num] !== undefined && s.numbers[den] !== undefined);
    const total = (k: string) => both.reduce((t, s) => t + s.numbers[k], 0);
    return { value: metricValue(m, { [num]: total(num), [den]: total(den) }), count: both.length };
  }
  const hits = shifts.flatMap((s) => (s.numbers[m.id] === undefined ? [] : [s.numbers[m.id]]));
  if (!hits.length) return { count: 0 };
  const sum = hits.reduce((a, b) => a + b, 0);
  return { value: averages(m) ? sum / hits.length : sum, count: hits.length };
}

const tally = (words: string[]) => {
  const seen = new Map<string, { label: string; n: number }>();
  for (const w of words) {
    const k = w.trim().toLowerCase();
    if (k) seen.set(k, { label: seen.get(k)?.label ?? w.trim(), n: (seen.get(k)?.n ?? 0) + 1 });
  }
  return [...seen.values()].sort((a, b) => b.n - a.n);
};

export function review(p: Profile, allShifts: Shift[], allEntries: Entry[], from: string, days: number) {
  const shifts = allShifts.filter((s) => { const d = daysBetween(from, s.date); return d >= 0 && d < days; })
    .sort((a, b) => a.date.localeCompare(b.date) || a.openedAt.localeCompare(b.openedAt));
  const ids = new Set(shifts.map((s) => s.id));
  const entries = allEntries.filter((e) => ids.has(e.shiftId));
  const closed = shifts.filter((s) => s.closedAt);
  const facts = closed.map((s) => shiftFacts(p, s));
  const sum = (f: (x: ShiftFacts) => number) => facts.reduce((t, x) => t + f(x), 0);
  const follow = entries.filter((e) => e.owner || e.by);
  return {
    shifts, closed, entries, units: units(p, closed), unitName: closed.some((s) => s.eventId) ? 'events and shifts' : 'shifts',
    events: [...new Map(closed.filter((s) => s.eventId).map((s) => [s.eventId!, s.eventName ?? 'Event'])).entries()]
      .map(([id, name]) => ({ id, name, unit: units(p, allShifts.filter((s) => s.eventId === id && s.closedAt)) })),
    checksPct: sum((f) => f.items) ? Math.round((sum((f) => f.done) / sum((f) => f.items)) * 100) : undefined,
    safetyMisses: sum((f) => f.safetyMisses),
    onTime: facts.filter((f) => f.outLate !== undefined && f.outLate <= 0).length,
    timed: facts.filter((f) => f.outLate !== undefined).length,
    followClosed: follow.filter((e) => e.resolvedAt).length, followTotal: follow.length,
    wins: entries.filter((e) => e.kind === 'win').length,
    coaching: entries.filter((e) => e.kind === 'coaching' || e.kind === 'training').length,
    waste: tally(entries.filter((e) => e.kind === 'waste').map((e) => e.item)),
    wasteWhy: tally(entries.filter((e) => e.kind === 'waste').map((e) => e.cause ?? '')),
    outs: tally(entries.filter((e) => e.kind === 'out').map((e) => e.item)),
  };
}
export type Review = ReturnType<typeof review>;

export function reviewText(p: Profile, r: Review, title: string): string {
  const list = (x: { label: string; n: number }[]) => (x.length ? x.slice(0, 5).map((i) => `${i.label}${i.n > 1 ? ` x${i.n}` : ''}`).join(', ') : 'None logged');
  return [
    `${p.name}: ${title}`, `${r.closed.length} shift${r.closed.length === 1 ? '' : 's'} closed`, '',
    ...p.metrics.map((m) => { const { value, count } = combine(m, r.units); return `${m.label}: ${value === undefined ? 'not recorded' : `${showMetric(m, value)}${count < r.units.length ? ` (${count} of ${r.units.length} ${r.unitName})` : ''}`}`; }), '',
    `Checklists: ${r.checksPct === undefined ? 'none' : `${r.checksPct}% done`}`, `Safety misses: ${r.safetyMisses}`,
    `Closed on time: ${r.onTime} of ${r.timed}`, `Follow-ups closed: ${r.followClosed} of ${r.followTotal}`,
    `Coaching and training: ${r.coaching}`, `Wins: ${r.wins}`, '',
    `Top waste: ${list(r.waste)}`, `Why: ${list(r.wasteWhy)}`, `86'd: ${list(r.outs)}`,
  ].join('\n');
}

/** One row a shift, separated by tabs, so it pastes straight into a spreadsheet. */
export function reviewRows(p: Profile, r: Review): string {
  const clean = (v: unknown) => { const s = String(v ?? '').replace(/[\t\r\n]+/g, ' '); return /^[=+\-@]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s; };
  const count = (s: Shift, kinds: string[]) => r.entries.filter((e) => e.shiftId === s.id && kinds.includes(e.kind)).length;
  return [
    ['Date', 'Shift', 'Event', ...p.metrics.map((m) => m.label), 'Checks done', 'Checks total', 'Safety misses', 'Close', 'Closed at', 'Waste entries', 'Wins', 'Coaching'],
    ...r.closed.map((s) => {
      const f = shiftFacts(p, s);
      return [s.date, s.shiftName, s.eventName, ...p.metrics.map((m) => { const v = metricValue(m, s.numbers); return v === undefined ? '' : Math.round(v * 100) / 100; }),
        f.done, f.items, f.safetyMisses, grade(f), showTime(s.closedAt!), count(s, ['waste']), count(s, ['win']), count(s, ['coaching', 'training'])];
    }),
  ].map((row) => row.map(clean).join('\t')).join('\n');
}

export const rangeName = (from: string, days: number) => `${showDay(from)} to ${showDay(addDays(from, days - 1))}`;
