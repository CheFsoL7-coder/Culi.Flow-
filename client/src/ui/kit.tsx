import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Camera, Mic, X } from 'lucide-react';
import { addPhoto, getPhoto } from '../lib/store';
import { PREVIEW } from '../lib/share';

export function Page({ title, sub, action, children }: { title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 pt-5 lg:pb-12">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">{title}</h1>
          {sub && <p className="mt-0.5 text-sm text-mute">{sub}</p>}
        </div>
        {action}
      </header>
      {children}
    </div>
  );
}

export const Card = ({ id, title, right, children, className = '' }: { id?: string; title?: string; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section id={id} className={`card scroll-mt-4 ${className}`}>
    {(title || right) && <div className="mb-3 flex items-center justify-between gap-3">{title && <h2 className="font-semibold">{title}</h2>}{right}</div>}
    {children}
  </section>
);

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-soft">{label}</label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-mute">{hint}</p>}
    </div>
  );
}

type TextProps = { label: string; value: string; onChange: (v: string) => void; hint?: string; type?: string; inputMode?: 'decimal' | 'numeric'; list?: string[]; required?: boolean; placeholder?: string };
export function Text({ label, value, onChange, hint, list, ...rest }: TextProps) {
  const listId = useId();
  return (
    <Field label={label} hint={hint}>{(id) => (<>
      <input id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} list={list?.length ? listId : undefined} {...rest} />
      {!!list?.length && <datalist id={listId}>{list.map((o) => <option key={o} value={o} />)}</datalist>}
    </>)}</Field>
  );
}

/** Types freely, saves when you leave the field, so typing never floods the history. */
export function LazyText({ label, value, onSave, rows, hint, type, inputMode }: { label: string; value: string; onSave: (v: string) => void; rows?: number; hint?: string; type?: string; inputMode?: 'decimal' }) {
  const [draft, setDraft] = useState<string>();
  const props = {
    className: 'input', value: draft ?? value,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: () => { if (draft !== undefined && draft !== value) onSave(draft); setDraft(undefined); },
  };
  return <Field label={label} hint={hint}>{(id) => (rows ? <textarea id={id} rows={rows} {...props} /> : <input id={id} type={type} inputMode={inputMode} {...props} />)}</Field>;
}

export function Chips<T extends string>({ label, options, value, onChange, clearable }: { label: string; options: { value: T; label: string }[]; value?: T; onChange: (v: T | undefined) => void; clearable?: boolean }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-sm font-medium text-soft">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value} className={`chip ${value === o.value ? 'chip-on' : ''}`}
            onClick={() => onChange(clearable && value === o.value ? undefined : o.value)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

/** Asks for a second tap instead of a browser pop-up. */
export function Confirm({ children, sure = 'Tap again to confirm', onConfirm, className = 'btn btn-quiet' }: { children: ReactNode; sure?: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  return <button type="button" className={`${className} ${armed ? '!bg-bad !text-white' : ''}`} onClick={() => { if (armed) onConfirm(); setArmed(!armed); }}>{armed ? sure : children}</button>;
}

export function PhotoView({ id, alt, onRemove, className = 'h-24 w-24' }: { id: string; alt: string; onRemove?: () => void; className?: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    let made = '';
    void getPhoto(id).then((b) => { if (b && live) setUrl(made = URL.createObjectURL(b)); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [id]);
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-lg bg-raise ${className}`}>
      {url && <img src={url} alt={alt} className="h-full w-full object-cover" />}
      {onRemove && <button type="button" aria-label="Remove photo" onClick={onRemove} className="absolute right-0 top-0 grid h-11 w-11 place-items-center"><span className="rounded-full bg-black/70 p-1"><X size={16} /></span></button>}
    </div>
  );
}

export function PhotoButton({ profileId, onAdd, label = 'Add photo' }: { profileId: string; onAdd: (id: string) => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState('');
  return (
    <div>
      <button type="button" className="btn btn-quiet" onClick={() => input.current?.click()}><Camera size={18} />{state === 'busy' ? 'Saving…' : label}</button>
      <input ref={input} type="file" accept="image/*" className="hidden" aria-label={label} onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setState('busy');
        try { onAdd(await addPhoto(profileId, file)); setState(''); } catch { setState('error'); }
      }} />
      {state === 'error' && <p role="alert" className="mt-1 text-sm text-alert">That photo could not be saved. Try another one.</p>}
    </div>
  );
}

interface Recognizer { lang: string; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: () => void; start: () => void; stop: () => void }
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };

/** Shown only where the browser can turn speech into text. The keyboard's own mic works everywhere else. */
export function MicButton({ onText }: { onText: (t: string) => void }) {
  const [on, setOn] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  const Speech = (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
  useEffect(() => () => rec.current?.stop(), []);
  if (!Speech || PREVIEW) return null;
  return (
    <button type="button" aria-label={on ? 'Stop listening' : 'Speak'} aria-pressed={on} className={`btn px-3 ${on ? 'btn-main' : 'btn-quiet'}`} onClick={() => {
      if (on) { rec.current?.stop(); return; }
      const r = new Speech();
      rec.current = r;
      r.lang = navigator.language;
      r.onresult = (e) => onText(e.results[0][0].transcript);
      r.onend = r.onerror = () => setOn(false);
      setOn(true);
      r.start();
    }}><Mic size={20} /></button>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-4 text-center text-sm text-mute">{children}</p>;
