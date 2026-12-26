import type { Profile, Shift } from '../types';
import { momentOf } from './dates';

const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/** Checklist deadlines as calendar events with a 15 minute warning. */
export function deadlinesIcs(p: Profile, s: Shift): string {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const events = s.checklists.flatMap((c) => {
    const due = momentOf(s.date, c.due, p.dayStartsAt);
    return ['BEGIN:VEVENT', `UID:${s.id}-${c.id}@culi.flow`, `DTSTAMP:${stamp}`, `DTSTART:${local(due)}`, `DTEND:${local(new Date(due.getTime() + 600_000))}`,
      `SUMMARY:${esc(`Due: ${c.name}`)}`, `DESCRIPTION:${esc(c.items.map((i) => i.label).join('\n'))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT15M', `DESCRIPTION:${esc(c.name)}`, 'END:VALARM', 'END:VEVENT'];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Culi.Flow//EN', ...events, 'END:VCALENDAR'].join('\r\n');
}
