import { useState } from 'react';
import { Check } from 'lucide-react';
import type { CateringEvent, PackLine, Profile } from '../types';
import { businessDay, showClock, showDay, showTime } from '../lib/dates';
import { opts } from '../lib/kinds';
import { cycleKey, cycleWeek, MEALS, useNow, useOpenShift, weekdayOf } from '../lib/shift';
import { newId, remove, save, update, useRows } from '../lib/store';
import { Card, Chips, Confirm, Empty, LazyText, Page, Text } from '../ui/kit';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CycleMenuPage({ profile }: { profile: Profile }) {
  const now = useNow();
  const c = profile.cycle ?? { weeks: 4, startDate: businessDay(now, profile.dayStartsAt), items: {} };
  const today = businessDay(now, profile.dayStartsAt);
  const [week, setWeek] = useState(() => cycleWeek(c, today));
  const [day, setDay] = useState(() => weekdayOf(today));
  const set = (patch: Partial<typeof c>) => update('profiles', profile.id, () => ({ cycle: { ...c, ...patch } }));
  return (
    <Page title="Cycle menu" sub={`Today is week ${cycleWeek(c, today) + 1}, ${DAYS[weekdayOf(today)]}.`}>
      <Card className="space-y-4">
        <Chips label="Week" value={String(week)} onChange={(v) => v && setWeek(Number(v))} options={Array.from({ length: c.weeks }, (_, i) => ({ value: String(i), label: `Week ${i + 1}` }))} />
        <Chips label="Day" value={String(day)} onChange={(v) => v && setDay(Number(v))} options={DAYS.map((d, i) => ({ value: String(i), label: d }))} />
        {MEALS.map((m) => { const k = cycleKey(week, day, m); return <LazyText key={k} label={m} rows={3} value={c.items[k] ?? ''} onSave={(v) => set({ items: { ...c.items, [k]: v.trim() } })} />; })}
      </Card>
      <Card title="Cycle" className="space-y-3">
        <LazyText key={`s${c.startDate}`} label="First day of week 1" type="date" value={c.startDate} onSave={(v) => { if (v) void set({ startDate: v }); }} />
        <LazyText key={`w${c.weeks}`} label="Number of weeks" type="number" value={String(c.weeks)} onSave={(v) => { const n = Math.round(Number(v)); if (n >= 1 && n <= 12) { setWeek(0); void set({ weeks: n }); } }} />
      </Card>
    </Page>
  );
}

const MEAL_CHECKS = ['Tastes right', 'Looks right', 'Right temperature', 'Diet and texture correct'];
export function TestMeals({ profile }: { profile: Profile }) {
  const shift = useOpenShift();
  const rows = useRows('testMeals').sort((a, b) => b.at.localeCompare(a.at));
  const [dish, setDish] = useState('');
  const [venue, setVenue] = useState<string>();
  const [note, setNote] = useState('');
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const ready = dish.trim() && MEAL_CHECKS.every((c) => checks[c] !== undefined);
  return (
    <Page title="Test meals" sub="Try the plate the way a guest gets it.">
      <Card><form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        if (!ready) return;
        await save('testMeals', { id: newId(), profileId: profile.id, shiftId: shift?.id, at: new Date().toISOString(), by: profile.me, dish: dish.trim(), venue, checks, note: note.trim() || undefined });
        setDish(''); setNote(''); setChecks({});
      }}>
        <Text label="Meal" value={dish} onChange={setDish} />
        {!!profile.venues.length && <Chips label="Venue" options={opts(profile.venues)} value={venue} onChange={setVenue} clearable />}
        {MEAL_CHECKS.map((c) => <Chips key={c} label={c} options={[{ value: 'y', label: 'Yes' }, { value: 'n', label: 'No' }]} value={checks[c] === undefined ? undefined : checks[c] ? 'y' : 'n'} onChange={(v) => setChecks({ ...checks, [c]: v === 'y' })} />)}
        <Text label="Notes" value={note} onChange={setNote} />
        <button className="btn btn-main w-full" disabled={!ready}>Save test meal</button>
      </form></Card>
      <Card title="Recent"><ul>{rows.slice(0, 30).map((r) => { const no = Object.entries(r.checks).filter(([, v]) => !v).map(([k]) => k); return (
        <li key={r.id} className="row"><span className="min-w-0 flex-1"><span className="font-medium">{r.dish}</span><span className={`block text-sm ${no.length ? 'text-warn' : 'text-good'}`}>{no.length ? `Not met: ${no.join(', ').toLowerCase()}` : 'All good'}</span>{r.note && <span className="block text-sm text-mute">{r.note}</span>}</span><span className="text-right text-sm text-mute">{r.by}<br />{new Date(r.at).toLocaleDateString()} {showTime(r.at)}</span></li>
      ); })}</ul>{!rows.length && <Empty>No test meals yet.</Empty>}</Card>
    </Page>
  );
}

function EventCard({ e }: { e: CateringEvent }) {
  const [line, setLine] = useState('');
  const [back, setBack] = useState(false);
  const set = (patch: Partial<CateringEvent>) => update('events', e.id, () => patch);
  const setPack = (change: (pack: PackLine[]) => PackLine[]) => update('events', e.id, (x) => ({ pack: change(x.pack) }));
  const key = back ? 'returned' : 'packed';
  return (
    <Card title={`${e.name || 'New event'}, ${showDay(e.date)}`}>
      <p className="mb-3 text-soft">{[e.guests && `${e.guests} guests`, e.leaveAt && `leave ${showClock(e.leaveAt)}`, e.serveAt && `serve ${showClock(e.serveAt)}`].filter(Boolean).join(' · ')}</p>
      <details><summary className="btn btn-quiet cursor-pointer">Event sheet</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <LazyText label="Name" value={e.name} onSave={(v) => set({ name: v.trim() || e.name })} />
          <LazyText label="Date" type="date" value={e.date} onSave={(v) => { if (v) void set({ date: v }); }} />
          <LazyText label="Guests" inputMode="decimal" value={e.guests?.toString() ?? ''} onSave={(v) => set({ guests: Number(v) || undefined })} />
          <LazyText label="Location" value={e.location ?? ''} onSave={(v) => set({ location: v })} />
          <LazyText label="Leave at" type="time" value={e.leaveAt ?? ''} onSave={(v) => set({ leaveAt: v })} />
          <LazyText label="Serve at" type="time" value={e.serveAt ?? ''} onSave={(v) => set({ serveAt: v })} />
          <LazyText label="Menu" rows={4} value={e.menu ?? ''} onSave={(v) => set({ menu: v })} />
          <LazyText label="Allergies, access and notes" rows={4} value={e.notes ?? ''} onSave={(v) => set({ notes: v })} />
        </div>
      </details>
      <div className="mt-4"><Chips label="Pack list" value={key} onChange={(v) => v && setBack(v === 'returned')} options={[{ value: 'packed', label: `Going out ${e.pack.filter((p) => p.packed).length}/${e.pack.length}` }, { value: 'returned', label: `Coming back ${e.pack.filter((p) => p.returned).length}/${e.pack.length}` }]} /></div>
      <div className="mt-2">{e.pack.map((p) => (
        <div key={p.id} className="flex items-center border-t border-line first:border-t-0">
          <button role="checkbox" aria-checked={p[key]} className="flex min-h-[48px] flex-1 items-center gap-3 text-left" onClick={() => setPack((all) => all.map((x) => (x.id === p.id ? { ...x, [key]: !x[key] } : x)))}>
            <span className={`grid h-7 w-7 place-items-center rounded-md border-2 ${p[key] ? 'border-tape bg-tape text-ground' : 'border-mute'}`}>{p[key] && <Check size={18} strokeWidth={3} />}</span>{p.label}
          </button>
          <Confirm sure="Remove?" className="btn px-2 text-sm text-mute" onConfirm={() => setPack((all) => all.filter((x) => x.id !== p.id))}>Remove</Confirm>
        </div>
      ))}</div>
      <form className="mt-2 flex items-end gap-2" onSubmit={(ev) => { ev.preventDefault(); if (line.trim()) { void setPack((all) => [...all, { id: newId(), label: line.trim(), packed: false, returned: false }]); setLine(''); } }}>
        <div className="flex-1"><Text label="Add to pack list" value={line} onChange={setLine} placeholder="6 chafers with fuel" /></div><button className="btn btn-quiet">Add</button>
      </form>
      <div className="mt-3"><Confirm sure="Delete this event?" className="btn px-0 text-sm text-mute" onConfirm={() => remove('events', e.id)}>Delete event</Confirm></div>
    </Card>
  );
}

export function Events({ profile }: { profile: Profile }) {
  const now = useNow();
  const today = businessDay(now, profile.dayStartsAt);
  const rows = useRows('events');
  const [name, setName] = useState('');
  const [date, setDate] = useState(today);
  const next = rows.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = rows.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Page title="Events">
      <Card><form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (!name.trim() || !date) return; await save('events', { id: newId(), profileId: profile.id, name: name.trim(), date, pack: [] }); setName(''); }}>
        <div className="min-w-[160px] flex-1"><Text label="New event" value={name} onChange={setName} /></div><div><Text label="Date" type="date" value={date} onChange={setDate} /></div><button className="btn btn-main">Add</button>
      </form></Card>
      {next.map((e) => <EventCard key={e.id} e={e} />)}
      {!next.length && <Card><Empty>No upcoming events.</Empty></Card>}
      {past.length > 0 && <details><summary className="btn btn-quiet cursor-pointer">Past events ({past.length})</summary><div className="mt-3 space-y-4">{past.map((e) => <EventCard key={e.id} e={e} />)}</div></details>}
    </Page>
  );
}
