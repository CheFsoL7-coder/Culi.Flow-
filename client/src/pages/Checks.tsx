import { Check } from 'lucide-react';
import type { Checklist, Profile, Shift } from '../types';
import { momentOf, showClock, showTime } from '../lib/dates';
import { deadlinesIcs } from '../lib/calendar';
import { download, PREVIEW } from '../lib/share';
import { isLate, useNow, useOpenShift } from '../lib/shift';
import { update } from '../lib/store';
import { Card, Empty, Page } from '../ui/kit';
import { NeedShift } from './Log';

export function ChecklistCard({ profile, shift, list: c, now }: { profile: Profile; shift: Shift; list: Checklist; now: Date }) {
  const done = c.items.filter((i) => shift.checks[i.id]).length;
  const late = done < c.items.length && isLate(profile, shift, c.due, now);
  const toggle = (id: string) => update('shifts', shift.id, (s) => {
    const checks = { ...s.checks };
    if (checks[id]) delete checks[id];
    else checks[id] = { at: new Date().toISOString(), by: profile.me };
    return { checks };
  });
  return (
    <Card id={c.id} title={c.name} right={<span className={`text-sm ${late ? 'text-alert' : done === c.items.length ? 'text-good' : 'text-mute'}`}>{done}/{c.items.length} · {late ? 'late, due' : 'due'} {showClock(c.due)}</span>}>
      {c.items.map((i) => {
        const hit = shift.checks[i.id];
        return (
          <button key={i.id} role="checkbox" aria-checked={!!hit} className="row" onClick={() => toggle(i.id)}>
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border-2 ${hit ? 'border-tape bg-tape text-ground' : 'border-mute'}`}>{hit && <Check size={18} strokeWidth={3} />}</span>
            <span className={`flex-1 ${hit ? 'text-mute' : ''}`}>{i.label}{(i.safety || i.critical) && <span className={`ml-2 text-xs font-semibold ${i.safety ? 'text-alert' : 'text-warn'}`}>{i.safety ? 'Safety' : 'Must do'}</span>}</span>
            {hit && <span className="shrink-0 text-xs text-mute">{hit.by} {showTime(hit.at)}</span>}
          </button>
        );
      })}
    </Card>
  );
}

export function Checks({ profile }: { profile: Profile }) {
  const shift = useOpenShift();
  const now = useNow();
  if (!shift) return <Page title="Checklists"><NeedShift /></Page>;
  const at = (c: Checklist) => momentOf(shift.date, c.due, profile.dayStartsAt).getTime();
  return (
    <Page title="Checklists" sub="A missed safety check flags the whole close."
      action={!PREVIEW && !!shift.checklists.length && <button className="btn btn-quiet shrink-0" onClick={() => download(`deadlines-${shift.date}.ics`, deadlinesIcs(profile, shift), 'text/calendar')}>Add to calendar</button>}>
      {[...shift.checklists].sort((a, b) => at(a) - at(b)).map((c) => <ChecklistCard key={c.id} profile={profile} shift={shift} list={c} now={now} />)}
      {!shift.checklists.length && <Card><Empty>This shift type has no checklists. Add some in Settings, and they will show from your next shift.</Empty></Card>}
    </Page>
  );
}
