import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Profile, Shift } from '../types';
import { showDay } from '../lib/dates';
import { buildReport, metricValue, onTarget, reportText, showMetric } from '../lib/reports';
import { copyText, PREVIEW } from '../lib/share';
import { useNow, useOpenShift, useShiftData } from '../lib/shift';
import { getPhoto, update, useRows } from '../lib/store';
import { Card, Chips, Empty, Field, LazyText, Page, PhotoView } from '../ui/kit';

function Report({ profile, shift }: { profile: Profile; shift: Shift }) {
  const now = useNow();
  const data = useShiftData(profile, shift);
  const [tid, setTid] = useState(profile.reports[0]?.id);
  const [done, setDone] = useState('');
  const t = profile.reports.find((r) => r.id === tid) ?? profile.reports[0];
  if (!t) return <Card><Empty>No reports yet. Add one in <Link to="/settings" className="underline">Settings</Link>.</Empty></Card>;
  const built = buildReport(t, data, now);
  const text = reportText(t, data, built);
  const gaps = built.filter((b) => b.missing);
  const photos = [...new Set(built.flatMap((b) => b.photoIds))];
  const answer = (key: string, a: { text?: string; none?: boolean }) => update('shifts', shift.id, (s) => ({ answers: { ...s.answers, [key]: { ...s.answers[key], ...a } } }));
  const say = (m: string) => { setDone(m); setTimeout(() => setDone(''), 3000); };
  const entered = profile.metrics.filter((m) => !m.calc);

  return (<>
    {built.some((b) => b.section.type === 'numbers') && <Card title="Numbers" className="no-print">
      <div className="grid grid-cols-2 gap-3">{entered.map((m) => (
        <LazyText key={m.id} label={`${m.label}${m.unit ? ` (${m.unit})` : ''}`} inputMode="decimal" value={shift.numbers[m.id]?.toString() ?? ''} onSave={(v) => {
          const n = Number(v.replace(/[$,\s]/g, ''));
          if (!Number.isFinite(n) || n < 0) return;
          void update('shifts', shift.id, (s) => {
            const numbers = { ...s.numbers };
            if (v.trim()) numbers[m.id] = n;
            else delete numbers[m.id];
            return { numbers };
          });
        }} />
      ))}</div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">{profile.metrics.filter((m) => m.calc).map((m) => {
        const v = metricValue(m, shift.numbers);
        const hit = v === undefined ? undefined : onTarget(m, v);
        return <div key={m.id}><dt className="text-sm text-mute">{m.label}</dt><dd className={`text-xl font-bold ${hit === true ? 'text-good' : hit === false ? 'text-warn' : ''}`}>{v === undefined ? 'Needs numbers' : showMetric(m, v)}</dd></div>;
      })}</dl>
    </Card>}

    <div className="no-print"><Chips label="Report" value={t.id} onChange={(v) => v && setTid(v)} options={profile.reports.map((r) => ({ value: r.id, label: r.name }))} /></div>

    {gaps.length > 0 && <Card title={`${gaps.length} section${gaps.length > 1 ? 's' : ''} still blank`} className="no-print">
      <p className="text-sm text-mute">Nothing is filled in for you. Add it, or confirm there was none.</p>
      <ul className="mt-2">{gaps.map((g) => (
        <li key={g.key} className="row"><span className="flex-1"><span className="font-medium">{g.section.title}</span><span className="block text-sm text-mute">{g.missing}</span></span>
          {g.canBeNone && <button className="btn btn-quiet" onClick={() => answer(g.key, { none: true })}>None</button>}</li>
      ))}</ul>
    </Card>}

    {built.filter((b) => b.section.type === 'text').map((b) => (
      <Card key={b.key} className="no-print"><LazyText label={b.section.title} rows={3} value={shift.answers[b.key]?.text ?? ''} onSave={(v) => answer(b.key, { text: v, none: false })} /></Card>
    ))}

    <Card title="Preview" className="no-print">
      <pre data-testid="report" className="whitespace-pre-wrap font-sans text-[15px] leading-relaxed text-soft">{text}</pre>
      {photos.length > 0 && <div className="mt-3 flex gap-2 overflow-x-auto">{photos.map((p) => <PhotoView key={p} id={p} alt="Report photo" />)}</div>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-main" onClick={async () => say(await copyText(text) ? 'Copied' : 'Copy was blocked. Select the text above instead.')}>Copy report</button>
        {!PREVIEW && 'share' in navigator && <button className="btn btn-quiet" onClick={async () => {
          const files = (await Promise.all(photos.map(getPhoto))).flatMap((b, i) => (b ? [new File([b], `photo-${i + 1}.jpg`, { type: 'image/jpeg' })] : []));
          const all = { title: t.name, text, files };
          try { await navigator.share(files.length && navigator.canShare?.(all) ? all : { title: t.name, text }); } catch { /* closed */ }
        }}>Share{photos.length ? ' with photos' : ''}</button>}
        {!PREVIEW && <button className="btn btn-quiet" onClick={() => window.print()}>Print or save PDF</button>}
      </div>
      <p role="status" className="mt-2 min-h-5 text-sm text-good">{done}</p>
    </Card>
    <div className="print-only">{text}</div>
  </>);
}

export function Reports({ profile }: { profile: Profile }) {
  const open = useOpenShift();
  const shifts = useRows('shifts').sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const [id, setId] = useState<string>();
  const shift = shifts.find((s) => s.id === id) ?? open ?? shifts[0];
  return (
    <Page title="Reports">
      {!shift && <Card><Empty>Reports fill in once you start a shift.</Empty></Card>}
      {shift && <>
        {shifts.length > 1 && <div className="no-print"><Field label="Shift">{(fid) => <select id={fid} className="input" value={shift.id} onChange={(e) => setId(e.target.value)}>{shifts.slice(0, 90).map((s) => <option key={s.id} value={s.id}>{showDay(s.date)}, {s.shiftName}{s.closedAt ? '' : ' (open)'}</option>)}</select>}</Field></div>}
        <Report key={shift.id} profile={profile} shift={shift} />
      </>}
    </Page>
  );
}
