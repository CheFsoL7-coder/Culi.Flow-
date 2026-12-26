import { useState } from 'react';
import type { Plate, Profile } from '../types';
import { showDay, toDay } from '../lib/dates';
import { opts } from '../lib/kinds';
import { useOpenShift } from '../lib/shift';
import { newId, remove, save, useRows } from '../lib/store';
import { Card, Chips, Confirm, Empty, Page, PhotoButton, PhotoView, Text } from '../ui/kit';

const POINTS = ['Temperature', 'Portion', 'Garnish', 'Clean rim'];

export function Plates({ profile }: { profile: Profile }) {
  const shift = useOpenShift();
  const plates = useRows('plates').sort((a, b) => b.at.localeCompare(a.at));
  const [adding, setAdding] = useState<'standard' | 'check'>();
  const [dish, setDish] = useState('');
  const [station, setStation] = useState<string>();
  const [by, setBy] = useState('');
  const [note, setNote] = useState('');
  const [photoId, setPhoto] = useState<string>();
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const dishes = [...new Set(plates.map((p) => p.dish))];
  const standard = plates.find((p) => p.isStandard && p.dish.toLowerCase() === dish.trim().toLowerCase());
  const unanswered = adding === 'check' && POINTS.some((p) => checks[p] === undefined);

  const open = (kind: 'standard' | 'check', d = '') => { setAdding(kind); setDish(d); setStation(undefined); setBy(''); setNote(''); setPhoto(undefined); setChecks({}); };
  const submit = async () => {
    const isStandard = adding === 'standard';
    const row: Plate = { id: (isStandard && standard?.id) || newId(), profileId: profile.id, shiftId: shift?.id, at: new Date().toISOString(), dish: standard?.dish ?? dish.trim(), station, by: by.trim() || undefined, note: note.trim() || undefined, photoId, isStandard, checks: isStandard ? {} : checks };
    await save('plates', row);
    setAdding(undefined);
  };

  return (
    <Page title="Plate standards" sub="Set the standard photo once, then check plates against it.">
      {!adding && <div className="flex gap-2"><button className="btn btn-main flex-1" onClick={() => open('check')}>Check a plate</button><button className="btn btn-quiet flex-1" onClick={() => open('standard')}>Set a standard</button></div>}
      {adding && <Card title={adding === 'standard' ? 'Set a standard' : 'Check a plate'}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Text label="Dish" value={dish} onChange={setDish} list={dishes} required />
          {adding === 'check' && standard?.photoId && <div><p className="mb-1 text-sm text-mute">The standard</p><PhotoView id={standard.photoId} alt={`Standard plate for ${standard.dish}`} className="h-48 w-full" />{standard.note && <p className="mt-1 text-sm">{standard.note}</p>}</div>}
          {photoId ? <PhotoView id={photoId} alt={dish || 'Plate'} className="h-48 w-full" onRemove={() => setPhoto(undefined)} /> : <PhotoButton profileId={profile.id} onAdd={setPhoto} />}
          {adding === 'check' && POINTS.map((p) => <Chips key={p} label={p} options={[{ value: 'y', label: 'To standard' }, { value: 'n', label: 'Off' }]} value={checks[p] === undefined ? undefined : checks[p] ? 'y' : 'n'} onChange={(v) => setChecks({ ...checks, [p]: v === 'y' })} />)}
          <Chips label="Station" options={opts(profile.stations)} value={station} onChange={setStation} clearable />
          {adding === 'check' && <Text label="Plated by (initials)" value={by} onChange={setBy} />}
          <Text label={adding === 'standard' ? 'What to look for' : 'Coaching note'} value={note} onChange={setNote} />
          <div className="flex gap-2"><button className="btn btn-main flex-1" disabled={!dish.trim() || unanswered}>{unanswered ? 'Answer all four checks' : 'Save'}</button><button type="button" className="btn btn-quiet" onClick={() => setAdding(undefined)}>Cancel</button></div>
        </form>
      </Card>}
      {dishes.map((d) => {
        const std = plates.find((p) => p.isStandard && p.dish === d);
        const seen = plates.filter((p) => !p.isStandard && p.dish === d);
        return (
          <Card key={d} title={d} right={<button className="btn btn-quiet" onClick={() => open('check', d)}>Check</button>}>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {std && <figure className="shrink-0"><PhotoOrBlank p={std} /><figcaption className="mt-1 text-xs font-semibold text-tape">Standard</figcaption></figure>}
              {seen.slice(0, 12).map((p) => { const off = Object.entries(p.checks).filter(([, ok]) => !ok); return <figure key={p.id} className="w-24 shrink-0"><PhotoOrBlank p={p} /><figcaption className="mt-1 text-xs text-mute">{showDay(toDay(new Date(p.at)))}<br /><span className={off.length ? 'text-warn' : 'text-good'}>{off.length ? `Off: ${off.map(([k]) => k.toLowerCase()).join(', ')}` : 'To standard'}</span></figcaption></figure>; })}
            </div>
            {seen[0]?.note && <p className="mt-2 text-sm text-soft">Last note: {seen[0].note}</p>}
            <div className="mt-2"><Confirm sure="Delete this dish and its checks?" className="btn px-0 text-sm text-mute" onConfirm={async () => { for (const p of plates.filter((x) => x.dish === d)) await remove('plates', p.id); }}>Delete dish</Confirm></div>
          </Card>
        );
      })}
      {!dishes.length && !adding && <Card><Empty>No dishes yet.</Empty></Card>}
    </Page>
  );
}
const PhotoOrBlank = ({ p }: { p: Plate }) => (p.photoId ? <PhotoView id={p.photoId} alt={p.dish} /> : <div className="grid h-24 w-24 place-items-center rounded-lg bg-raise text-xs text-mute">No photo</div>);
