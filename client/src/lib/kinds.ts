import type { EntryKind } from '../types';

type Field = 'item' | 'qty' | 'station' | 'venue' | 'person' | 'cause' | 'action';
export interface KindDef {
  label: string;
  plural: string;
  words: string[];
  fields: Field[];
  labels: Partial<Record<Field, string>>;
  opens: boolean;
}

export const KINDS: Record<EntryKind, KindDef> = {
  waste: {
    label: 'Waste', plural: 'waste', words: ['waste', 'wasted', 'toss', 'tossed'], opens: false,
    fields: ['item', 'qty', 'station', 'venue', 'cause', 'action'],
    labels: { item: 'What was wasted', cause: 'Why', action: 'What we changed or taught' },
  },
  out: {
    label: "86'd", plural: "86'd items", words: ['86', "86'd", '86d'], opens: true,
    fields: ['item', 'station', 'venue', 'cause', 'action'],
    labels: { item: 'What ran out', cause: 'Why', action: 'Plan to get it back' },
  },
  low: {
    label: 'Running low', plural: 'items running low', words: ['low'], opens: true,
    fields: ['item', 'qty', 'station', 'venue', 'action'],
    labels: { item: 'What is low', qty: 'How much is left', action: 'Plan' },
  },
  reprep: {
    label: 'Re-prep', plural: 're-prep', words: ['reprep', 're-prep'], opens: false,
    fields: ['item', 'qty', 'station', 'person', 'cause', 'action'],
    labels: { item: 'What was re-prepped', cause: 'Why it was needed', action: 'How to avoid it next time' },
  },
  equipment: {
    label: 'Equipment', plural: 'equipment issues', words: ['equipment', 'broken'], opens: true,
    fields: ['item', 'station', 'cause', 'action'],
    labels: { item: 'What is down', cause: 'What it is doing', action: 'Who was called, and the workaround' },
  },
  coaching: {
    label: 'Coaching', plural: 'coaching', words: ['coach', 'coached', 'coaching'], opens: false,
    fields: ['person', 'item', 'station', 'cause', 'action'],
    labels: { person: 'Who (initials)', item: 'Topic', cause: 'What you saw', action: 'Next step' },
  },
  training: {
    label: 'Training', plural: 'training', words: ['train', 'trained', 'training'], opens: false,
    fields: ['person', 'item', 'station', 'cause', 'action'],
    labels: { person: 'Who (initials)', item: 'Dish or skill', cause: 'What they learned and showed back', action: 'What to check next shift' },
  },
  guest: {
    label: 'Guest feedback', plural: 'guest feedback', words: ['guest', 'feedback'], opens: false,
    fields: ['item', 'venue', 'station', 'cause', 'action'],
    labels: { item: 'Dish or topic', cause: 'What they said', action: 'What we did' },
  },
  client: {
    label: 'Client request', plural: 'client requests', words: ['client', 'host'], opens: true,
    fields: ['item', 'venue', 'person', 'cause', 'action'],
    labels: { item: 'What they asked for', person: 'Who asked', cause: 'Details', action: 'What we promised' },
  },
  win: {
    label: 'Win', plural: 'wins', words: ['win', 'shoutout'], opens: false,
    fields: ['item', 'person', 'station', 'cause'],
    labels: { item: 'What went well', person: 'Who (initials)', cause: 'Result, with a number if you have one' },
  },
  incident: {
    label: 'Incident', plural: 'incidents', words: ['incident'], opens: true,
    fields: ['item', 'station', 'venue', 'cause', 'action'],
    labels: { item: 'What happened', cause: 'Details', action: 'What was done, and who was told' },
  },
};

/** The five buttons. Everything loggable sits under one of them. */
export const GROUPS: { id: string; label: string; hint: string; kinds: EntryKind[] }[] = [
  { id: 'waste', label: 'Waste', hint: 'Thrown out', kinds: ['waste'] },
  { id: 'stock', label: 'Stock', hint: "86'd, low, re-prep", kinds: ['out', 'low', 'reprep'] },
  { id: 'people', label: 'People', hint: 'Coaching, training, wins', kinds: ['coaching', 'training', 'win'] },
  { id: 'kitchen', label: 'Kitchen', hint: 'Equipment, incidents', kinds: ['equipment', 'incident'] },
  { id: 'guest', label: 'Guest', hint: 'Feedback, client requests', kinds: ['guest', 'client'] },
];

export const KIND_ORDER = Object.keys(KINDS) as EntryKind[];

export const opts = (list: string[]) => list.map((v) => ({ value: v, label: v }));
