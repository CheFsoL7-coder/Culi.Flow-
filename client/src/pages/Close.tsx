import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Profile, Shift } from '../types';
import { showDay, showTime } from '../lib/dates';
import { buildReport, metricValue, onTarget, openLines, reportText, showMetric } from '../lib/reports';
import { shiftFacts } from '../lib/review';
import { copyText, PREVIEW } from '../lib/share';
import { useNow, useOpenShift, useShiftData } from '../lib/shift';
import { getPhoto, update, useRows } from '../lib/store';
import { Card, Chips, Confirm, Empty, Field, LazyText, MicButton, Page, PhotoView } from '../ui/kit';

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

function CloseCard({ profile, shift }: { profile: Profile; shift: Shift }) {
  const now = useNow();
  const lines = openLines(useShiftData(profile, shift), now);
  const [note, setNote] = useState('');
  const { safetyMisses } = shiftFacts(profile, shift);
  return (
    <Card title="Hand off and close" className="no-print space-y-4">
      {safetyMisses > 0 && <p role="alert" className="text-alert">{safetyMisses} safety check{safetyMisses > 1 ? 's' : ''} not done. Do {safetyMisses > 1 ? 'them' : 'it'} now, or the close will be flagged.</p>}
      <ul className="list-disc space-y-1 pl-5 text-soft">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {!lines.length && <p className="text-good">Nothing is open.</p>}
      <Field label="Anything else the next shift should know?" hint="Three lines is plenty: what worked, what didn't, what to watch.">{(id) => <textarea id={id} rows={3} className="input" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      <div className="flex gap-2">
        <MicButton onText={(t) => setNote((n) => (n ? `${n}\n${t}` : t))} />
        <Confirm className="btn btn-main flex-1" sure={safetyMisses ? 'Tap again to close with a safety miss' : 'Tap again to close the shift'} onConfirm={() => {
          const at = new Date().toISOString();
          void update('shifts', shift.id, () => ({ closedAt: at, handoff: { note: note.trim(), lines, by: profile.me, at } }));
        }}>Close shift</Confirm>
      </div>
    </Card>
  );
}

export function Close({ profile }: { profile: Profile }) {
  const { id } = useParams();
  const open = useOpenShift();
  const shifts = [...useRows('shifts')].sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const shift = id ? shifts.find((s) => s.id === id) : open ?? shifts[0];
  if (!shift) return <Page title="Close"><Card><Empty>Start a shift on Now, and its numbers and reports build up here.</Empty></Card></Page>;
  return (
    <Page title={shift.closedAt ? 'Closed shift' : 'Close'} sub={`${shift.eventName ? `${shift.eventName} · ` : ''}${shift.shiftName}, ${showDay(shift.date)}${shift.closedAt ? ` · closed ${showTime(shift.closedAt)}` : ''}`}>
      <Report key={shift.id} profile={profile} shift={shift} />
      {!shift.closedAt && <CloseCard key={`c${shift.id}`} profile={profile} shift={shift} />}
    </Page>
  );
}
