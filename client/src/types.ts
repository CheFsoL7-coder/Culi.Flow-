// Everything that differs between kitchens lives in a Profile. No company names, standards or
// templates belong in code: a feature is core only if at least two sectors need it.

export type Sector = 'restaurant' | 'contract' | 'catering';
export type Addon = 'cycleMenu' | 'testMeals' | 'events';

export interface ShiftType { id: string; name: string; start: string; end: string; /** Used on the kitchen's late days. */ endLate?: string }

export interface Metric {
  id: string;
  label: string;
  unit: string;
  target?: number;
  better?: 'higher' | 'lower';
  /** How shifts combine in a review. Percentages average, everything else adds up, unless set. */
  combine?: 'sum' | 'average';
  /** Calculated metrics divide one entered number by another. */
  calc?: { num: string; den: string; times: number };
}

export interface TempPoint { id: string; name: string; kind: 'cold' | 'hot'; limit: number }

export interface CheckItem { id: string; label: string; critical?: boolean; /** A miss flags the whole close. */ safety?: boolean }
export interface Checklist { id: string; name: string; shiftTypeId: string; due: string; dueLate?: string; items: CheckItem[] }

export type SectionType = 'numbers' | 'entries' | 'checklists' | 'temps' | 'prep' | 'plates' | 'open' | 'text' | 'fixed';
export interface ReportSection {
  id: string;
  title: string;
  type: SectionType;
  kinds?: EntryKind[];
  max?: number;
  fixedText?: string;
}
export interface ReportTemplate { id: string; name: string; sections: ReportSection[] }

export interface CycleMenu { weeks: number; startDate: string; items: Record<string, string> }

export interface Profile {
  id: string;
  profileId: string;
  name: string;
  sector: Sector;
  me: string;
  /** Work before this time still belongs to the previous day's shift. */
  dayStartsAt: string;
  /** Weekdays (0 is Sunday) that run on the later times. */
  lateDays?: number[];
  weekStartsOn?: number;
  stations: string[];
  venues: string[];
  wasteReasons: string[];
  shiftTypes: ShiftType[];
  metrics: Metric[];
  tempPoints: TempPoint[];
  checklists: Checklist[];
  reports: ReportTemplate[];
  addons: Addon[];
  cycle?: CycleMenu;
}

export type EntryKind =
  | 'waste' | 'out' | 'low' | 'reprep' | 'equipment' | 'coaching'
  | 'training' | 'guest' | 'client' | 'win' | 'incident';

export interface Entry {
  id: string;
  profileId: string;
  shiftId: string;
  kind: EntryKind;
  at: string;
  item: string;
  qty?: string;
  station?: string;
  venue?: string;
  person?: string;
  cause?: string;
  action?: string;
  photoIds: string[];
  /** Follow-up: who has it and by when. The action field says what. */
  owner?: string;
  by?: string;
  open: boolean;
  resolvedAt?: string;
}

export interface Handoff { note: string; lines: string[]; by: string; at: string; readBy?: string; readAt?: string; reply?: string; replySeen?: boolean }

export interface Shift {
  id: string;
  profileId: string;
  date: string;
  shiftTypeId: string;
  shiftName: string;
  lead: string;
  openedAt: string;
  closedAt?: string;
  plannedEnd?: string;
  eventId?: string;
  eventName?: string;
  /** Copied from the profile at the start, so later edits never rewrite past shifts. */
  checklists: Checklist[];
  checks: Record<string, { at: string; by: string }>;
  numbers: Record<string, number>;
  answers: Record<string, { text?: string; none?: boolean }>;
  handoff?: Handoff;
}

export interface TempLog {
  id: string; profileId: string; shiftId: string; at: string; by: string;
  point: string; kind: 'cold' | 'hot'; limit: number; reading: number; ok: boolean; corrective?: string;
}

export interface CoolingLog {
  id: string; profileId: string; shiftId: string; item: string; by: string; startedAt: string;
  /** Checks taken before the food reached its target. */
  interim?: { at: string; temp: number }[];
  mid?: { at: string; temp: number }; end?: { at: string; temp: number };
  discardedAt?: string; note?: string;
}

export type PrepStatus = 'todo' | 'doing' | 'done';
export interface PrepItem {
  id: string; profileId: string; date: string; item: string; qty?: string; station?: string;
  person?: string; due?: string; priority: boolean; reprep: boolean; status: PrepStatus; doneAt?: string;
}

export interface Plate {
  id: string; profileId: string; shiftId?: string; at: string; dish: string; station?: string; by?: string;
  isStandard: boolean; photoId?: string; checks: Record<string, boolean>; note?: string;
}

export interface TestMeal {
  id: string; profileId: string; shiftId?: string; at: string; by: string; dish: string; venue?: string;
  checks: Record<string, boolean>; note?: string;
}

export interface PackLine { id: string; label: string; packed: boolean; returned: boolean }
export interface CateringEvent {
  id: string; profileId: string; name: string; date: string; guests?: number; leaveAt?: string; serveAt?: string;
  location?: string; menu?: string; notes?: string; pack: PackLine[];
}

export interface Photo { id: string; profileId: string; blob: Blob }

export interface AuditRow {
  id: string; profileId: string; at: string; by: string;
  action: 'created' | 'changed' | 'deleted'; what: string; rowId: string; label: string;
  /** Previous values of whatever changed. */
  before?: Record<string, unknown>;
}

export interface Tables {
  profiles: Profile; shifts: Shift; entries: Entry; temps: TempLog; cooling: CoolingLog;
  prep: PrepItem; plates: Plate; testMeals: TestMeal; events: CateringEvent; audit: AuditRow;
}
export type TableName = keyof Tables;
