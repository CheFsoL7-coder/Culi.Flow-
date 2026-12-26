import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { Entry, Profile, Shift } from '../types';
import { businessDay, momentOf, showClock, showDay, showGap, showTime } from '../lib/dates';
import { KINDS } from '../lib/kinds';
import { coolState } from '../lib/safety';
import { cycleKey, cycleWeek, likelyShiftType, MEALS, startShift, useNow, useOpenShift, weekdayOf } from '../lib/shift';
import { save, update, useRows } from '../lib/store';
import { Card, Chips, Page, Text } from '../ui/kit';
import { ChecklistCard } from './Checks';

function HandoffCard({ last, me }: { last: Shift; me: string }) {
  const [reply, setReply] = useState('');
  const h = last.handoff!;
  return (
    <Card title={`Handoff from ${last.shiftName}, ${showDay(last.date)}`}>
      {h.note && <p className="mb-2 whitespace-pre-wrap">{h.note}</p>}
      <ul className="list-disc space-y-1 pl-5 text-[15px] text-soft">{h.lines.map((l, i) => <li key={i} className={l.startsWith('SAFETY') ? 'text-alert' : ''}>{l}</li>)}</ul>
      {!h.lines.length && !h.note && <p className="text-mute">Nothing was left open.</p>}
      {h.readAt
        ? <p className="mt-3 text-sm text-good">Read by {h.readBy} at {showTime(h.readAt)}{h.reply && `: ${h.reply}`}</p>
        : <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); void update('shifts', last.id, () => ({ handoff: { ...h, readBy: me, readAt: new Date().toISOString(), reply: reply.trim() || undefined } })); }}>
          <Text label="Reply (optional)" value={reply} onChange={setReply} placeholder="How it was left, what was missing" />
          <button className="btn btn-main">I've read this</button>
        </form>}
    </Card>
  );
}

function StartCard({ profile, now }: { profile: Profile; now: Date }) {
  const [typeId, setTypeId] = useState(() => likelyShiftType(profile, new Date())?.id);
  const today = businessDay(now, profile.dayStartsAt);
  const near = useRows('events').filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const [eventId, setEventId] = useState<string | undefined>(() => near.find((e) => e.date === today)?.id);
  const type = profile.shiftTypes.find((t) => t.id === typeId);
  return (
    <Card title="Start a shift" className="space-y-4">
      <Chips label="Which one?" value={typeId} onChange={(v) => setTypeId(v ?? typeId)}
        options={profile.shiftTypes.map((t) => ({ value: t.id, label: `${t.name}, ${showClock(t.start)}` }))} />
      {profile.addons.includes('events') && near.length > 0 && <Chips label="For which event?" clearable value={eventId} onChange={setEventId} options={near.map((e) => ({ value: e.id, label: `${e.name}, ${showDay(e.date)}` }))} />}
      <button className="btn btn-main w-full" disabled={!type} onClick={() => type && save('shifts', startShift(profile, type, now, near.find((e) => e.id === eventId)))}>Start shift</button>
    </Card>
  );
}

function FollowUp({ e, today }: { e: Entry; today: string }) {
  const late = !!e.by && e.by < today;
  return (
    <li className="row">
      <Link to={`/log/edit/${e.id}`} className="min-w-0 flex-1">
        <span className="block">{e.action || e.item}</span>
        <span className={`text-sm ${late ? 'text-alert' : 'text-mute'}`}>{[KINDS[e.kind].label, e.action && e.item, e.owner, e.by && `${late ? 'was due' : 'by'} ${showDay(e.by)}`].filter(Boolean).join(' · ')}</span>
      </Link>
      <button className="btn btn-quiet" aria-label={`Done: ${e.action || e.item}`} onClick={() => update('entries', e.id, () => ({ resolvedAt: new Date().toISOString() }))}>Done</button>
    </li>
  );
}

export function Now({ profile }: { profile: Profile }) {
  const now = useNow();
  const shift = useOpenShift();
  const shifts = useRows('shifts');
  const last = shifts.filter((s) => s.closedAt && s.handoff).sort((a, b) => b.closedAt!.localeCompare(a.closedAt!))[0];
  const answered = shifts.filter((s) => s.handoff?.reply && s.handoff.by === profile.me && s.handoff.readBy !== profile.me && !s.handoff.replySeen);
  const cooling = useRows('cooling');
  const prep = useRows('prep').filter((p) => p.status !== 'done');
  const temps = useRows('temps').filter((t) => t.shiftId === shift?.id).length;
  const today = shift?.date ?? businessDay(now, profile.dayStartsAt);
  const events = useRows('events').filter((e) => (shift?.eventId ? e.id === shift.eventId : e.date === today));
  const menu = profile.addons.includes('cycleMenu') && profile.cycle ? MEALS.map((m) => ({ m, text: profile.cycle!.items[cycleKey(cycleWeek(profile.cycle!, today), weekdayOf(today), m)] })).filter((x) => x.text) : [];
  const open = useRows('entries').filter((e) => e.open && !e.resolvedAt).sort((a, b) => (a.by ?? '9').localeCompare(b.by ?? '9'));
  const lists = (shift?.checklists ?? []).filter((c) => c.items.some((i) => !shift!.checks[i.id]))
    .map((c) => ({ c, due: momentOf(shift!.date, c.due, profile.dayStartsAt) })).sort((a, b) => a.due.getTime() - b.due.getTime());
  const cool = cooling.map((c) => ({ c, s: coolState(c, now) })).filter(({ s }) => ['mid', 'end', 'failed'].includes(s.stage));
  const age = shift ? now.getTime() - new Date(shift.openedAt).getTime() : 0;

  return (
    <Page title={shift ? shift.eventName ?? `${shift.shiftName} shift` : profile.name} sub={`${shift ? `${shift.eventName ? shift.shiftName : profile.name} · ` : ''}${showDay(today, true)}`}>
      {age > 18 * 3_600_000 && <p role="alert" className="rounded-xl bg-raise p-4 text-warn">This shift has been open for {showGap(age)}. Close it before starting the next one.</p>}
      {answered.map((s) => <Card key={s.id} title={`${s.handoff!.readBy} replied to your ${showDay(s.date)} handoff`} right={<button className="btn btn-quiet" onClick={() => update('shifts', s.id, (x) => ({ handoff: { ...x.handoff!, replySeen: true } }))}>Got it</button>}><p>{s.handoff!.reply}</p></Card>)}
      {last && (!shift || !last.handoff!.readAt) && <HandoffCard key={last.id} last={last} me={profile.me} />}
      {!shift && <StartCard profile={profile} now={now} />}

      {cool.length > 0 && <Card title="Cooling now">
        {cool.map(({ c, s }) => <Link key={c.id} to="/safety" className="row"><span className="flex-1">{c.item}</span><span className={`text-sm ${s.stage === 'failed' ? 'text-alert' : 'text-warn'}`}>{s.stage === 'failed' ? 'Missed. Decide now' : `${showGap(s.due!.getTime() - now.getTime())} left`}</span></Link>)}
      </Card>}

      {shift && lists[0] && <ChecklistCard profile={profile} shift={shift} list={lists[0].c} now={now} />}
      {shift && <Card title={lists.length ? 'Later' : 'Checklists'}>
        {!shift.checklists.length && <p className="text-mute">This shift type has no checklists.</p>}
        {!!shift.checklists.length && !lists.length && <p className="text-good">Every checklist is done.</p>}
        {lists.slice(1).map(({ c }) => <Link key={c.id} to={`/checks#${c.id}`} className="row"><span className="flex-1">{c.name}</span><span className="text-sm text-mute">{showClock(c.due)}</span><ChevronRight size={18} className="text-mute" /></Link>)}
        <Link to="/safety" className="row"><span className="flex-1">Temperatures</span><span className="text-sm text-mute">{temps ? `${temps} logged` : 'None yet'}</span><ChevronRight size={18} className="text-mute" /></Link>
        <Link to="/prep" className="row"><span className="flex-1">Prep</span><span className="text-sm text-mute">{prep.length ? `${prep.length} left` : 'Clear'}</span><ChevronRight size={18} className="text-mute" /></Link>
      </Card>}

      {open.length > 0 && <Card title="Follow-ups"><ul>{open.map((e) => <FollowUp key={e.id} e={e} today={today} />)}</ul></Card>}

      {events.map((e) => (
        <Card key={e.id} title={shift?.eventId ? 'Event sheet' : e.name} right={<Link to="/events" className="btn btn-quiet">Open</Link>}>
          <p className="text-soft">{[e.guests && `${e.guests} guests`, e.leaveAt && `leave ${showClock(e.leaveAt)}`, e.serveAt && `serve ${showClock(e.serveAt)}`, e.location].filter(Boolean).join(' · ') || 'No details yet'}</p>
        </Card>
      ))}
      {menu.length > 0 && <Card title={`Menu, week ${cycleWeek(profile.cycle!, today) + 1}`}>
        <dl className="space-y-2">{menu.map(({ m, text }) => <div key={m}><dt className="text-sm text-mute">{m}</dt><dd className="whitespace-pre-wrap">{text}</dd></div>)}</dl>
      </Card>}
    </Page>
  );
}
