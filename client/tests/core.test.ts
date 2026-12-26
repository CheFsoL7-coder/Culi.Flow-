import { describe, expect, it } from 'vitest';
import type { CoolingLog, Entry, Profile, Shift } from '../src/types';
import { addDays, businessDay, daysBetween, momentOf, toDay } from '../src/lib/dates';
import { parseLine } from '../src/lib/parser';
import { buildReport, metricValue, reportText, type ShiftData } from '../src/lib/reports';
import { coolState, tempOk, toCsv } from '../src/lib/safety';
import { cycleWeek } from '../src/lib/shift';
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
    expect(coolState(c({ mid: { at: at(1.9).toISOString(), temp: 75 } }), at(2)).stage).toBe('failed');
    const ok = { at: at(1.9).toISOString(), temp: 68 };
    expect(coolState(c({ mid: ok }), at(3)).stage).toBe('end');
    expect(coolState(c({ mid: ok, end: { at: at(5.5).toISOString(), temp: 40 } }), at(6)).stage).toBe('done');
    expect(coolState(c({ mid: ok, end: { at: at(6.5).toISOString(), temp: 40 } }), at(7)).stage).toBe('failed');
  });
  it('makes a safe spreadsheet', () => expect(toCsv([['=SUM(A1)', 'say "hi"', -5]])).toBe(`"'=SUM(A1)","say ""hi""","-5"`));
});

describe('reports', () => {
  const profile: Profile = { ...STARTERS.restaurant.build(), id: 'p', profileId: 'p', name: 'Test', me: 'EI', sector: 'restaurant' };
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

it('ships no employer names', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
  const banned = new RegExp(['jo' + 'ey', 'friend' + 'ship', 'uni' + 'dine', 'com' + 'pass', 'zen' + 'put', 'loon', 'oak.?terrace'].join('|'), 'i');
  expect(files.filter((f) => banned.test(readFileSync(`src/${f}`, 'utf8')))).toEqual([]);
});
