import type { Checklist, CoolingLog, Entry, Metric, Plate, PrepItem, Profile, ReportSection, ReportTemplate, Shift, TempLog } from '../types';
import { showDay } from './dates';
import { KINDS } from './kinds';
import { coolState } from './safety';

export interface ShiftData {
  profile: Profile; shift: Shift; entries: Entry[]; temps: TempLog[]; cooling: CoolingLog[]; prep: PrepItem[]; plates: Plate[];
}
export interface BuiltSection { section: ReportSection; key: string; lines: string[]; missing?: string; canBeNone: boolean; photoIds: string[] }

export function metricValue(m: Metric, numbers: Record<string, number>): number | undefined {
  if (!m.calc) return numbers[m.id];
  const num = numbers[m.calc.num];
  const den = numbers[m.calc.den];
  return num === undefined || !den ? undefined : (num / den) * m.calc.times;
}

export function showMetric(m: Metric, v: number): string {
  const n = v.toLocaleString(undefined, { maximumFractionDigits: Math.abs(v) < 100 && !Number.isInteger(v) ? 2 : 0 });
  if (m.unit === '$') return `$${n}`;
  return m.unit === '%' ? `${n}%` : `${n}${m.unit ? ` ${m.unit}` : ''}`;
}

export const onTarget = (m: Metric, v: number) =>
  m.target === undefined ? undefined : m.better === 'lower' ? v <= m.target : v >= m.target;

export function entryLine(e: Entry): string {
  const def = KINDS[e.kind];
  const head = [e.qty, e.item].filter(Boolean).join(' ') || def.label;
  const where = [e.station, e.venue].filter(Boolean).join(', ');
  const who = e.person ? `${e.person}: ` : '';
  const end = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
  return [
    end(`${who}${head}${where ? ` (${where})` : ''}`),
    e.cause && end(`${def.labels.cause ?? 'Details'}: ${e.cause}`),
    e.action && end(`${def.labels.action ?? 'Action'}: ${e.action}`),
    (e.owner || e.by) && end(`Follow-up: ${[e.owner, e.by && `by ${showDay(e.by)}`].filter(Boolean).join(' ')}${e.resolvedAt ? ', closed' : ''}`),
  ].filter(Boolean).join(' ');
}

export function checklistLine(c: Checklist, shift: Shift): string {
  const missed = c.items.filter((i) => !shift.checks[i.id]);
  return `${c.name}: ${c.items.length - missed.length} of ${c.items.length} done${missed.length ? `. Not done: ${missed.map((i) => i.label).join('; ')}` : ''}`;
}

/** Open work the next person needs to know about, from this shift and earlier ones. */
export function openLines(d: ShiftData, now: Date): string[] {
  const prep = d.prep.filter((p) => p.status !== 'done');
  const cooling = d.cooling.map((c) => ({ c, s: coolState(c, now) })).filter(({ s }) => s.stage === 'mid' || s.stage === 'end' || s.stage === 'failed');
  return [
    ...d.entries.filter((e) => e.open && !e.resolvedAt).map((e) => `${KINDS[e.kind].label}: ${entryLine(e)}`),
    ...cooling.map(({ c, s }) => (s.stage === 'failed' ? `Cooling failed, needs a decision: ${c.item}` : `Still cooling: ${c.item}`)),
    ...d.shift.checklists.flatMap((c) => c.items.filter((i) => (i.critical || i.safety) && !d.shift.checks[i.id]).map((i) => `${i.safety ? 'SAFETY check missed' : 'Must-do not checked'}: ${i.label} (${c.name})`)),
    ...prep.map((p) => `Prep ${p.status === 'doing' ? 'started' : 'to do'}${p.priority ? ', priority' : ''}: ${[p.qty, p.item].filter(Boolean).join(' ')}${p.station ? ` (${p.station})` : ''}`),
  ];
}

/**
 * Fills a template from what was logged. Nothing is ever guessed: an empty section is
 * reported as missing until someone adds something or confirms there was none.
 */
export function buildReport(t: ReportTemplate, d: ShiftData, now: Date): BuiltSection[] {
  const mine = d.entries.filter((e) => e.shiftId === d.shift.id).sort((a, b) => a.at.localeCompare(b.at));
  return t.sections.map((section) => {
    const key = `${t.id}.${section.id}`;
    const answer = d.shift.answers[key];
    const out: BuiltSection = { section, key, lines: [], canBeNone: false, photoIds: [] };
    const orNone = (what: string) => {
      out.canBeNone = true;
      if (out.lines.length) return;
      if (answer?.none) out.lines = ['None this shift.'];
      else out.missing = `No ${what} logged`;
    };
    switch (section.type) {
      case 'numbers': {
        const gaps: string[] = [];
        for (const m of d.profile.metrics) {
          const v = metricValue(m, d.shift.numbers);
          if (v === undefined) {
            if (!m.calc) gaps.push(m.label);
            out.lines.push(`${m.label}: not recorded`);
          } else out.lines.push(`${m.label}: ${showMetric(m, v)}${m.target === undefined ? '' : ` (target ${showMetric(m, m.target)})`}`);
        }
        if (gaps.length) out.missing = `Missing ${gaps.join(', ').toLowerCase()}`;
        break;
      }
      case 'entries': {
        const kinds = section.kinds ?? [];
        const hits = mine.filter((e) => kinds.includes(e.kind));
        const shown = section.max ? hits.slice(0, section.max) : hits;
        out.lines = shown.map((e) => (kinds.length > 1 ? `${KINDS[e.kind].label}: ` : '') + entryLine(e));
        if (hits.length > shown.length) out.lines.push(`Plus ${hits.length - shown.length} more in the log.`);
        out.photoIds = shown.flatMap((e) => e.photoIds);
        orNone(kinds.map((k) => KINDS[k].plural).join(', ') || 'entries');
        break;
      }
      case 'checklists':
        out.lines = d.shift.checklists.map((c) => checklistLine(c, d.shift));
        if (!Object.keys(d.shift.checks).length) out.missing = 'No checklist items checked';
        break;
      case 'temps': {
        const temps = d.temps.filter((x) => x.shiftId === d.shift.id);
        const bad = temps.filter((x) => !x.ok);
        if (temps.length) out.lines.push(`${temps.length} readings, ${bad.length} out of range.`);
        out.lines.push(...bad.map((x) => `${x.point} read ${x.reading}°F (limit ${x.limit}°F). Corrective action: ${x.corrective}`));
        out.lines.push(...d.cooling.filter((c) => c.shiftId === d.shift.id).map((c) => `Cooling ${c.item}: ${{ mid: 'in progress', end: 'in progress', done: 'passed', failed: 'failed', discarded: 'discarded' }[coolState(c, now).stage]}`));
        if (!temps.length) out.missing = 'No temperatures logged';
        break;
      }
      case 'prep': {
        const list = d.prep.filter((p) => p.status !== 'done' || p.date === d.shift.date);
        const left = list.filter((p) => p.status !== 'done');
        if (list.length) out.lines = [`${list.length - left.length} of ${list.length} done.`, ...left.map((p) => `Not done: ${[p.qty, p.item].filter(Boolean).join(' ')}`)];
        orNone('prep');
        break;
      }
      case 'plates': {
        const plates = d.plates.filter((p) => p.shiftId === d.shift.id && !p.isStandard);
        out.lines = plates.map((p) => {
          const off = Object.entries(p.checks).filter(([, ok]) => !ok).map(([k]) => k.toLowerCase());
          return `${p.dish}: ${off.length ? `off on ${off.join(', ')}` : 'to standard'}.${p.note ? ` ${p.note}` : ''}`;
        });
        out.photoIds = plates.flatMap((p) => (p.photoId ? [p.photoId] : []));
        orNone('plates checked');
        break;
      }
      case 'open':
        out.lines = openLines(d, now);
        if (!out.lines.length) out.lines = ['Nothing open.'];
        break;
      case 'text':
        if (answer?.text?.trim()) out.lines = answer.text.trim().split('\n');
        orNone('answer');
        out.missing &&= 'Not answered';
        break;
      case 'fixed':
        out.lines = (section.fixedText ?? '').split('\n');
    }
    return out;
  });
}

export function reportText(t: ReportTemplate, d: ShiftData, sections: BuiltSection[]): string {
  const head = [t.name, `${d.profile.name} · ${showDay(d.shift.date, true)} · ${d.shift.shiftName}`, `Lead: ${d.shift.lead || 'not recorded'}`].join('\n');
  const body = sections.map(({ section, lines, photoIds }) => {
    const text = lines.length ? lines.map((l) => (section.type === 'text' || section.type === 'fixed' || lines.length === 1 ? l : `- ${l}`)).join('\n') : 'Not recorded';
    const pics = photoIds.length ? `\n(${photoIds.length} photo${photoIds.length > 1 ? 's' : ''} to attach)` : '';
    return section.type === 'fixed' ? text : `${section.title}\n${text}${pics}`;
  });
  return [head, ...body].join('\n\n');
}
