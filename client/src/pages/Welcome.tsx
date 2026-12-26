import { useState } from 'react';
import type { Sector } from '../types';
import { save, setActive } from '../lib/store';
import { newKitchen, STARTERS } from '../starters';
import { Card, Chips, Text } from '../ui/kit';

export function NewKitchen({ onDone }: { onDone?: () => void }) {
  const [sector, setSector] = useState<Sector>('restaurant');
  const [setting, setSetting] = useState('');
  const [name, setName] = useState('');
  const settings = STARTERS[sector].settings;
  const [me, setMe] = useState('');
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const p = newKitchen(sector, setting || (settings[0]?.id ?? ''), name.trim(), me.trim());
      await save('profiles', p);
      setActive(p.id);
      onDone?.();
    }}>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium text-soft">What kind of kitchen?</legend>
        {(Object.keys(STARTERS) as Sector[]).map((s) => (
          <button key={s} type="button" aria-pressed={sector === s} onClick={() => { setSector(s); setSetting(''); }}
            className={`block w-full rounded-lg border p-3 text-left ${sector === s ? 'border-tape bg-tape text-ground' : 'border-line'}`}>
            <span className="block font-semibold">{STARTERS[s].label}</span>
            <span className="text-sm opacity-80">{STARTERS[s].hint}</span>
          </button>
        ))}
      </fieldset>
      {settings.length > 0 && <Chips label="Where?" value={setting || settings[0].id} onChange={(v) => v && setSetting(v)} options={settings.map((s) => ({ value: s.id, label: s.label }))} />}
      <Text label="Kitchen name" value={name} onChange={setName} required />
      <Text label="Your initials" value={me} onChange={setMe} required hint="Signed on everything you log" />
      <button className="btn btn-main w-full">Set up this kitchen</button>
    </form>
  );
}

export function Welcome() {
  return (
    <main className="mx-auto max-w-md space-y-5 px-4 py-10">
      <div><span className="tape">Culi.Flow</span><h1 className="mt-3 text-3xl font-bold leading-tight">Log the shift once. Build every report from it.</h1></div>
      <Card><NewKitchen /></Card>
      <p className="text-sm text-mute">Everything stays on this device. You can change stations, checklists and reports later in Settings.</p>
    </main>
  );
}
