import { useState } from 'react';
import type { PrepItem, PrepStatus, Profile } from '../types';
import { addDays, businessDay, showClock, showDay } from '../lib/dates';
import { parseLine } from '../lib/parser';
import { useNow, useOpenShift } from '../lib/shift';
import { newId, remove, save, useRows } from '../lib/store';
import { Card, Chips, Confirm, Empty, MicButton, Page, Text } from '../ui/kit';

const NEXT: Record<PrepStatus, { to: PrepStatus; label: string }> = {
  todo: { to: 'doing', label: 'Start' }, doing: { to: 'done', label: 'Done' }, done: { to: 'todo', label: 'Undo' },
};

const Row = ({ p, date }: { p: PrepItem; date: string }) => (
  <li className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
    <div className={`min-w-0 flex-1 ${p.status === 'done' ? 'text-mute line-through' : ''}`}>
      <span className="font-medium">{p.item}</span>{p.qty && <span className="text-soft">, {p.qty}</span>}
      <span className="block text-sm text-mute no-underline">{[p.priority && 'Priority', p.reprep && 'Re-prep', p.person, p.due && `by ${showClock(p.due)}`, p.date < date && `from ${showDay(p.date)}`, p.status === 'doing' && 'In progress'].filter(Boolean).join(' · ')}</span>
    </div>
    <Confirm sure="Delete?" onConfirm={() => remove('prep', p.id)} className="btn px-2 text-sm text-mute">Remove</Confirm>
    <button className={`btn ${p.status === 'doing' ? 'btn-main' : 'btn-quiet'}`} aria-label={`${NEXT[p.status].label}: ${p.item}`}
      onClick={() => save('prep', { ...p, status: NEXT[p.status].to, doneAt: NEXT[p.status].to === 'done' ? new Date().toISOString() : undefined })}>{NEXT[p.status].label}</button>
  </li>
);

export function Prep({ profile }: { profile: Profile }) {
  const now = useNow();
  const shift = useOpenShift();
  const today = shift?.date ?? businessDay(now, profile.dayStartsAt);
  const [day, setDay] = useState<'today' | 'tomorrow'>('today');
  const [line, setLine] = useState('');
  const date = day === 'today' ? today : addDays(today, 1);
  const all = useRows('prep');
  // Unfinished work from earlier days stays on today's list until it is done or removed.
  const list = all.filter((p) => p.date === date || (day === 'today' && p.date < today && p.status !== 'done'));
  const groups = [...new Set([...profile.stations, ...list.map((p) => p.station ?? '')])]
    .map((s) => ({ s, rows: list.filter((p) => (p.station ?? '') === s).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || Number(b.priority) - Number(a.priority)) }))
    .filter((g) => g.rows.length);
  const parsed = parseLine(line, profile.stations);
  const left = list.filter((p) => p.status !== 'done').length;

  return (
    <Page title="Prep" sub={`${showDay(date)} · ${left} left`}>
      <Chips label="Day" value={day} onChange={(v) => v && setDay(v)} options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} />
      <Card>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!parsed.item) return;
          await save('prep', { id: newId(), profileId: profile.id, date, item: parsed.item, qty: parsed.qty, station: parsed.station, person: parsed.person, due: parsed.due, priority: parsed.priority, reprep: parsed.kind === 'reprep', status: 'todo' });
          setLine('');
        }}>
          <div className="flex items-end gap-2"><div className="flex-1"><Text label="Add prep" value={line} onChange={setLine} placeholder={`chicken stock 2 gal @${profile.stations[0]?.toLowerCase().split(' ')[0] ?? 'line'} 9a !`} /></div><MicButton onText={setLine} /><button className="btn btn-main" disabled={!parsed.item}>Add</button></div>
          <p className="mt-2 min-h-5 text-sm text-mute">{line
            ? [parsed.item, parsed.qty, parsed.station, parsed.person, parsed.due && `by ${showClock(parsed.due)}`, parsed.priority && 'priority', parsed.kind === 'reprep' && 're-prep'].filter(Boolean).join(' · ')
            : 'Add ! for priority, or start with "reprep".'}</p>
          {parsed.unknown.length > 0 && <p className="text-sm text-warn">No station called {parsed.unknown.join(', ')}. It will stay in the name.</p>}
        </form>
      </Card>
      {groups.map((g) => <Card key={g.s} title={g.s || 'No station'}><ul>{g.rows.map((p) => <Row key={p.id} p={p} date={date} />)}</ul></Card>)}
      {!list.length && <Card><Empty>No prep for {day} yet.</Empty></Card>}
    </Page>
  );
}
