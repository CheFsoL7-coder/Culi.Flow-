import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { Profile, Shift } from '../types';
import { businessDay, momentOf, showClock, showDay, showGap, showTime } from '../lib/dates';
import { KINDS, KIND_ORDER } from '../lib/kinds';
import { coolState } from '../lib/safety';
import { cycleKey, cycleWeek, likelyShiftType, MEALS, startShift, useNow, useOpenShift, weekdayOf } from '../lib/shift';
import { save, useRows } from '../lib/store';
import { Card, Chips, Page } from '../ui/kit';

function HandoffCard({ last, me }: { last?: Shift; me: string }) {
  const h = last?.handoff;
  if (!last || !h) return null;
  return (
    <Card title={`Handoff from ${last.shiftName}, ${showDay(last.date)}`}>
      {h.note && <p className="mb-2 whitespace-pre-wrap">{h.note}</p>}
      <ul className="list-disc space-y-1 pl-5 text-[15px] text-soft">{h.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {!h.lines.length && !h.note && <p className="text-mute">Nothing was left open.</p>}
      {h.readAt
        ? <p className="mt-3 text-sm text-good">Read by {h.readBy} at {showTime(h.readAt)}</p>
        : <button className="btn btn-main mt-3" onClick={() => save('shifts', { ...last, handoff: { ...h, readBy: me, readAt: new Date().toISOString() } })}>I've read this</button>}
    </Card>
  );
}

function StartCard({ profile, now }: { profile: Profile; now: Date }) {
  const [typeId, setTypeId] = useState(() => likelyShiftType(profile, new Date())?.id);
  const type = profile.shiftTypes.find((t) => t.id === typeId);
  return (
    <Card title="Start a shift">
      <Chips label="Which one?" value={typeId} onChange={(v) => setTypeId(v ?? typeId)}
        options={profile.shiftTypes.map((t) => ({ value: t.id, label: `${t.name}, ${showClock(t.start)}` }))} />
      <button className="btn btn-main mt-4 w-full" disabled={!type} onClick={() => type && save('shifts', startShift(profile, type, now))}>Start shift</button>
    </Card>
  );
}

export function Today({ profile }: { profile: Profile }) {
  const now = useNow();
  const shift = useOpenShift();
  const closed = useRows('shifts').filter((s) => s.closedAt).sort((a, b) => b.closedAt!.localeCompare(a.closedAt!));
  const entries = useRows('entries');
  const cooling = useRows('cooling');
  const prep = useRows('prep').filter((p) => p.status !== 'done');
  const today = shift?.date ?? businessDay(now, profile.dayStartsAt);
  const events = useRows('events').filter((e) => e.date === today);
  const hasMenu = profile.addons.includes('cycleMenu') && profile.cycle;
  const menu = hasMenu ? MEALS.map((m) => ({ m, text: profile.cycle!.items[cycleKey(cycleWeek(profile.cycle!, today), weekdayOf(today), m)] })).filter((x) => x.text) : [];

  const lists = (shift?.checklists ?? []).map((c) => {
    const left = c.items.filter((i) => !shift!.checks[i.id]).length;
    return { c, left, due: momentOf(shift!.date, c.due, profile.dayStartsAt) };
  }).filter((x) => x.left).sort((a, b) => a.due.getTime() - b.due.getTime());
  const cool = cooling.map((c) => ({ c, s: coolState(c, now) })).filter(({ s }) => ['mid', 'end', 'failed'].includes(s.stage));
  const open = entries.filter((e) => e.open && !e.resolvedAt);
  const stale = shift && now.getTime() - new Date(shift.openedAt).getTime() > 18 * 3_600_000;

  return (
    <Page title={shift ? `${shift.shiftName} shift` : profile.name} sub={`${shift ? `${profile.name} · ` : ''}${showDay(today, true)}`}
      action={shift && <Link to="/handoff" className="btn btn-quiet shrink-0">Close shift</Link>}>
      {stale && <p role="alert" className="rounded-xl bg-raise p-4 text-warn">This shift has been open for {showGap(now.getTime() - new Date(shift.openedAt).getTime())}. Close it before starting the next one.</p>}
      <HandoffCard last={closed[0]} me={profile.me} />
      {!shift && <StartCard profile={profile} now={now} />}

      {shift && <>
        <Card title="Log something">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {KIND_ORDER.map((k) => <Link key={k} to={`/log/new/${k}`} className="btn btn-quiet px-2">{KINDS[k].label}</Link>)}
          </div>
        </Card>
        {cool.length > 0 && <Card title="Cooling now">
          {cool.map(({ c, s }) => (
            <Link key={c.id} to="/safety" className="row"><span className="flex-1">{c.item}</span>
              <span className={`text-sm ${s.stage === 'failed' ? 'text-alert' : 'text-warn'}`}>{s.stage === 'failed' ? 'Missed. Decide now' : `Check in ${showGap(s.due!.getTime() - now.getTime())}`}</span></Link>
          ))}
        </Card>}
        <Card title="Due next">
          {lists.slice(0, 4).map(({ c, left, due }) => (
            <Link key={c.id} to={`/checks#${c.id}`} className="row">
              <span className="min-w-0 flex-1"><span className="block font-medium">{c.name}</span><span className="text-sm text-mute">{left} of {c.items.length} left</span></span>
              <span className={`text-right text-sm ${due < now ? 'text-alert' : 'text-soft'}`}>{showClock(c.due)}<br />{due < now ? `${showGap(now.getTime() - due.getTime())} late` : `in ${showGap(due.getTime() - now.getTime())}`}</span>
              <ChevronRight size={18} className="text-mute" />
            </Link>
          ))}
          {!lists.length && <p className="text-good">Every checklist is done.</p>}
        </Card>
      </>}

      {events.map((e) => (
        <Card key={e.id} title={e.name} right={<Link to="/events" className="btn btn-quiet">Open</Link>}>
          <p className="text-soft">{[e.guests && `${e.guests} guests`, e.leaveAt && `leave ${showClock(e.leaveAt)}`, e.serveAt && `serve ${showClock(e.serveAt)}`, e.location].filter(Boolean).join(' · ')}</p>
        </Card>
      ))}
      {menu.length > 0 && <Card title={`Menu, week ${cycleWeek(profile.cycle!, today) + 1}`}>
        <dl className="space-y-2">{menu.map(({ m, text }) => <div key={m}><dt className="text-sm text-mute">{m}</dt><dd className="whitespace-pre-wrap">{text}</dd></div>)}</dl>
      </Card>}
      {(open.length > 0 || prep.length > 0) && <Card title="Still open">
        {open.map((e) => <Link key={e.id} to="/log" className="row"><span className="tape">{KINDS[e.kind].label}</span><span className="min-w-0 flex-1 truncate">{e.item}</span></Link>)}
        {prep.length > 0 && <Link to="/prep" className="row"><span className="flex-1">{prep.length} prep item{prep.length > 1 ? 's' : ''} not done</span><ChevronRight size={18} className="text-mute" /></Link>}
      </Card>}
    </Page>
  );
}
