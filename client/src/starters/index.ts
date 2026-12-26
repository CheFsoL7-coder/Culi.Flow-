import type { CheckItem, Checklist, Metric, Profile, ReportSection, ReportTemplate, Sector, TempPoint } from '../types';
import { toDay, addDays, fromDay } from '../lib/dates';
import { newId } from '../lib/store';

// Generic starting points. Every value can be edited in Settings. Write these in plain kitchen
// language, and never copy an employer's checklist, standard or report wording into this file.

const items = (id: string, labels: string[]): CheckItem[] =>
  labels.map((l, i) => ({ id: `${id}-${i}`, label: l.replace(/^! /, ''), critical: l.startsWith('! ') }));
const list = (id: string, shiftTypeId: string, name: string, due: string, labels: string[]): Checklist =>
  ({ id, shiftTypeId, name, due, items: items(id, labels) });
const sec = (id: string, title: string, type: ReportSection['type'], extra: Partial<ReportSection> = {}): ReportSection => ({ id, title, type, ...extra });

const cold = (name: string): TempPoint => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, kind: 'cold', limit: 41 });
const hot = (name: string): TempPoint => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, kind: 'hot', limit: 135 });

const wasteReasons = ['Overproduced', 'Overcooked', 'Expired', 'Dropped', 'Sent back', 'Wrong order', 'Trim or prep error'];

const shiftSummary = (name: string): ReportTemplate => ({
  id: 'summary', name, sections: [
    sec('numbers', 'Numbers', 'numbers'),
    sec('wins', 'What went well', 'entries', { kinds: ['win'] }),
    sec('product', 'Product issues', 'entries', { kinds: ['out', 'low', 'reprep'] }),
    sec('guest', 'Guest feedback', 'entries', { kinds: ['guest'] }),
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

type Starter = Omit<Profile, 'id' | 'profileId' | 'name' | 'me' | 'sector'>;

const m = (id: string, label: string, unit: string, extra: Partial<Metric> = {}): Metric => ({ id, label, unit, ...extra });

export const STARTERS: Record<Sector, { label: string; hint: string; build: () => Starter }> = {
  restaurant: {
    label: 'Restaurant', hint: 'Runs on service and covers',
    build: () => ({
      dayStartsAt: '04:00', addons: [], wasteReasons,
      stations: ['Grill', 'Saute', 'Fry', 'Salad', 'Pastry', 'Expo', 'Prep', 'Dish'], venues: [],
      shiftTypes: [{ id: 'am', name: 'AM', start: '07:00', end: '16:00' }, { id: 'pm', name: 'PM', start: '14:00', end: '01:00' }],
      metrics: [
        m('sales', 'Food sales', '$'), m('covers', 'Covers', ''), m('foodCost', 'Food cost', '$'), m('hours', 'Labor hours', 'h'),
        m('costPct', 'Food cost %', '%', { calc: { num: 'foodCost', den: 'sales', times: 100 }, better: 'lower' }),
        m('salesPerHour', 'Sales per labor hour', '$', { calc: { num: 'sales', den: 'hours', times: 1 }, better: 'higher' }),
      ],
      tempPoints: [cold('Walk-in cooler'), cold('Line coolers'), cold('Salad station'), hot('Soups and sauces'), hot('Hot holding')],
      checklists: [
        list('am-open', 'am', 'Opening', '09:00', ['! Read the last handoff', 'Call-outs covered', 'Deliveries checked in and put away', '! Cooler temps logged', 'Prep list set by priority']),
        list('am-line', 'am', 'Lunch line check', '10:45', ['! Every station tasted', 'Stations stocked to par', '! Allergy tools clean and ready', 'Backups labeled and in reach']),
        list('am-hand', 'am', 'Handoff to PM', '15:30', ['Stations restocked', 'Prep status updated', '! Running-low items logged']),
        list('pm-open', 'pm', 'Setup', '15:30', ['! Read the last handoff', 'Call-outs covered and breaks planned', 'Reservations and large parties reviewed', 'Coolers walked: labels, rotation, dates']),
        list('pm-line', 'pm', 'Dinner line check', '16:30', ['! Every station tasted', 'Stations stocked to par', '! Temps logged', '! Allergy tools clean and ready', 'Backups labeled and in reach']),
        list('pm-cost', 'pm', 'Mid-service cost check', '19:00', ['Waste logged so far', 'Re-prep logged', 'Portions spot checked']),
        list('pm-plan', 'pm', "Tomorrow's plan", '21:00', ["Tomorrow's prep list written", '! Running-low items logged']),
        list('pm-close', 'pm', 'Close', '00:30', ['! Hot food cooled, labeled and dated', 'Stations broken down and cleaned', 'Waste log complete', '! Equipment and gas off', 'Final walk done']),
      ],
      reports: [shiftSummary('Shift summary'), costWaste, training],
    }),
  },
  contract: {
    label: 'Contract dining', hint: 'Senior living, campus, hospital or corporate',
    build: () => ({
      dayStartsAt: '03:00', addons: ['cycleMenu', 'testMeals'], wasteReasons,
      stations: ['Hot line', 'Cold prep', 'Bakery', 'Production', 'Service', 'Dish'], venues: ['Main dining', 'Cafe', 'Catering'],
      shiftTypes: [{ id: 'day', name: 'Day', start: '05:30', end: '14:00' }, { id: 'eve', name: 'Evening', start: '11:30', end: '20:00' }],
      metrics: [
        m('meals', 'Meals served', ''), m('foodCost', 'Food cost', '$'), m('hours', 'Labor hours', 'h'),
        m('costPerMeal', 'Cost per meal', '$', { calc: { num: 'foodCost', den: 'meals', times: 1 }, better: 'lower' }),
        m('mealsPerHour', 'Meals per labor hour', '', { calc: { num: 'meals', den: 'hours', times: 1 }, better: 'higher' }),
      ],
      tempPoints: [cold('Walk-in cooler'), cold('Reach-in coolers'), cold('Salad bar'), hot('Steam table'), hot('Hot boxes')],
      checklists: [
        list('day-open', 'day', 'Opening', '06:15', ['! Read the last handoff', '! Cooler temps logged', 'Call-outs covered', "Today's menu and counts confirmed"]),
        list('day-lunch', 'day', 'Lunch line check', '11:00', ['! Diet and texture orders match the current list', '! Allergens labeled', '! Hot and cold temps logged', 'Test meal done', 'Every item tasted']),
        list('day-hand', 'day', 'Handoff to evening', '13:30', ['Production sheets filled in', 'Leftovers cooled, labeled and dated', 'Prep status updated']),
        list('eve-open', 'eve', 'Setup', '13:00', ['! Read the last handoff', 'Call-outs covered', 'Dinner counts confirmed']),
        list('eve-dinner', 'eve', 'Dinner line check', '16:15', ['! Diet and texture orders match the current list', '! Allergens labeled', '! Hot and cold temps logged', 'Test meal done', 'Every item tasted']),
        list('eve-close', 'eve', 'Close', '19:45', ['! Hot food cooled, labeled and dated', "Tomorrow's pull and thaw done", 'Production sheets filled in', '! Equipment off', 'Final walk done']),
      ],
      reports: [shiftSummary('Director summary'), costWaste, safetyRecord, training],
    }),
  },
  catering: {
    label: 'Catering and events', hint: 'Runs on events, pack lists and travel',
    build: () => ({
      dayStartsAt: '04:00', addons: ['events'], wasteReasons,
      stations: ['Hot prep', 'Cold prep', 'Pastry', 'Pack out', 'On site'], venues: [],
      shiftTypes: [{ id: 'prep', name: 'Prep day', start: '08:00', end: '16:00' }, { id: 'event', name: 'Event day', start: '10:00', end: '23:00' }],
      metrics: [
        m('guests', 'Guests served', ''), m('foodCost', 'Food cost', '$'), m('hours', 'Labor hours', 'h'),
        m('costPerGuest', 'Cost per guest', '$', { calc: { num: 'foodCost', den: 'guests', times: 1 }, better: 'lower' }),
        m('guestsPerHour', 'Guests per labor hour', '', { calc: { num: 'guests', den: 'hours', times: 1 }, better: 'higher' }),
      ],
      tempPoints: [cold('Kitchen cooler'), cold('Cold transport'), hot('Hot transport'), hot('Buffet')],
      checklists: [
        list('prep-open', 'prep', 'Start of prep', '09:00', ['! Guest counts and allergies confirmed', 'Orders received and checked', '! Cooler temps logged', 'Prep split by event']),
        list('prep-close', 'prep', 'End of prep', '15:30', ['! Everything cooled, labeled and dated', 'Pack list started', 'Gaps logged']),
        list('ev-load', 'event', 'Load out', '13:00', ['! Pack list checked twice', '! Transport temps logged', 'Serving tools and backups packed', 'Address, contact and access confirmed']),
        list('ev-site', 'event', 'On-site setup', '16:30', ['Power, water and handwashing ready', '! Allergens labeled', '! Holding temps logged', 'First plate checked']),
        list('ev-close', 'event', 'Breakdown', '22:00', ['! Leftovers handled safely', 'Equipment counted back', 'Site left clean', 'Client spoken to']),
      ],
      reports: [
        shiftSummary('Event summary'),
        { id: 'client', name: 'Client recap', sections: [
          sec('thanks', 'Overview', 'text'),
          sec('wins', 'Highlights', 'entries', { kinds: ['win'] }),
          sec('guest', 'What guests said', 'entries', { kinds: ['guest'] }),
          sec('next', 'Ideas for next time', 'text'),
        ] },
        costWaste, safetyRecord,
      ],
    }),
  },
};

export function newKitchen(sector: Sector, name: string, me: string): Profile {
  const id = newId();
  const built = STARTERS[sector].build();
  const today = toDay(new Date());
  return {
    ...built, id, profileId: id, name, me, sector,
    cycle: built.addons.includes('cycleMenu') ? { weeks: 4, startDate: addDays(today, -fromDay(today).getDay()), items: {} } : undefined,
  };
}
