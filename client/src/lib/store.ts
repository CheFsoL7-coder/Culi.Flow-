import { openDB, type IDBPDatabase } from 'idb';
import { useSyncExternalStore } from 'react';
import type { AuditRow, Photo, Profile, TableName, Tables } from '../types';

const DB = 'culiflow-v2';
export const TABLES: TableName[] = [
  'profiles', 'shifts', 'entries', 'temps', 'cooling', 'prep', 'plates', 'testMeals', 'events', 'audit',
];
type Cache = { [K in TableName]: Tables[K][] };
const empty = () => Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Cache;

let db: IDBPDatabase;
let cache: Cache = empty();
let activeId = '';
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB);

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const ACTIVE = 'culiflow-active-kitchen';
const remember = (id: string) => { try { localStorage.setItem(ACTIVE, id); } catch { /* storage may be off */ } };
const recall = () => { try { return localStorage.getItem(ACTIVE) ?? ''; } catch { return ''; } };

async function load() {
  const next = empty();
  for (const t of TABLES) (next as Record<string, unknown[]>)[t] = await db.getAll(t);
  cache = next;
  if (!cache.profiles.some((p) => p.id === activeId)) activeId = cache.profiles[0]?.id ?? '';
  emit();
}

export async function boot() {
  db = await openDB(DB, 1, {
    upgrade(d) {
      for (const t of [...TABLES, 'photos']) d.createObjectStore(t, { keyPath: 'id' }).createIndex('by-kitchen', 'profileId');
    },
  });
  activeId = recall();
  await load();
  if (channel) channel.onmessage = () => { void load(); };
  // Ask the browser not to clear this data when space runs low.
  try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
}

export function setActive(id: string) { activeId = id; remember(id); emit(); }

export function useProfile(): Profile | undefined {
  const profiles = useSyncExternalStore(subscribe, () => cache.profiles);
  const id = useSyncExternalStore(subscribe, () => activeId);
  return profiles.find((p) => p.id === id);
}

export function useRows<K extends TableName>(table: K): Tables[K][] {
  const rows = useSyncExternalStore(subscribe, () => cache[table]);
  const id = useSyncExternalStore(subscribe, () => activeId);
  return table === 'profiles' ? rows : rows.filter((r) => r.profileId === id);
}

const changedKeys = (a: object, b: object) => {
  const before: Record<string, unknown> = {};
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)]))
    if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) before[k] = x[k] ?? null;
  return before;
};

function auditRow(table: TableName, row: { id: string; profileId: string }, action: AuditRow['action'], before?: Record<string, unknown>): AuditRow {
  const r = row as unknown as Record<string, unknown>;
  return {
    id: newId(), profileId: row.profileId, at: new Date().toISOString(),
    by: cache.profiles.find((p) => p.id === row.profileId)?.me ?? '',
    action, what: table, rowId: row.id,
    label: String(r.item ?? r.dish ?? r.point ?? r.shiftName ?? r.name ?? ''), before,
  };
}

let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job);
  queue = run.catch(() => undefined);
  return run;
}

type Saved = Exclude<TableName, 'audit'>;
export const save = <K extends Saved>(table: K, row: Tables[K]) => inOrder(() => write(table, row));

/** Changes the latest copy of a row. Writes wait their turn, so fast taps never undo each other. */
export const update = <K extends Saved>(table: K, id: string, change: (row: Tables[K]) => Partial<Tables[K]>) => inOrder(async () => {
  const row = (cache[table] as Tables[K][]).find((r) => r.id === id);
  if (row) await write(table, { ...row, ...change(row) });
});

/** Writes a row and its history entry together, so one never exists without the other. */
async function write<K extends Saved>(table: K, row: Tables[K]) {
  const old = (cache[table] as Tables[K][]).find((r) => r.id === row.id);
  const before = old && changedKeys(old, row);
  if (before && !Object.keys(before).length) return;
  const log = auditRow(table, row, old ? 'changed' : 'created', before);
  const tx = db.transaction([table, 'audit'], 'readwrite');
  await Promise.all([tx.objectStore(table).put(row), tx.objectStore('audit').put(log), tx.done]);
  const rows = cache[table] as Tables[K][];
  cache = {
    ...cache,
    [table]: old ? rows.map((r) => (r.id === row.id ? row : r)) : [...rows, row],
    audit: [...cache.audit, log],
  };
  emit();
  channel?.postMessage(1);
}

export const remove = <K extends Exclude<Saved, 'profiles'>>(table: K, id: string) => inOrder(async () => {
  const old = (cache[table] as Tables[K][]).find((r) => r.id === id);
  if (!old) return;
  const log = auditRow(table, old, 'deleted', old as unknown as Record<string, unknown>);
  const tx = db.transaction([table, 'audit'], 'readwrite');
  await Promise.all([tx.objectStore(table).delete(id), tx.objectStore('audit').put(log), tx.done]);
  cache = { ...cache, [table]: (cache[table] as Tables[K][]).filter((r) => r.id !== id), audit: [...cache.audit, log] };
  emit();
  channel?.postMessage(1);
});

/** Deletes a kitchen and everything in it, including photos and history. */
export const deleteKitchen = (profileId: string) => inOrder(async () => {
  const names = [...TABLES, 'photos'];
  const tx = db.transaction(names, 'readwrite');
  for (const t of names)
    for (const key of await tx.objectStore(t).index('by-kitchen').getAllKeys(profileId)) void tx.objectStore(t).delete(key);
  await tx.done;
  await load();
  channel?.postMessage(1);
});

// Photos stay out of memory and are read when shown.
export async function addPhoto(profileId: string, file: Blob): Promise<string> {
  const photo: Photo = { id: newId(), profileId, blob: await shrink(file) };
  await db.put('photos', photo);
  return photo.id;
}
export const getPhoto = async (id: string) => (await db.get('photos', id) as Photo | undefined)?.blob;

async function shrink(file: Blob): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not read that photo'))), 'image/jpeg', 0.82));
}

// Backup and restore
const toData = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

function fromData(url: string): Blob {
  const [head, body] = url.split(',');
  const bin = atob(body);
  return new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: head.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg' });
}

export async function makeBackup(): Promise<string> {
  const photos = await Promise.all((await db.getAll('photos') as Photo[]).map(async (p) => ({ ...p, blob: await toData(p.blob) })));
  return JSON.stringify({ app: 'culi.flow', version: 2, madeAt: new Date().toISOString(), tables: cache, photos });
}

/** Replaces everything on this device. A bad file is refused before anything is touched. */
export const restoreBackup = (json: string) => inOrder(async () => {
  const data = JSON.parse(json);
  const okRows = (v: unknown) => Array.isArray(v) && v.every((r) => r && typeof r.id === 'string' && typeof r.profileId === 'string');
  if (data?.app !== 'culi.flow' || data.version !== 2 || !TABLES.every((t) => okRows(data.tables?.[t])) || !okRows(data.photos))
    throw new Error('That is not a Culi.Flow backup file.');
  const photos = (data.photos as { id: string; profileId: string; blob: string }[]).map((p) => ({ ...p, blob: fromData(p.blob) }));
  const tx = db.transaction([...TABLES, 'photos'], 'readwrite');
  for (const t of TABLES) {
    void tx.objectStore(t).clear();
    for (const r of data.tables[t]) void tx.objectStore(t).put(r);
  }
  void tx.objectStore('photos').clear();
  for (const p of photos) void tx.objectStore('photos').put(p);
  await tx.done;
  await load();
  channel?.postMessage(1);
});
