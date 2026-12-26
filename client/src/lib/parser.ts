import type { EntryKind } from '../types';
import { KINDS, KIND_ORDER } from './kinds';

export interface ParsedLine {
  kind?: EntryKind;
  item: string;
  qty?: string;
  station?: string;
  person?: string;
  due?: string;
  priority: boolean;
  /** Tags that matched nothing. They stay in the text so nothing typed is lost. */
  unknown: string[];
}

const UNITS = 'gallons?|gal|quarts?|qts?|pints?|pts?|cups?|liters?|l|ml|pounds?|lbs?|oz|kg|g|each|ea|cases?|cs|pans?|trays?|sheets?|bunch(?:es)?|portions?|ptns?|dozen|dz|bags?|batch(?:es)?|orders?';
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Reads one typed or spoken line, for example:
 *   waste 2 lb salmon @grill overcooked #mk
 *   chicken stock 2gal @garde 9a !
 */
export function parseLine(input: string, stations: string[]): ParsedLine {
  let text = ` ${input.trim().replace(/\s+/g, ' ')} `;
  const out: ParsedLine = { item: '', priority: false, unknown: [] };
  const take = (re: RegExp) => {
    const m = text.match(re);
    if (m) text = text.replace(m[0], ' ');
    return m;
  };

  const first = text.trim().split(' ')[0]?.toLowerCase();
  const kind = KIND_ORDER.find((k) => KINDS[k].words.includes(first));
  if (kind) {
    out.kind = kind;
    text = ` ${text.trim().slice(first.length)} `;
  }

  if (take(/\s!(?:critical|high|priority)?(?=\s)/i)) out.priority = true;

  const person = take(/\s#([\p{L}\p{N}.]+)(?=\s)/u);
  if (person) out.person = person[1];

  const at = text.match(/\s@([\p{L}\p{N}-]+)(?=\s)/u);
  if (at) {
    const key = plain(at[1]);
    const hit = stations.find((s) => plain(s) === key) ?? stations.find((s) => plain(s).startsWith(key));
    if (hit) {
      out.station = hit;
      text = text.replace(at[0], ' ');
    } else out.unknown.push(`@${at[1]}`);
  }

  // Quantity comes before time, and time needs a colon or am/pm, so "2gal" is never 2:00.
  const qty = take(new RegExp(`\\s(\\d+(?:[.,/]\\d+)?)\\s?(${UNITS})(?=\\s)`, 'i'));
  if (qty) out.qty = `${qty[1]} ${qty[2].toLowerCase()}`;

  const time = text.match(/\s(\d{1,2})(?::(\d{2}))?\s?(a|p|am|pm)(?=\s)/i) ?? text.match(/\s(\d{1,2}):(\d{2})(?=\s)/);
  if (time) {
    let h = Number(time[1]);
    const m = Number(time[2] ?? 0);
    const half = time[3]?.[0].toLowerCase();
    if (half === 'p' && h < 12) h += 12;
    if (half === 'a' && h === 12) h = 0;
    if (h < 24 && m < 60) {
      out.due = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      text = text.replace(time[0], ' ');
    }
  }

  out.item = text.replace(/\s+/g, ' ').trim();
  return out;
}
