import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Profile } from '../types';
import { addDays, businessDay, showDay } from '../lib/dates';
import { onTarget, showMetric } from '../lib/reports';
import { combine, grade, rangeName, review, reviewRows, reviewText, shiftFacts, weekOf } from '../lib/review';
import { copyText } from '../lib/share';
import { useNow } from '../lib/shift';
import { useRows } from '../lib/store';
import { Card, Chips, Empty, Page } from '../ui/kit';

const Top = ({ title, rows }: { title: string; rows: { label: string; n: number }[] }) => (
  <div><h3 className="mb-1 text-sm text-mute">{title}</h3>{rows.length ? <ul>{rows.slice(0, 5).map((r) => <li key={r.label} className="flex justify-between gap-3 py-0.5"><span>{r.label}</span><span className="text-mute">{r.n}</span></li>)}</ul> : <p>None logged</p>}</div>
);

export function Review({ profile }: { profile: Profile }) {
  const today = businessDay(useNow(), profile.dayStartsAt);
  const shifts = useRows('shifts');
  const entries = useRows('entries');
  const [span, setSpan] = useState<'7' | '28'>('7');
  const [back, setBack] = useState(0);
  const [msg, setMsg] = useState('');
  const days = Number(span);
  const thisWeek = weekOf(today, profile.weekStartsOn);
  const from = addDays(thisWeek, 7 - days - back * days);
  const r = review(profile, shifts, entries, from, days);
  const name = rangeName(from, days);
  const copy = async (text: string, what: string) => { setMsg(await copyText(text) ? `${what} copied` : 'Copy was blocked by the browser.'); setTimeout(() => setMsg(''), 3000); };
  const facts: [string, string, boolean?][] = [
    ['Checklists done', r.checksPct === undefined ? 'None' : `${r.checksPct}%`],
    ['Safety misses', String(r.safetyMisses), r.safetyMisses > 0],
    ['Closed on time', `${r.onTime} of ${r.timed}`],
    ['Follow-ups closed', `${r.followClosed} of ${r.followTotal}`],
    ['Coaching and training', String(r.coaching)], ['Wins', String(r.wins)],
  ];
  return (
    <Page title="Review" sub="Filled in from your closed shifts.">
      <div className="flex items-end justify-between gap-3">
        <Chips label="Period" value={span} onChange={(v) => { if (v) { setSpan(v); setBack(0); } }} options={[{ value: '7', label: 'Week' }, { value: '28', label: '4 weeks' }]} />
        <div className="flex gap-2"><button className="btn btn-quiet px-3" aria-label="Earlier" onClick={() => setBack(back + 1)}><ChevronLeft size={20} /></button><button className="btn btn-quiet px-3" aria-label="Later" disabled={!back} onClick={() => setBack(back - 1)}><ChevronRight size={20} /></button></div>
      </div>
      <h2 className="font-semibold">{name}</h2>
      {!r.closed.length && <Card><Empty>No closed shifts in this period. Close a shift and it shows up here.</Empty></Card>}
      {r.closed.length > 0 && <>
        <Card title="Numbers"><dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">{profile.metrics.map((m) => {
          const { value, count } = combine(m, r.units);
          const hit = value === undefined ? undefined : onTarget(m, value);
          return <div key={m.id}><dt className="text-sm text-mute">{m.label}</dt><dd className={`text-xl font-bold ${hit === true ? 'text-good' : hit === false ? 'text-warn' : ''}`}>{value === undefined ? 'Not recorded' : showMetric(m, value)}</dd>
            {value !== undefined && <dd className="text-xs text-mute">{[m.target !== undefined && `${hit ? 'On' : 'Off'} target of ${showMetric(m, m.target)}`, count < r.units.length && `${count} of ${r.units.length} ${r.unitName}`].filter(Boolean).join(' · ')}</dd>}</div>;
        })}</dl></Card>
        {r.events.length > 0 && <Card title="By event">{r.events.map((e) => <div key={e.id} className="row"><span className="min-w-0 flex-1 font-medium">{e.name}</span>
          <span className="text-right text-sm">{profile.metrics.filter((m) => m.calc).map((m) => { const { value } = combine(m, e.unit); return <span key={m.id} className="block"><span className="text-mute">{m.label}</span> {value === undefined ? 'not recorded' : showMetric(m, value)}</span>; })}</span></div>)}</Card>}
        <Card title="How the shifts ran"><dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">{facts.map(([l, v, bad]) => <div key={l}><dt className="text-sm text-mute">{l}</dt><dd className={`text-xl font-bold ${bad ? 'text-alert' : ''}`}>{v}</dd></div>)}</dl></Card>
        <Card title="What keeps coming up"><div className="grid gap-4 sm:grid-cols-3"><Top title="Waste" rows={r.waste} /><Top title="Why it was wasted" rows={r.wasteWhy} /><Top title="86'd" rows={r.outs} /></div></Card>
        <Card title="Shifts">{[...r.closed].reverse().map((s) => { const f = shiftFacts(profile, s); return (
          <Link key={s.id} to={`/shift/${s.id}`} className="row"><span className="min-w-0 flex-1"><span className="block">{s.eventName ?? s.shiftName}</span><span className="text-sm text-mute">{showDay(s.date)}{s.eventName && `, ${s.shiftName}`}</span></span>
            <span className={`text-right text-sm ${f.safetyMisses ? 'text-alert' : 'text-soft'}`}>{grade(f)}<br />{f.outLate === undefined ? '' : f.outLate > 0 ? `${f.outLate}m over` : 'On time'}</span><ChevronRight size={18} className="text-mute" /></Link>); })}</Card>
        <div className="flex flex-wrap gap-2"><button className="btn btn-main" onClick={() => copy(reviewText(profile, r, name), 'Review')}>Copy review</button><button className="btn btn-quiet" onClick={() => copy(reviewRows(profile, r), 'Rows')}>Copy rows for a spreadsheet</button></div>
        <p role="status" className="min-h-5 text-sm text-good">{msg}</p>
      </>}
    </Page>
  );
}
