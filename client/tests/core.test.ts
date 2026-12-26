import { describe, expect, it } from 'vitest';
import type { CoolingLog, Entry, Profile, Shift } from '../src/types';
import { addDays, businessDay, daysBetween, momentOf, toDay } from '../src/lib/dates';
import { parseLine } from '../src/lib/parser';
import { buildReport, metricValue, reportText, type ShiftData } from '../src/lib/reports';
import { coolReading, coolState, tempOk, toCsv } from '../src/lib/safety';
import { cycleWeek } from '../src/lib/shift';
import { combine, grade, review, reviewRows, shiftFacts, units, weekOf } from '../src/lib/review';
import { STARTERS } from '../src/starters';

const stations = ['Grill', 'Garde', 'Hot line'];

describe('one-line entry', () => {
  it('keeps a quantity out of the time (the old "2gal at 9a" bug)', () => {
    expect(parseLine('chicken stock 2gal @garde 9a', stations)).toMatchObject({ item: 'chicken stock', qty: '2 gal', station: 'Garde', due: '09:00' });
  });
  it.each([
    ['waste 2 lb salmon @grill #mk', { kind: 'waste', qty: '2 lb', item: 'salmon', station: 'Grill', person: 'mk' }],
    ['86 ribeye', { kind: 'out', item: 'ribeye' }],
    ['ribeye 5:30p !', { item: 'ribeye', due: '17:30', priority: true }],
    ['pick herbs 3 bunches @hot', { item: 'pick herbs', qty: '3 bunches', station: 'Hot line', due: undefined }],
    ['soup 12am', { item: 'soup', due: '00:00' }],
    ['cut 12 steaks', { item: 'cut 12 steaks', due: undefined, qty: undefined }],
    ['1.5 qt crème fraîche', { item: 'crème fraîche', qty: '1.5 qt' }],
  ])('%s', (line, want) => {
    const got = parseLine(line, stations);
    expect(Object.fromEntries(Object.keys(want).map((k) => [k, got[k as keyof typeof got]]))).toEqual(want);
  });
  it('keeps an unknown station in the text', () => {
    expect(parseLine('stock @sushi', stations)).toMatchObject({ item: 'stock @sushi', unknown: ['@sushi'] });
  });
});

describe('dates', () => {
  it('counts after-midnight work toward the night before', () => {
    expect(businessDay(new Date(2026, 11, 26, 0, 40), '04:00')).toBe('2026-12-25');
    expect(businessDay(new Date(2026, 11, 26, 4, 0), '04:00')).toBe('2026-12-26');
  });
  it('puts a 12:30 AM deadline on the next calendar day', () => {
    const m = momentOf('2026-12-31', '00:30', '04:00');
    expect([toDay(m), m.getHours()]).toEqual(['2027-01-01', 0]);
  });
  it('steps exactly 7 days across clock changes', () => {
    expect(addDays('2026-03-05', 7)).toBe('2026-03-12');
    expect(daysBetween('2026-10-28', '2026-11-04')).toBe(7);
  });
  it('repeats the cycle menu', () => {
    const c = { weeks: 4, startDate: '2026-01-04', items: {} };
    expect([cycleWeek(c, '2026-01-10'), cycleWeek(c, '2026-01-11'), cycleWeek(c, '2026-02-01'), cycleWeek(c, '2026-01-03')]).toEqual([0, 1, 0, 3]);
  });
});

describe('food safety', () => {
  const start = new Date(2026, 0, 1, 20, 0);
  const at = (h: number) => new Date(start.getTime() + h * 3_600_000);
  const c = (x: Partial<CoolingLog>): CoolingLog => ({ id: 'c', profileId: 'p', shiftId: 's', item: 'Stock', by: 'EI', startedAt: start.toISOString(), ...x });
  it('checks both directions', () => expect([tempOk('cold', 41, 41), tempOk('cold', 41, 42), tempOk('hot', 135, 135), tempOk('hot', 135, 134)]).toEqual([true, false, true, false]));
  it('follows two-stage cooling', () => {
    expect(coolState(c({}), at(1)).stage).toBe('mid');
    expect(coolState(c({}), at(2.1)).stage).toBe('failed');
    expect(coolState(c({ mid: { at: at(1).toISOString(), temp: 90 } }), at(1)).stage).toBe('mid');
    expect(coolState(c({ mid: { at: at(1).toISOString(), temp: 90 } }), at(2.1)).stage).toBe('failed');
    const ok = { at: at(1.9).toISOString(), temp: 68 };
    expect(coolState(c({ mid: ok }), at(3)).stage).toBe('end');
    expect(coolState(c({ mid: ok, end: { at: at(5.5).toISOString(), temp: 40 } }), at(6)).stage).toBe('done');
    expect(coolState(c({ mid: ok, end: { at: at(6.5).toISOString(), temp: 40 } }), at(7)).stage).toBe('failed');
  });
  it('lets you check early and often without failing good food', () => {
    let x = c({});
    const read = (t: number, h: number) => { x = { ...x, ...coolReading(x, t, at(h)) }; return coolState(x, at(h)).stage; };
    expect([read(110, 0.5), read(85, 1.2), read(69, 1.8), read(55, 3), read(41, 5)]).toEqual(['mid', 'mid', 'end', 'end', 'done']);
    expect(x.interim).toHaveLength(3);
    x = c({});
    expect(read(40, 1)).toBe('done');
  });
  it('makes a safe spreadsheet', () => expect(toCsv([['=SUM(A1)', 'say "hi"', -5]])).toBe(`"'=SUM(A1)","say ""hi""","-5"`));
});

describe('reports', () => {
  const profile: Profile = { ...STARTERS.restaurant.build(''), id: 'p', profileId: 'p', name: 'Test', me: 'EI', sector: 'restaurant' };
  const shift: Shift = { id: 's', profileId: 'p', date: '2026-01-02', shiftTypeId: 'pm', shiftName: 'PM', lead: 'EI', openedAt: '', checks: {}, numbers: {}, answers: {}, checklists: profile.checklists.filter((c) => c.shiftTypeId === 'pm') };
  const entry = (x: Partial<Entry>): Entry => ({ id: x.item!, profileId: 'p', shiftId: 's', kind: 'waste', at: x.item!, item: 'x', photoIds: [], open: false, ...x });
  const data = (x: Partial<ShiftData> = {}): ShiftData => ({ profile, shift, entries: [], temps: [], cooling: [], prep: [], plates: [], ...x });
  const now = new Date();

  it('never fills a blank', () => {
    const t = profile.reports[0];
    const built = buildReport(t, data(), now);
    expect(built.filter((b) => b.missing).map((b) => b.section.id)).toEqual(['numbers', 'wins', 'product', 'guest', 'people', 'kitchen', 'checks', 'temps']);
    expect(reportText(t, data(), built)).toContain('What went well\nNot recorded');
  });
  it('accepts a confirmed none', () => {
    const d = data({ shift: { ...shift, answers: { 'summary.wins': { none: true } } } });
    const wins = buildReport(profile.reports[0], d, now)[1];
    expect([wins.lines, wins.missing]).toEqual([['None this shift.'], undefined]);
  });
  it('routes each entry to the right report and ignores other shifts', () => {
    const d = data({ entries: [entry({ item: 'salmon', qty: '2 lb' }), entry({ item: 'ribeye', kind: 'out', open: true }), entry({ item: 'old', shiftId: 'other' })] });
    const cost = reportText(profile.reports[1], d, buildReport(profile.reports[1], d, now));
    expect(cost).toContain('2 lb salmon');
    expect(cost).not.toMatch(/ribeye|old/);
  });
  it('calculates from entered numbers only', () => {
    const pct = profile.metrics.find((m) => m.id === 'costPct')!;
    expect(metricValue(pct, { foodCost: 300, sales: 1000 })).toBe(30);
    expect(metricValue(pct, { foodCost: 300 })).toBeUndefined();
    expect(metricValue(pct, { foodCost: 300, sales: 0 })).toBeUndefined();
  });
});

describe('review', () => {
  const p: Profile = { ...STARTERS.catering.build('catering'), id: 'p', profileId: 'p', name: 'T', me: 'EI', sector: 'catering' };
  const s = (id: string, date: string, numbers: Shift['numbers'], x: Partial<Shift> = {}): Shift => ({ id, profileId: 'p', date, shiftTypeId: 'event', shiftName: 'Event day', lead: 'EI', openedAt: `${date}T10`, closedAt: new Date(2026, 0, 6, 1, 20).toISOString(), checks: {}, numbers, answers: {}, checklists: [], ...x });
  const metric = (id: string) => p.metrics.find((m) => m.id === id)!;
  it('starts the week on any day', () => {
    expect([weekOf('2026-11-24', 5), weekOf('2026-11-20', 5), weekOf('2026-11-26', 5), weekOf('2026-11-24', 1)]).toEqual(['2026-11-20', '2026-11-20', '2026-11-20', '2026-11-23']);
  });
  it('divides totals and skips shifts missing half the sum', () => {
    const list = [s('a', '2026-01-05', { foodCost: 100, guests: 10 }), s('b', '2026-01-06', { foodCost: 900, guests: 30 }), s('c', '2026-01-07', { foodCost: 500 })];
    expect(combine(metric('costPerGuest'), list)).toEqual({ value: 25, count: 2 });
    expect(combine(metric('foodCost'), list)).toEqual({ value: 1500, count: 3 });
  });
  it('counts prep and event day as one event', () => {
    const list = [s('a', '2026-01-05', { foodCost: 600, hours: 10 }, { eventId: 'e', eventName: 'Gala' }), s('b', '2026-01-06', { foodCost: 200, hours: 30, guests: 100 }, { eventId: 'e', eventName: 'Gala' })];
    const u = units(p, list);
    expect([u.length, combine(metric('costPerGuest'), u).value, combine(metric('guestsPerHour'), u).value]).toEqual([1, 8, 2.5]);
  });
  it('grades the close and the finish time', () => {
    const checklists = [{ id: 'c', name: 'Close', shiftTypeId: 'event', due: '23:00', items: [{ id: '1', label: 'x', safety: true }, { id: '2', label: 'y' }] }];
    const x = s('a', '2026-01-05', {}, { checklists, plannedEnd: '01:00', checks: { 2: { at: '', by: '' } } });
    expect(shiftFacts(p, x)).toMatchObject({ done: 1, safetyMisses: 1, outLate: 20 });
    expect(grade(shiftFacts(p, x))).toBe('Safety miss');
    expect(grade(shiftFacts(p, { ...x, checks: { 1: { at: '', by: '' } } }))).toBe('Mostly done');
  });
  it('keeps to its dates and pastes cleanly', () => {
    const r = review(p, [s('a', '2026-01-05', { guests: 5 }), s('b', '2026-01-12', {}), s('c', '2026-01-06', {}, { closedAt: undefined })], [], '2026-01-05', 7);
    expect(r.closed.map((x) => x.id)).toEqual(['a']);
    expect(new Set(reviewRows(p, r).split('\n').map((l) => l.split('\t').length)).size).toBe(1);
  });
});

describe('every starter kitchen', () => {
  const all = Object.values(STARTERS).flatMap((x) => (x.settings.length ? x.settings.map((y) => [`${x.label}: ${y.label}`, x.build(y.id)] as const) : [[x.label, x.build('')] as const]));
  it('covers eight settings', () => expect(all).toHaveLength(8));
  it.each(all)('%s is complete and consistent', (_, k) => {
    const ids = k.metrics.map((x) => x.id);
    for (const x of k.metrics) { if (x.calc) expect(ids).toEqual(expect.arrayContaining([x.calc.num, x.calc.den])); expect(x.target).toBeUndefined(); }
    expect(ids).toEqual(expect.arrayContaining(['foodCost', 'hours', 'overtime']));
    const items = k.checklists.flatMap((c) => c.items);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(items.some((i) => i.label.startsWith('!') || !i.label)).toBe(false);
    for (const t of k.shiftTypes) expect(k.checklists.filter((c) => c.shiftTypeId === t.id).flatMap((c) => c.items).some((i) => i.safety)).toBe(true);
    expect([k.tempPoints.some((x) => x.kind === 'cold'), k.tempPoints.some((x) => x.kind === 'hot')]).toEqual([true, true]);
  });
});

it('ships no employer names', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
  const banned = new RegExp(['jo' + 'ey', 'friend' + 'ship', 'uni' + 'dine', 'com' + 'pass', 'zen' + 'put', 'loon', 'oak.?terrace', 'nutri' + 'sole', 'crunch' + 'time', 'gold ' + 'standard', 'golden ' + 'handshake', '7' + 'shift', 'joint ' + 'commission'].join('|'), 'i');
  expect(files.filter((f) => banned.test(readFileSync(`src/${f}`, 'utf8')))).toEqual([]);
});
