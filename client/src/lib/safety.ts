import type { CoolingLog, Profile, TempLog } from '../types';

export const tempOk = (kind: 'cold' | 'hot', limit: number, reading: number) => (kind === 'cold' ? reading <= limit : reading >= limit);

// Two-stage cooling from the FDA Food Code: 135°F to 70°F within 2 hours, then 41°F within 6 hours in total.
export const COOL = { midTemp: 70, midHours: 2, endTemp: 41, endHours: 6 };
const HOUR = 3_600_000;

export interface CoolState { stage: 'mid' | 'end' | 'done' | 'failed' | 'discarded'; due?: Date; late?: boolean }

export function coolState(c: CoolingLog, now: Date): CoolState {
  const start = new Date(c.startedAt).getTime();
  const midDue = new Date(start + COOL.midHours * HOUR);
  const endDue = new Date(start + COOL.endHours * HOUR);
  if (c.discardedAt) return { stage: 'discarded' };
  if (!c.mid) return now > midDue ? { stage: 'failed', due: midDue, late: true } : { stage: 'mid', due: midDue };
  if (c.mid.temp > COOL.midTemp || new Date(c.mid.at) > midDue) return { stage: 'failed' };
  if (!c.end) return now > endDue ? { stage: 'failed', due: endDue, late: true } : { stage: 'end', due: endDue };
  return c.end.temp > COOL.endTemp || new Date(c.end.at) > endDue ? { stage: 'failed' } : { stage: 'done' };
}

const cell = (v: unknown) => {
  let s = String(v ?? '');
  // A leading = + - @ would run as a formula in a spreadsheet.
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
export const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n');

export function safetyCsv(profile: Profile, temps: TempLog[], cooling: CoolingLog[]) {
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : '');
  return toCsv([
    ['Kitchen', 'Record', 'Item', 'Time', 'Reading F', 'Limit F', 'Result', 'Corrective action', 'By'],
    ...temps.map((t) => [profile.name, `${t.kind} holding`, t.point, when(t.at), t.reading, t.limit, t.ok ? 'OK' : 'OUT OF RANGE', t.corrective, t.by]),
    ...cooling.flatMap((c) => {
      const s = coolState(c, new Date()).stage;
      return [
        [profile.name, 'cooling start', c.item, when(c.startedAt), '', '', s, c.note, c.by],
        ...(c.mid ? [[profile.name, 'cooling 2 hour', c.item, when(c.mid.at), c.mid.temp, COOL.midTemp, s, '', c.by]] : []),
        ...(c.end ? [[profile.name, 'cooling 6 hour', c.item, when(c.end.at), c.end.temp, COOL.endTemp, s, '', c.by]] : []),
        ...(c.discardedAt ? [[profile.name, 'cooling discarded', c.item, when(c.discardedAt), '', '', s, c.note, c.by]] : []),
      ];
    }),
  ]);
}
