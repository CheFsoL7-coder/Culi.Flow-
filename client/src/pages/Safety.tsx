import { useState } from 'react';
import type { CoolingLog, Profile, Shift, TempPoint } from '../types';
import { showGap, showTime, toDay } from '../lib/dates';
import { COOL, coolReading, coolState, safetyCsv, tempOk } from '../lib/safety';
import { download, PREVIEW } from '../lib/share';
import { useNow, useOpenShift } from '../lib/shift';
import { newId, save, update, useRows } from '../lib/store';
import { Card, Confirm, Empty, Page, Text } from '../ui/kit';
import { NeedShift } from './Log';

const num = (s: string) => (s.trim() && Number.isFinite(Number(s)) ? Number(s) : undefined);

function TempRow({ profile, shift, point, last }: { profile: Profile; shift: Shift; point: TempPoint; last?: string }) {
  const [value, setValue] = useState('');
  const [fix, setFix] = useState('');
  const reading = num(value);
  const ok = reading === undefined || tempOk(point.kind, point.limit, reading);
  return (
    <form className="border-t border-line py-3 first:border-t-0 first:pt-0" onSubmit={async (e) => {
      e.preventDefault();
      if (reading === undefined || (!ok && !fix.trim())) return;
      await save('temps', { id: newId(), profileId: profile.id, shiftId: shift.id, at: new Date().toISOString(), by: profile.me, point: point.name, kind: point.kind, limit: point.limit, reading, ok, corrective: ok ? undefined : fix.trim() });
      setValue('');
      setFix('');
    }}>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><p className="font-medium">{point.name}</p><p className="text-sm text-mute">{point.kind === 'cold' ? `${point.limit}°F or below` : `${point.limit}°F or above`}{last && ` · last ${last}`}</p></div>
        <input aria-label={`${point.name} temperature in °F`} className="input !w-20 text-center" type="number" inputMode="decimal" step="any" value={value} onChange={(e) => setValue(e.target.value)} placeholder="°F" />
        <button className="btn btn-quiet" disabled={reading === undefined || (!ok && !fix.trim())}>Log</button>
      </div>
      {!ok && <div className="mt-3 rounded-lg border border-bad p-3"><Text label="Out of range. What did you do about it?" value={fix} onChange={setFix} hint="Needed before this can be saved. Example: moved product, called for service, rechecked in 30 minutes, discarded." /></div>}
    </form>
  );
}

function CoolRow({ c, now }: { c: CoolingLog; now: Date }) {
  const [value, setValue] = useState('');
  const s = coolState(c, now);
  const reading = num(value);
  const target = s.stage === 'mid' ? COOL.midTemp : COOL.endTemp;
  return (
    <li className="border-t border-line py-3 first:border-t-0 first:pt-0">
      <p className="font-medium">{c.item}</p>
      <p className="text-sm text-mute">Started {showTime(c.startedAt)}{c.interim?.map((r) => ` · ${r.temp}°F at ${showTime(r.at)}`)}{c.mid && ` · ${c.mid.temp}°F at ${showTime(c.mid.at)}`}{c.end && ` · ${c.end.temp}°F at ${showTime(c.end.at)}`}</p>
      {s.stage === 'done' && <p className="text-good">Cooled in time</p>}
      {s.stage === 'discarded' && <p className="text-mute">Discarded {showTime(c.discardedAt!)}</p>}
      {(s.stage === 'mid' || s.stage === 'end') && <form className="mt-2 flex items-center gap-2" onSubmit={async (e) => {
        e.preventDefault();
        if (reading === undefined) return;
        await update('cooling', c.id, (x) => coolReading(x, reading, new Date()));
        setValue('');
      }}>
        <p className="flex-1 text-sm text-warn">Reach {target}°F by {showTime(s.due!)} ({showGap(s.due!.getTime() - now.getTime())} left)</p>
        <input aria-label={`${c.item} temperature in °F`} className="input !w-20 text-center" type="number" inputMode="decimal" step="any" value={value} onChange={(e) => setValue(e.target.value)} placeholder="°F" />
        <button className="btn btn-quiet" disabled={reading === undefined}>Log</button>
      </form>}
      {s.stage === 'failed' && <div className="mt-2 rounded-lg border border-bad p-3">
        <p className="mb-2 text-alert">{s.late ? `No reading by ${showTime(s.due!)}.` : 'It did not cool in time.'} Follow your food safety plan. If in doubt, throw it out.</p>
        <Confirm onConfirm={() => save('cooling', { ...c, discardedAt: new Date().toISOString() })}>Log as discarded</Confirm>
      </div>}
    </li>
  );
}

export function Safety({ profile }: { profile: Profile }) {
  const shift = useOpenShift();
  const now = useNow();
  const temps = useRows('temps');
  const cooling = useRows('cooling');
  const [item, setItem] = useState('');
  const mine = temps.filter((t) => t.shiftId === shift?.id).sort((a, b) => b.at.localeCompare(a.at));
  const shown = cooling.filter((c) => c.shiftId === shift?.id || ['mid', 'end', 'failed'].includes(coolState(c, now).stage)).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return (
    <Page title="Food safety" sub="Limits come from your settings. Follow your local code if it is stricter."
      action={!PREVIEW && (temps.length > 0 || cooling.length > 0) && <button className="btn btn-quiet shrink-0" onClick={() => download(`food-safety-${toDay(new Date())}.csv`, safetyCsv(profile, temps, cooling), 'text/csv')}>Export all</button>}>
      {!shift ? <NeedShift /> : <Card title="Temperatures">
        {profile.tempPoints.map((p) => { const l = mine.find((t) => t.point === p.name); return <TempRow key={p.id} profile={profile} shift={shift} point={p} last={l && `${l.reading}°F at ${showTime(l.at)}`} />; })}
        {!profile.tempPoints.length && <Empty>Add coolers and hot holding units in Settings.</Empty>}
      </Card>}
      <Card title="Cooling">
        <p className="mb-3 text-sm text-mute">Start when food reaches 135°F. It must reach 70°F within 2 hours, and 41°F within 6 hours in total. Check it as often as you like.</p>
        <ul>{shown.map((c) => <CoolRow key={c.id} c={c} now={now} />)}</ul>
        {shift && <form className="mt-3 flex items-end gap-2" onSubmit={async (e) => {
          e.preventDefault();
          if (!item.trim()) return;
          await save('cooling', { id: newId(), profileId: profile.id, shiftId: shift.id, item: item.trim(), by: profile.me, startedAt: new Date().toISOString() });
          setItem('');
        }}><div className="flex-1"><Text label="Start cooling" value={item} onChange={setItem} placeholder="Chicken stock, 5 gal" /></div><button className="btn btn-quiet" disabled={!item.trim()}>Start</button></form>}
      </Card>
      {mine.length > 0 && <Card title="Logged this shift"><ul>{mine.map((t) => (
        <li key={t.id} className="row"><span className="flex-1">{t.point}{t.corrective && <span className="block text-sm text-mute">{t.corrective}</span>}</span><span className={t.ok ? '' : 'font-semibold text-alert'}>{t.reading}°F</span><span className="text-sm text-mute">{showTime(t.at)}</span></li>
      ))}</ul></Card>}
    </Page>
  );
}
