import type { CheckItem, Checklist, Metric, Profile, ReportSection, ReportTemplate, Sector, TempPoint } from '../types';
import { toDay, addDays, fromDay } from '../lib/dates';
import { newId } from '../lib/store';

// Generic starting points. Every value can be edited in Settings. Write these in plain kitchen
// language, and never copy an employer's checklist, standard, target or report wording here.
// Targets start blank on purpose: each kitchen sets its own.

/** "! " marks a must-do and "!! " marks a safety check. */
export const readItem = (line: string): Omit<CheckItem, 'id'> => ({
  label: line.replace(/^!+\s*/, ''), critical: line.startsWith('!'), safety: line.startsWith('!!'),
});
export const writeItem = (i: CheckItem) => (i.safety ? '!! ' : i.critical ? '! ' : '') + i.label;

const list = (id: string, shiftTypeId: string, name: string, due: string, labels: (string | undefined)[], dueLate?: string): Checklist =>
  ({ id, shiftTypeId, name, due, dueLate, items: labels.flatMap((l) => (l ? [l] : [])).map((l, i) => ({ id: `${id}-${i}`, ...readItem(l) })) });
const sec = (id: string, title: string, type: ReportSection['type'], extra: Partial<ReportSection> = {}): ReportSection => ({ id, title, type, ...extra });
const point = (kind: 'cold' | 'hot') => (name: string): TempPoint => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, kind, limit: kind === 'cold' ? 41 : 135 });
const cold = point('cold');
const hot = point('hot');

const wasteReasons = ['Overproduced', 'Overcooked', 'Undercooked', 'Over-portioned', 'Out of date', 'Dropped or spilled', 'Wrong order or sent back', 'Equipment failure', 'Prep error'];

const summary = (name: string): ReportTemplate => ({
  id: 'summary', name, sections: [
    sec('numbers', 'Numbers', 'numbers'),
    sec('wins', 'What went well', 'entries', { kinds: ['win'] }),
    sec('product', 'Product issues', 'entries', { kinds: ['out', 'low', 'reprep'] }),
    sec('guest', 'Guest feedback and requests', 'entries', { kinds: ['guest', 'client'] }),
    sec('people', 'Coaching and training', 'entries', { kinds: ['coaching', 'training'] }),
    sec('kitchen', 'Equipment and incidents', 'entries', { kinds: ['equipment', 'incident'] }),
    sec('checks', 'Checklists', 'checklists'),
    sec('temps', 'Food safety', 'temps'),
    sec('open', 'Open for the next shift', 'open'),
  ],
});
const costWaste: ReportTemplate = {
  id: 'cost', name: 'Cost and waste', sections: [
    sec('numbers', 'Numbers', 'numbers'),
    sec('waste', 'Top waste', 'entries', { kinds: ['waste'], max: 3 }),
    sec('reprep', 'Re-prep', 'entries', { kinds: ['reprep'] }),
    sec('focus', 'What we are doing about it', 'text'),
  ],
};
const training: ReportTemplate = {
  id: 'training', name: 'Training recap', sections: [
    sec('who', 'Who and what', 'entries', { kinds: ['training'] }),
    sec('why', 'Why it matters', 'text'),
    sec('plates', 'Plates checked', 'plates'),
    sec('next', 'Follow-up next shift', 'text'),
  ],
};
const safetyRecord: ReportTemplate = {
  id: 'safety', name: 'Food safety record', sections: [
    sec('temps', 'Temperatures and cooling', 'temps'),
    sec('checks', 'Checklists', 'checklists'),
    sec('incidents', 'Incidents', 'entries', { kinds: ['incident'] }),
  ],
};
/** Goes outside the kitchen, so it leaves out waste, coaching, equipment and incidents. */
const clientUpdate: ReportTemplate = {
  id: 'client', name: 'Client update', sections: [
    sec('overview', 'Overview', 'text'),
    sec('wins', 'Highlights', 'entries', { kinds: ['win'] }),
    sec('guest', 'What guests said', 'entries', { kinds: ['guest'] }),
    sec('requests', 'Your requests', 'entries', { kinds: ['client'] }),
    sec('next', 'What is next', 'text'),
  ],
};

const m = (id: string, label: string, unit: string, extra: Partial<Metric> = {}): Metric => ({ id, label, unit, ...extra });
const per = (id: string, label: string, unit: string, num: string, den: string, better: 'higher' | 'lower', times = 1): Metric => m(id, label, unit, { calc: { num, den, times }, better });
const foodCost = m('foodCost', 'Food cost', '$');
const labor = [m('hours', 'Labor hours', 'h'), m('overtime', 'Overtime hours', 'h', { better: 'lower' })];

type Starter = Omit<Profile, 'id' | 'profileId' | 'name' | 'me' | 'sector'>;
export interface Setting { id: string; label: string }

const CONTRACT: Record<string, { label: string; guest: string; people: string; venues: string[]; open?: string; line?: string }> = {
  senior: { label: 'Senior living', guest: 'resident', people: 'Residents', venues: ['Main dining', 'Bistro', 'Care dining'], open: 'New, returning and diet-change residents reviewed', line: '! Someone is out talking with tables' },
  hospital: { label: 'Hospital', guest: 'patient', people: 'Patients', venues: ['Patient trays', 'Cafeteria'], open: 'Census and diet changes reviewed', line: '!! Trays spot checked: name, diet and allergies' },
  school: { label: 'School or campus', guest: 'student', people: 'Students', venues: ['Dining hall', 'Retail'], open: 'Class and event calendar checked', line: '! Meal parts checked against the menu plan' },
  workplace: { label: 'Workplace', guest: 'person on site', people: 'People on site', venues: ['Cafe', 'Grab and go', 'Meetings'], open: 'Building headcount and meetings checked', line: 'Grab and go stocked before the rush' },
  athletics: { label: 'Athletics', guest: 'athlete', people: 'Athletes', venues: ['Training table', 'Fueling station', 'Travel meals'], open: 'Practice, travel and game times confirmed', line: '! Meal timing matches the team schedule' },
};

function contract(id: string): Starter {
  const v = CONTRACT[id] ?? CONTRACT.senior;
  const line = (sid: string, due: string, name: string) => list(`${sid}-line`, sid, name, due, [
    '!! Diet, texture and allergy orders match the current list', '!! Allergens labeled', '!! Hot and cold temps logged', v.line, 'Every item tasted', 'Test meal done']);
  return {
    dayStartsAt: '03:00', lateDays: [], weekStartsOn: 0, addons: ['cycleMenu', 'testMeals'], wasteReasons,
    stations: ['Hot line', 'Cold prep', 'Bakery', 'Production', 'Service', 'Dish'], venues: v.venues,
    shiftTypes: [{ id: 'day', name: 'Day', start: '05:30', end: '14:00' }, { id: 'eve', name: 'Evening', start: '11:30', end: '20:00' }],
    metrics: [
      m('meals', 'Meals served', ''), m('people', v.people, ''), foodCost, ...labor,
      per('costPerMeal', 'Cost per meal', '$', 'foodCost', 'meals', 'lower'),
      per('mealsPerHour', 'Meals per labor hour', '', 'meals', 'hours', 'higher'),
      per('mealsPerPerson', `Meals per ${v.guest}`, '', 'meals', 'people', 'higher'),
    ],
    tempPoints: [cold('Walk-in cooler'), cold('Reach-in coolers'), cold('Salad bar'), hot('Steam table'), hot('Hot boxes')],
    checklists: [
      list('day-open', 'day', 'Opening', '06:15', ['! Read the last handoff', '!! Cooler temps logged', 'Call-outs covered', v.open, "Today's menu and counts confirmed"]),
      line('day', '11:00', 'Lunch line check'),
      list('day-hand', 'day', 'Handoff to evening', '13:30', ['Production sheets filled in', '!! Leftovers cooled, labeled and dated', 'Prep status updated']),
      list('eve-open', 'eve', 'Setup', '13:00', ['! Read the last handoff', 'Call-outs covered', 'Dinner counts confirmed']),
      line('eve', '16:15', 'Dinner line check'),
      list('eve-close', 'eve', 'Close', '19:45', ['!! Hot food cooled, labeled and dated', "Tomorrow's pull and thaw done", 'Production sheets filled in', '!! Equipment off', 'Final walk done']),
    ],
    reports: [summary('Director summary'), clientUpdate, costWaste, safetyRecord, training],
  };
}

function restaurant(): Starter {
  return {
    dayStartsAt: '04:00', lateDays: [5, 6], weekStartsOn: 1, addons: [], wasteReasons,
    stations: ['Grill', 'Saute', 'Fry', 'Salad', 'Pastry', 'Expo', 'Prep', 'Dish'], venues: [],
    shiftTypes: [{ id: 'am', name: 'AM', start: '07:00', end: '16:00' }, { id: 'pm', name: 'PM', start: '14:00', end: '00:00', endLate: '01:00' }],
    metrics: [
      m('sales', 'Food sales', '$'), m('covers', 'Covers', ''), foodCost, ...labor,
      per('costPct', 'Food cost %', '%', 'foodCost', 'sales', 'lower', 100),
      per('salesPerHour', 'Sales per labor hour', '$', 'sales', 'hours', 'higher'),
    ],
    tempPoints: [cold('Walk-in cooler'), cold('Line coolers'), cold('Salad station'), hot('Soups and sauces'), hot('Hot holding')],
    checklists: [
      list('am-open', 'am', 'Opening', '09:00', ['! Read the last handoff', 'Call-outs covered', 'Deliveries checked in and put away', '!! Cooler temps logged', 'Prep list set by priority']),
      list('am-line', 'am', 'Lunch line check', '10:45', ['! Every station tasted', 'Stations stocked to par', '!! Allergy tools clean and ready', 'Backups labeled and in reach']),
      list('am-hand', 'am', 'Handoff to PM', '15:30', ['Stations restocked', 'Prep status updated', '! Running-low items logged']),
      list('pm-open', 'pm', 'Setup', '15:30', ['! Read the last handoff', 'Call-outs covered and breaks planned', 'Reservations and large parties reviewed', 'Coolers walked: labels, rotation, dates']),
      list('pm-line', 'pm', 'Dinner line check', '16:30', ['! Every station tasted', 'Stations stocked to par', '!! Temps logged', '!! Allergy tools clean and ready', 'Backups labeled and in reach']),
      list('pm-cost', 'pm', 'Mid-service cost check', '19:00', ['Waste logged so far', 'Re-prep logged', 'Portions spot checked']),
      list('pm-plan', 'pm', "Tomorrow's plan", '21:00', ["Tomorrow's prep list written", '! Running-low items logged'], '22:00'),
      list('pm-close', 'pm', 'Close', '23:30', ['!! Hot food cooled, labeled and dated', 'Stations broken down and cleaned', 'Waste log complete', '!! Equipment and gas off', 'Final walk done'], '00:30'),
    ],
    reports: [summary('Shift summary'), costWaste, training],
  };
}

function events(id: string): Starter {
  const venue = id === 'venue';
  return {
    dayStartsAt: '04:00', lateDays: [], weekStartsOn: 1, addons: ['events'], wasteReasons,
    stations: venue ? ['Main kitchen', 'Stands', 'Suites', 'Runners', 'Warehouse'] : ['Hot prep', 'Cold prep', 'Pastry', 'Pack out', 'On site'],
    venues: venue ? ['Stands', 'Suites', 'Club'] : [],
    shiftTypes: [{ id: 'prep', name: 'Prep day', start: '08:00', end: '16:00' }, { id: 'event', name: 'Event day', start: '10:00', end: '23:00' }],
    metrics: [
      m('guests', venue ? 'Attendance' : 'Guests served', ''),
      ...(venue ? [m('sales', 'Food sales', '$')] : []), foodCost, ...labor,
      ...(venue
        ? [per('salesPerGuest', 'Sales per guest', '$', 'sales', 'guests', 'higher'), per('costPct', 'Food cost %', '%', 'foodCost', 'sales', 'lower', 100), per('salesPerHour', 'Sales per labor hour', '$', 'sales', 'hours', 'higher')]
        : [per('costPerGuest', 'Cost per guest', '$', 'foodCost', 'guests', 'lower'), per('guestsPerHour', 'Guests per labor hour', '', 'guests', 'hours', 'higher')]),
    ],
    tempPoints: venue ? [cold('Main cooler'), cold('Stand coolers'), hot('Stand hot holding'), hot('Suite service')] : [cold('Kitchen cooler'), cold('Cold transport'), hot('Hot transport'), hot('Buffet')],
    checklists: [
      list('prep-open', 'prep', 'Start of prep', '09:00', ['!! Guest counts and allergies confirmed', 'Orders received and checked', '!! Cooler temps logged', 'Prep split by event']),
      list('prep-close', 'prep', 'End of prep', '15:30', ['!! Everything cooled, labeled and dated', venue ? 'Stand and suite orders staged' : 'Pack list started', 'Gaps logged']),
      ...(venue ? [
        list('ev-load', 'event', 'Before doors', '16:00', ['Stands stocked to par', '!! Holding temps logged', '!! Allergens posted at every stand', 'Registers and handwashing checked', 'Team briefed on roles and backups']),
        list('ev-site', 'event', 'Mid-event restock', '19:00', ['Runners sent to busy stands', '!! Holding temps logged', 'Sold-out items logged']),
        list('ev-close', 'event', 'Close', '22:00', ['!! Leftovers handled safely', 'Stand counts done', '!! Equipment off', 'Waste logged', 'Quick debrief held']),
      ] : [
        list('ev-load', 'event', 'Load out', '13:00', ['! Pack list checked twice', '!! Transport temps logged', 'Serving tools and backups packed', 'Address, contact and access confirmed']),
        list('ev-site', 'event', 'On-site setup', '16:30', ['Power, water and handwashing ready', '!! Allergens labeled', '!! Holding temps logged', 'First plate checked']),
        list('ev-close', 'event', 'Breakdown', '22:00', ['!! Leftovers handled safely', 'Equipment counted back', 'Site left clean', '! Client spoken to', 'Quick debrief held']),
      ]),
    ],
    reports: [summary('Event summary'), clientUpdate, costWaste, safetyRecord],
  };
}

export const STARTERS: Record<Sector, { label: string; hint: string; settings: Setting[]; build: (setting: string) => Starter }> = {
  restaurant: { label: 'Restaurant', hint: 'Runs on service and covers', settings: [], build: restaurant },
  contract: { label: 'Contract dining', hint: 'Runs on meal periods for a client', settings: Object.entries(CONTRACT).map(([id, c]) => ({ id, label: c.label })), build: contract },
  catering: { label: 'Events', hint: 'Runs on one event at a time', settings: [{ id: 'catering', label: 'Catering' }, { id: 'venue', label: 'Stadium or venue' }], build: events },
};

export function newKitchen(sector: Sector, setting: string, name: string, me: string): Profile {
  const id = newId();
  const built = STARTERS[sector].build(setting);
  const today = toDay(new Date());
  return {
    ...built, id, profileId: id, name, me, sector,
    cycle: built.addons.includes('cycleMenu') ? { weeks: 4, startDate: addDays(today, -fromDay(today).getDay()), items: {} } : undefined,
  };
}
