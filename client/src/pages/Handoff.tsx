import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Profile, Shift } from '../types';
import { openLines } from '../lib/reports';
import { useNow, useOpenShift, useShiftData } from '../lib/shift';
import { update } from '../lib/store';
import { Card, Confirm, Field, MicButton, Page } from '../ui/kit';
import { NeedShift } from './Log';

function CloseShift({ profile, shift }: { profile: Profile; shift: Shift }) {
  const now = useNow();
  const go = useNavigate();
  const lines = openLines(useShiftData(profile, shift), now);
  const [note, setNote] = useState('');
  return (
    <Page title="Close and hand off" sub="The next shift sees this first.">
      <Card title="What is still open">
        <ul className="list-disc space-y-1 pl-5">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
        {!lines.length && <p className="text-good">Nothing is open.</p>}
      </Card>
      <Card>
        <Field label="Anything else the next shift should know?" hint="Three lines is plenty: what worked, what didn't, what to watch.">{(id) => <textarea id={id} rows={4} className="input" value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <MicButton onText={(t) => setNote((n) => (n ? `${n}\n${t}` : t))} />
      </Card>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link to="/reports" className="btn btn-quiet flex-1">Check reports first</Link>
        <Confirm className="btn btn-main flex-1" sure="Tap again to close the shift" onConfirm={async () => {
          const at = new Date().toISOString();
          await update('shifts', shift.id, () => ({ closedAt: at, handoff: { note: note.trim(), lines, by: profile.me, at } }));
          go('/reports');
        }}>Close shift</Confirm>
      </div>
    </Page>
  );
}

export function Handoff({ profile }: { profile: Profile }) {
  const shift = useOpenShift();
  return shift ? <CloseShift profile={profile} shift={shift} /> : <Page title="Close and hand off"><NeedShift /></Page>;
}
