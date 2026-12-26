import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Entry, EntryKind, Profile } from '../types';
import { showTime } from '../lib/dates';
import { GROUPS, KINDS, KIND_ORDER, opts } from '../lib/kinds';
import { parseLine } from '../lib/parser';
import { entryLine } from '../lib/reports';
import { newId, remove, save, useRows } from '../lib/store';
import { useOpenShift } from '../lib/shift';
import { Card, Chips, Confirm, Empty, MicButton, Page, PhotoButton, PhotoView, Text } from '../ui/kit';

export function NeedShift() {
  return <Card><p>Start a shift first, so this lands in the right report.</p><Link to="/" className="btn btn-main mt-3">Go to Now</Link></Card>;
}

const blank = (kind?: EntryKind): Partial<Entry> & { photoIds: string[] } => ({ kind, photoIds: [] });

export function EntryForm({ profile }: { profile: Profile }) {
  const { group, id } = useParams();
  const old = useRows('entries').find((e) => e.id === id);
  const past = useRows('entries');
  const shift = useOpenShift();
  const go = useNavigate();
  const [line, setLine] = useState('');
  const [e, setE] = useState<Partial<Entry> & { photoIds: string[] }>(() => old ?? blank(GROUPS.find((g) => g.id === group)?.kinds[0]));
  const [error, setError] = useState('');
  const [follow, setFollow] = useState(() => !!(old?.owner || old?.by));
  const set = (patch: Partial<Entry>) => setE((x) => ({ ...x, ...patch }));
  const def = e.kind && KINDS[e.kind];
  const kinds = GROUPS.find((g) => e.kind && g.kinds.includes(e.kind))?.kinds ?? KIND_ORDER;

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
          photoIds: e.photoIds, owner: follow ? e.owner?.trim() || undefined : undefined, by: follow ? e.by || undefined : undefined,
          open: def.opens || (follow && !!(e.owner?.trim() || e.by)), resolvedAt: old?.resolvedAt,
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
          {kinds.length > 1 && <Chips label="Kind" options={kinds.map((k) => ({ value: k, label: KINDS[k].label }))} value={e.kind} onChange={(k) => set({ kind: k ?? e.kind })} />}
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
          {def?.fields.includes('action') && (follow
            ? <div className="space-y-3 rounded-lg border border-line p-3">
              <p className="text-sm text-soft">Follow-up. It stays on Now until someone marks it done.</p>
              <div className="grid grid-cols-2 gap-3"><Text label="Who has it" value={e.owner ?? ''} onChange={(v) => set({ owner: v })} /><Text label="By when" type="date" value={e.by ?? ''} onChange={(v) => set({ by: v })} /></div>
              <button type="button" className="btn btn-quiet" onClick={() => setFollow(false)}>No follow-up needed</button>
            </div>
            : <button type="button" className="btn btn-quiet" onClick={() => setFollow(true)}>Add a follow-up</button>)}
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
    <Page title="Log">
      {!shift && <NeedShift />}
      {shift && <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{GROUPS.map((g, i) => (
        <Link key={g.id} to={`/log/new/${g.id}`} className={`flex min-h-[88px] flex-col justify-center rounded-xl bg-tape px-4 text-ground ${i === 0 ? 'col-span-2 sm:col-span-1' : ''}`}><span className="text-lg font-bold">{g.label}</span><span className="text-sm">{g.hint}</span></Link>
      ))}</div>}
      {older.length > 0 && <Card title="Still open from earlier"><ul>{older.map((e) => <Row key={e.id} e={e} />)}</ul></Card>}
      {shift && <Card>
        {used.length > 1 && <div className="mb-4"><Chips label="Show" clearable value={filter} onChange={setFilter} options={used.map((k) => ({ value: k, label: KINDS[k].label }))} /></div>}
        <ul>{mine.filter((e) => !filter || e.kind === filter).map((e) => <Row key={e.id} e={e} />)}</ul>
        {!mine.length && <Empty>Nothing logged yet.</Empty>}
      </Card>}
    </Page>
  );
}
