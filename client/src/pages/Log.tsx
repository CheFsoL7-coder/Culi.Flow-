import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Entry, EntryKind, Profile } from '../types';
import { showTime } from '../lib/dates';
import { KINDS, KIND_ORDER, opts } from '../lib/kinds';
import { parseLine } from '../lib/parser';
import { entryLine } from '../lib/reports';
import { newId, remove, save, useRows } from '../lib/store';
import { useOpenShift } from '../lib/shift';
import { Card, Chips, Confirm, Empty, MicButton, Page, PhotoButton, PhotoView, Text } from '../ui/kit';

export function NeedShift() {
  return <Card><p>Start a shift first, so this lands in the right report.</p><Link to="/" className="btn btn-main mt-3">Go to Today</Link></Card>;
}

const blank = (kind?: EntryKind): Partial<Entry> & { photoIds: string[] } => ({ kind, photoIds: [] });

export function EntryForm({ profile }: { profile: Profile }) {
  const { kind, id } = useParams();
  const old = useRows('entries').find((e) => e.id === id);
  const past = useRows('entries');
  const shift = useOpenShift();
  const go = useNavigate();
  const [line, setLine] = useState('');
  const [e, setE] = useState<Partial<Entry> & { photoIds: string[] }>(() => old ?? blank(KIND_ORDER.find((k) => k === kind)));
  const [error, setError] = useState('');
  const set = (patch: Partial<Entry>) => setE((x) => ({ ...x, ...patch }));
  const def = e.kind && KINDS[e.kind];

  const read = (text: string) => {
    setLine(text);
    const p = parseLine(text, profile.stations);
    set({ kind: p.kind ?? e.kind, item: p.item, qty: p.qty, station: p.station, person: p.person });
  };
  if (!shift && !old) return <Page title="Log something"><NeedShift /></Page>;

  return (
    <Page title={old ? 'Edit entry' : 'Log something'}>
      <form className="space-y-4" onSubmit={async (ev) => {
        ev.preventDefault();
        if (!e.kind || !def) return setError('Pick what kind of entry this is.');
        if (!e.item?.trim()) return setError(`Fill in "${def.labels.item ?? 'What'}".`);
        const keep = (f: 'qty' | 'station' | 'venue' | 'person' | 'cause' | 'action') => (def.fields.includes(f) ? e[f]?.trim() || undefined : undefined);
        await save('entries', {
          id: old?.id ?? newId(), profileId: profile.id, shiftId: old?.shiftId ?? shift!.id, kind: e.kind, at: old?.at ?? new Date().toISOString(),
          item: e.item.trim(), qty: keep('qty'), station: keep('station'), venue: keep('venue'), person: keep('person'), cause: keep('cause'), action: keep('action'),
          photoIds: e.photoIds, open: old && old.kind === e.kind ? old.open : def.opens, resolvedAt: old?.resolvedAt,
        });
        go('/log');
      }}>
        {!old && <Card>
          <div className="flex items-end gap-2">
            <div className="flex-1"><Text label="Say or type it in one line" value={line} onChange={read} placeholder={`waste 2 lb salmon @${profile.stations[0]?.toLowerCase().split(' ')[0] ?? 'line'} #mk`} hint="@station and #initials are optional. The form below fills itself in." /></div>
            <div className="mb-5"><MicButton onText={read} /></div>
          </div>
        </Card>}
        <Card className="space-y-4">
          <Chips label="Kind" options={KIND_ORDER.map((k) => ({ value: k, label: KINDS[k].label }))} value={e.kind} onChange={(k) => set({ kind: k })} />
          {def?.fields.map((f) => {
            const label = def.labels[f] ?? { item: 'What', qty: 'How much', station: 'Station', venue: 'Venue', person: 'Who (initials)', cause: 'Why', action: 'Action' }[f];
            if (f === 'station') return !!profile.stations.length && <Chips key={f} label={label} options={opts(profile.stations)} value={e.station} onChange={(v) => set({ station: v })} clearable />;
            if (f === 'venue') return !!profile.venues.length && <Chips key={f} label={label} options={opts(profile.venues)} value={e.venue} onChange={(v) => set({ venue: v })} clearable />;
            return (
              <div key={f} className="space-y-2">
                {f === 'cause' && e.kind === 'waste' && <Chips label={label} options={opts(profile.wasteReasons)} value={e.cause} onChange={(v) => set({ cause: v })} clearable />}
                <Text label={f === 'cause' && e.kind === 'waste' ? 'Or in your words' : label} value={e[f] ?? ''} onChange={(v) => set({ [f]: v })}
                  list={f === 'item' ? [...new Set(past.map((x) => x.item))].slice(-60) : undefined} />
              </div>
            );
          })}
          {def && <div className="flex flex-wrap items-center gap-3">
            {e.photoIds.map((p) => <PhotoView key={p} id={p} alt={e.item || def.label} onRemove={() => set({ photoIds: e.photoIds.filter((x) => x !== p) })} />)}
            <PhotoButton profileId={profile.id} onAdd={(p) => setE((x) => ({ ...x, photoIds: [...x.photoIds, p] }))} />
          </div>}
        </Card>
        {error && <p role="alert" className="text-alert">{error}</p>}
        <div className="flex gap-2">
          <button className="btn btn-main flex-1">{old ? 'Save changes' : 'Save'}</button>
          {old && <Confirm onConfirm={async () => { await remove('entries', old.id); go('/log'); }}>Delete</Confirm>}
        </div>
      </form>
    </Page>
  );
}

const Row = ({ e }: { e: Entry }) => (
  <li className="border-t border-line py-3 first:border-t-0 first:pt-0">
    <div className="mb-1 flex items-center gap-2"><span className="tape">{KINDS[e.kind].label}</span><span className="text-sm text-mute">{showTime(e.at)}</span></div>
    <p>{entryLine(e)}</p>
    {!!e.photoIds.length && <div className="mt-2 flex gap-2 overflow-x-auto">{e.photoIds.map((p) => <PhotoView key={p} id={p} alt={e.item} />)}</div>}
    <div className="mt-2 flex gap-2">
      <Link to={`/log/edit/${e.id}`} className="btn btn-quiet">Edit</Link>
      {e.open && (e.resolvedAt
        ? <button className="btn btn-quiet" onClick={() => save('entries', { ...e, resolvedAt: undefined })}>Resolved. Reopen</button>
        : <button className="btn btn-quiet" onClick={() => save('entries', { ...e, resolvedAt: new Date().toISOString() })}>Mark resolved</button>)}
    </div>
  </li>
);

export function Log() {
  const shift = useOpenShift();
  const all = useRows('entries');
  const [filter, setFilter] = useState<EntryKind>();
  const mine = all.filter((e) => shift && e.shiftId === shift.id).sort((a, b) => b.at.localeCompare(a.at));
  const older = all.filter((e) => e.open && !e.resolvedAt && e.shiftId !== shift?.id);
  const used = KIND_ORDER.filter((k) => mine.some((e) => e.kind === k));
  return (
    <Page title="Shift log" action={shift && <Link to="/log/new" className="btn btn-main">Log</Link>}>
      {!shift && <NeedShift />}
      {older.length > 0 && <Card title="Open from earlier shifts"><ul>{older.map((e) => <Row key={e.id} e={e} />)}</ul></Card>}
      {shift && <Card>
        {used.length > 1 && <div className="mb-4"><Chips label="Show" clearable value={filter} onChange={setFilter} options={used.map((k) => ({ value: k, label: KINDS[k].label }))} /></div>}
        <ul>{mine.filter((e) => !filter || e.kind === filter).map((e) => <Row key={e.id} e={e} />)}</ul>
        {!mine.length && <Empty>Nothing logged yet. Tap Log when something happens.</Empty>}
      </Card>}
    </Page>
  );
}
