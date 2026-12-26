import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { Addon, Checklist, EntryKind, Metric, Profile, ReportSection, ReportTemplate, SectionType } from '../types';
import { KINDS, KIND_ORDER } from '../lib/kinds';
import { deleteKitchen, makeBackup, newId, restoreBackup, setActive, update, useRows } from '../lib/store';
import { download, PREVIEW } from '../lib/share';
import { toDay } from '../lib/dates';
import { Card, Confirm, Field, LazyText, Page } from '../ui/kit';
import { readItem, writeItem } from '../starters';
import { NewKitchen } from './Welcome';

const lines = (s: string) => [...new Set(s.split('\n').map((l) => l.trim()).filter(Boolean))];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const lateDays = (p: Profile) => p.lateDays ?? [5, 6];
type Update = (patch: Partial<Profile>) => void;

const Fold = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <details className="card"><summary className="min-h-[28px] cursor-pointer font-semibold">{title}</summary><div className="mt-4 space-y-4">{children}</div></details>
);
function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return <Field label={label}>{(id) => <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>;
}
const Box = ({ children }: { children: React.ReactNode }) => <div className="space-y-3 rounded-lg border border-line p-3">{children}</div>;
const patchAt = <T,>(list: T[], i: number, p: Partial<T>) => list.map((x, j) => (j === i ? { ...x, ...p } : x));
const move = <T,>(list: T[], i: number, by: number) => { const out = [...list]; const [x] = out.splice(i, 1); out.splice(i + by, 0, x); return out; };

/** One item per line, with ! for must-dos and !! for safety. Items that keep their wording keep their id. */
function readItems(c: Checklist, text: string): Checklist['items'] {
  return lines(text).map((l) => {
    const item = readItem(l);
    return { id: c.items.find((i) => i.label === item.label)?.id ?? newId(), ...item };
  }).filter((i) => i.label);
}

function Checklists({ p, set }: { p: Profile; set: Update }) {
  const edit = (i: number, x: Partial<Checklist>) => set({ checklists: patchAt(p.checklists, i, x) });
  return (
    <Fold title="Checklists">
      <p className="text-sm text-mute">One item per line. Start a line with ! for a must-do, or !! for a safety check that flags the close if missed. Changes apply from the next shift you start.</p>
      {p.checklists.map((c, i) => <Box key={c.id}>
        <LazyText label="Name" value={c.name} onSave={(v) => edit(i, { name: v.trim() || c.name })} />
        <div className="grid grid-cols-2 gap-3">
          <Pick label="Shift" value={c.shiftTypeId} onChange={(v) => edit(i, { shiftTypeId: v })} options={p.shiftTypes.map((t) => [t.id, t.name])} />
          <LazyText label="Due" type="time" value={c.due} onSave={(v) => { if (v) edit(i, { due: v }); }} />
          {lateDays(p).length > 0 && <LazyText label="Due on late days" type="time" value={c.dueLate ?? ''} onSave={(v) => edit(i, { dueLate: v || undefined })} hint="Blank uses the same time" />}
        </div>
        <LazyText label="Items" rows={Math.max(3, c.items.length + 1)} value={c.items.map((x) => writeItem(x)).join('\n')} onSave={(v) => edit(i, { items: readItems(c, v) })} />
        <Confirm onConfirm={() => set({ checklists: p.checklists.filter((x) => x.id !== c.id) })}>Delete checklist</Confirm>
      </Box>)}
      <button className="btn btn-quiet" onClick={() => set({ checklists: [...p.checklists, { id: newId(), name: 'New checklist', shiftTypeId: p.shiftTypes[0]?.id ?? '', due: '12:00', items: [] }] })}>Add checklist</button>
    </Fold>
  );
}

const TYPES: [SectionType, string][] = [['numbers', 'Numbers'], ['entries', 'Log entries'], ['checklists', 'Checklist results'], ['temps', 'Food safety'], ['prep', 'Prep status'], ['plates', 'Plates checked'], ['open', 'Open for the next shift'], ['text', 'A question you answer'], ['fixed', 'Fixed wording']];

function Reports({ p, set }: { p: Profile; set: Update }) {
  const edit = (i: number, x: Partial<ReportTemplate>) => set({ reports: patchAt(p.reports, i, x) });
  return (
    <Fold title="Report templates">
      <p className="text-sm text-mute">Match any report your kitchen asks for. If a template belongs to your employer, keep it here on your device and out of the code.</p>
      {p.reports.map((r, i) => {
        const sec = (j: number, x: Partial<ReportSection>) => edit(i, { sections: patchAt(r.sections, j, x) });
        return <details key={r.id} className="rounded-lg border border-line p-3"><summary className="min-h-[28px] cursor-pointer font-medium">{r.name}</summary><div className="mt-3 space-y-3">
          <LazyText label="Report name" value={r.name} onSave={(v) => edit(i, { name: v.trim() || r.name })} />
          {r.sections.map((s, j) => <Box key={s.id}>
            <LazyText label="Heading or question" value={s.title} onSave={(v) => sec(j, { title: v.trim() || s.title })} />
            <Pick label="Fill it with" value={s.type} onChange={(v) => sec(j, { type: v as SectionType, kinds: v === 'entries' ? s.kinds ?? ['waste'] : s.kinds })} options={TYPES} />
            {s.type === 'entries' && <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Kinds of entry">{KIND_ORDER.map((k: EntryKind) => { const on = s.kinds?.includes(k); return <button key={k} aria-pressed={on} className={`chip ${on ? 'chip-on' : ''}`} onClick={() => sec(j, { kinds: on ? s.kinds!.filter((x) => x !== k) : [...(s.kinds ?? []), k] })}>{KINDS[k].label}</button>; })}</div>
              <LazyText label="Show at most (blank for all)" inputMode="decimal" value={s.max?.toString() ?? ''} onSave={(v) => sec(j, { max: Math.round(Number(v)) || undefined })} />
            </>}
            {s.type === 'fixed' && <LazyText label="Wording" rows={2} value={s.fixedText ?? ''} onSave={(v) => sec(j, { fixedText: v })} />}
            <div className="flex gap-2">
              <button className="btn btn-quiet px-3" aria-label={`Move ${s.title} up`} disabled={!j} onClick={() => edit(i, { sections: move(r.sections, j, -1) })}><ArrowUp size={18} /></button>
              <button className="btn btn-quiet px-3" aria-label={`Move ${s.title} down`} disabled={j === r.sections.length - 1} onClick={() => edit(i, { sections: move(r.sections, j, 1) })}><ArrowDown size={18} /></button>
              <Confirm onConfirm={() => edit(i, { sections: r.sections.filter((x) => x.id !== s.id) })}>Remove section</Confirm>
            </div>
          </Box>)}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-quiet" onClick={() => edit(i, { sections: [...r.sections, { id: newId(), title: 'New question', type: 'text' }] })}>Add section</button>
            <button className="btn btn-quiet" onClick={() => set({ reports: [...p.reports, { ...structuredClone(r), id: newId(), name: `${r.name} copy` }] })}>Duplicate</button>
            <Confirm onConfirm={() => set({ reports: p.reports.filter((x) => x.id !== r.id) })}>Delete report</Confirm>
          </div>
        </div></details>;
      })}
      <button className="btn btn-quiet" onClick={() => set({ reports: [...p.reports, { id: newId(), name: 'New report', sections: [] }] })}>Add report</button>
    </Fold>
  );
}

function Metrics({ p, set }: { p: Profile; set: Update }) {
  const edit = (i: number, x: Partial<Metric>) => set({ metrics: patchAt(p.metrics, i, x) });
  const entered = p.metrics.filter((m) => !m.calc).map((m): [string, string] => [m.id, m.label]);
  return (
    <Fold title="Numbers and targets">
      {p.metrics.map((m, i) => <Box key={m.id}>
        <div className="grid grid-cols-2 gap-3"><LazyText label="Name" value={m.label} onSave={(v) => edit(i, { label: v.trim() || m.label })} /><LazyText label="Unit" value={m.unit} onSave={(v) => edit(i, { unit: v.trim() })} /></div>
        {m.calc && <div className="grid grid-cols-2 gap-3">
          <Pick label="Divide" value={m.calc.num} onChange={(v) => edit(i, { calc: { ...m.calc!, num: v } })} options={entered} />
          <Pick label="By" value={m.calc.den} onChange={(v) => edit(i, { calc: { ...m.calc!, den: v } })} options={entered} />
        </div>}
        <div className="grid grid-cols-2 gap-3">
          <LazyText label="Target" inputMode="decimal" value={m.target?.toString() ?? ''} onSave={(v) => edit(i, { target: v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined })} />
          <Pick label="Better is" value={m.better ?? 'higher'} onChange={(v) => edit(i, { better: v as Metric['better'] })} options={[['higher', 'Higher'], ['lower', 'Lower']]} />
        </div>
        {!m.calc && <Pick label="In a review" value={m.combine ?? (m.unit === '%' ? 'average' : 'sum')} onChange={(v) => edit(i, { combine: v as Metric['combine'] })} options={[['sum', 'Add up the shifts'], ['average', 'Average the shifts']]} />}
        <Confirm onConfirm={() => set({ metrics: p.metrics.filter((x) => x.id !== m.id && x.calc?.num !== m.id && x.calc?.den !== m.id) })}>Remove{p.metrics.some((x) => x.calc?.num === m.id || x.calc?.den === m.id) ? ', with anything calculated from it' : ''}</Confirm>
      </Box>)}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-quiet" onClick={() => set({ metrics: [...p.metrics, { id: newId(), label: 'New number', unit: '' }] })}>Add a number</button>
        <button className="btn btn-quiet" disabled={entered.length < 2} onClick={() => set({ metrics: [...p.metrics, { id: newId(), label: 'New calculation', unit: '', calc: { num: entered[0][0], den: entered[1][0], times: 1 } }] })}>Add a calculation</button>
      </div>
    </Fold>
  );
}

const ADDONS: [Addon, string, string][] = [['cycleMenu', 'Cycle menu', 'Repeating weekly menus'], ['testMeals', 'Test meals', 'Try the plate as a guest gets it'], ['events', 'Events', 'Event sheets and pack lists']];

export function Settings({ profile: p }: { profile: Profile }) {
  const kitchens = useRows('profiles');
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState('');
  const set: Update = (patch) => { void update('profiles', p.id, () => patch); };
  return (
    <Page title="Settings">
      <Card title="Kitchen" className="space-y-4">
        {kitchens.length > 1 && <Pick label="Working in" value={p.id} onChange={setActive} options={kitchens.map((k) => [k.id, k.name])} />}
        <LazyText key={`n${p.id}`} label="Name" value={p.name} onSave={(v) => set({ name: v.trim() || p.name })} />
        <LazyText key={`m${p.id}`} label="Your initials" value={p.me} onSave={(v) => set({ me: v.trim() || p.me })} />
        {adding ? <Box><NewKitchen onDone={() => setAdding(false)} /></Box> : <button className="btn btn-quiet" onClick={() => setAdding(true)}>Add another kitchen</button>}
      </Card>

      <Card title="Backup">
        <p className="mb-3 text-sm text-mute">Your data lives only on this device. Save a copy after each shift, somewhere private.</p>
        {PREVIEW ? <p className="text-sm text-warn">Backups are off in this preview.</p> : <div className="flex flex-wrap gap-2">
          <button className="btn btn-main" onClick={async () => { download(`culiflow-backup-${toDay(new Date())}.json`, await makeBackup(), 'application/json'); setMsg('Backup saved'); }}>Save backup</button>
          <label className="btn btn-quiet cursor-pointer">Restore<input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try { await restoreBackup(await f.text()); setMsg('Restored'); } catch { setMsg('That is not a Culi.Flow backup, so nothing was changed.'); }
          }} /></label>
        </div>}
        {!PREVIEW && <p className="mt-2 text-sm text-mute">Restoring replaces everything on this device.</p>}
        <p role="status" className="mt-2 min-h-5 text-sm text-good">{msg}</p>
      </Card>

      <div key={p.id} className="space-y-4">
        <Fold title="Stations, venues and waste reasons">
          <LazyText label="Stations, one per line" rows={p.stations.length + 1} value={p.stations.join('\n')} onSave={(v) => set({ stations: lines(v) })} />
          <LazyText label="Venues, one per line" rows={p.venues.length + 2} value={p.venues.join('\n')} onSave={(v) => set({ venues: lines(v) })} />
          <LazyText label="Waste reasons, one per line" rows={p.wasteReasons.length + 1} value={p.wasteReasons.join('\n')} onSave={(v) => set({ wasteReasons: lines(v) })} />
        </Fold>
        <Fold title="Shifts">
          <LazyText label="Your day starts at" type="time" value={p.dayStartsAt} onSave={(v) => { if (v) set({ dayStartsAt: v }); }} hint="Work after midnight and before this time counts toward the night before." />
          <div role="group" aria-label="Late days"><p className="mb-1.5 text-sm font-medium text-soft">Late days</p><div className="flex flex-wrap gap-2">{DAYS.map((d, i) => { const on = lateDays(p).includes(i); return <button key={d} type="button" aria-pressed={on} className={`chip ${on ? 'chip-on' : ''}`} onClick={() => set({ lateDays: on ? lateDays(p).filter((x) => x !== i) : [...lateDays(p), i] })}>{d}</button>; })}</div><p className="mt-1 text-xs text-mute">Days that run on later times, such as Friday and Saturday.</p></div>
          <Pick label="Your week starts on" value={String(p.weekStartsOn ?? 1)} onChange={(v) => set({ weekStartsOn: Number(v) })} options={DAYS.map((d, i) => [String(i), d])} />
          {p.shiftTypes.map((t, i) => <Box key={t.id}>
            <LazyText label="Name" value={t.name} onSave={(v) => set({ shiftTypes: patchAt(p.shiftTypes, i, { name: v.trim() || t.name }) })} />
            <div className="grid grid-cols-2 gap-3">
              <LazyText label="Starts" type="time" value={t.start} onSave={(v) => { if (v) set({ shiftTypes: patchAt(p.shiftTypes, i, { start: v }) }); }} />
              <LazyText label="Ends" type="time" value={t.end} onSave={(v) => { if (v) set({ shiftTypes: patchAt(p.shiftTypes, i, { end: v }) }); }} />
              {lateDays(p).length > 0 && <LazyText label="Ends on late days" type="time" value={t.endLate ?? ''} onSave={(v) => set({ shiftTypes: patchAt(p.shiftTypes, i, { endLate: v || undefined }) })} hint="Blank uses the same time" />}
            </div>
            {p.shiftTypes.length > 1 && <Confirm sure="Delete it and its checklists?" onConfirm={() => set({ shiftTypes: p.shiftTypes.filter((x) => x.id !== t.id), checklists: p.checklists.filter((c) => c.shiftTypeId !== t.id) })}>Delete shift</Confirm>}
          </Box>)}
          <button className="btn btn-quiet" onClick={() => set({ shiftTypes: [...p.shiftTypes, { id: newId(), name: 'New shift', start: '09:00', end: '17:00' }] })}>Add shift</button>
        </Fold>
        <Checklists p={p} set={set} />
        <Reports p={p} set={set} />
        <Metrics p={p} set={set} />
        <Fold title="Temperature checks">
          <p className="text-sm text-mute">Defaults are 41°F cold and 135°F hot, from the FDA Food Code. Use your local limits if they are stricter.</p>
          {p.tempPoints.map((t, i) => <Box key={t.id}>
            <LazyText label="Where" value={t.name} onSave={(v) => set({ tempPoints: patchAt(p.tempPoints, i, { name: v.trim() || t.name }) })} />
            <div className="grid grid-cols-2 gap-3">
              <Pick label="Holding" value={t.kind} onChange={(v) => set({ tempPoints: patchAt(p.tempPoints, i, v === 'cold' ? { kind: 'cold', limit: 41 } : { kind: 'hot', limit: 135 }) })} options={[['cold', 'Cold, at or below'], ['hot', 'Hot, at or above']]} />
              <LazyText label="Limit °F" inputMode="decimal" value={String(t.limit)} onSave={(v) => { if (v.trim() && Number.isFinite(Number(v))) set({ tempPoints: patchAt(p.tempPoints, i, { limit: Number(v) }) }); }} />
            </div>
            <Confirm onConfirm={() => set({ tempPoints: p.tempPoints.filter((x) => x.id !== t.id) })}>Remove</Confirm>
          </Box>)}
          <button className="btn btn-quiet" onClick={() => set({ tempPoints: [...p.tempPoints, { id: newId(), name: 'New check', kind: 'cold', limit: 41 }] })}>Add temperature check</button>
        </Fold>
        <Fold title="Add-ons">
          {ADDONS.map(([id, label, hint]) => <label key={id} className="row"><input type="checkbox" className="h-6 w-6 accent-tape" checked={p.addons.includes(id)} onChange={(e) => set({ addons: e.target.checked ? [...p.addons, id] : p.addons.filter((a) => a !== id) })} /><span>{label}<span className="block text-sm text-mute">{hint}</span></span></label>)}
        </Fold>
      </div>

      <Card title="Leaving this kitchen?">
        <p className="mb-3 text-sm text-mute">This deletes {p.name} from this device: its log, photos, reports and templates. It can't be undone.</p>
        <Confirm sure={`Tap again to delete ${p.name}`} onConfirm={() => deleteKitchen(p.id)}>Delete this kitchen</Confirm>
      </Card>
    </Page>
  );
}
