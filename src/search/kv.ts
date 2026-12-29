// A small store in the browser (IndexedDB) for the search index, so search is quick from the first
// key press and only what changed since last time is fetched again. Kept per person.
const DB = 'elt-search';
let opened: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  opened ??= new Promise((ok) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch { ok(null); }
  });
  return opened;
}
export async function kvGet<T>(key: string): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((ok) => {
    try {
      const r = db.transaction('kv').objectStore('kv').get(key);
      r.onsuccess = () => ok(r.result as T | undefined);
      r.onerror = () => ok(undefined);
    } catch { ok(undefined); }
  });
}
export async function kvSet(key: string, value: unknown): Promise<void> {
  const db = await open();
  if (!db) return;
  await new Promise<void>((ok) => {
    try {
      const t = db.transaction('kv', 'readwrite');
      t.objectStore('kv').put(value, key);
      t.oncomplete = () => ok();
      t.onerror = () => ok();
    } catch { ok(); }
  });
}
/** Takes several things out. */
export async function kvDrop(keys: string[]): Promise<void> {
  const db = await open();
  if (!db || !keys.length) return;
  await new Promise<void>((ok) => {
    try {
      const t = db.transaction('kv', 'readwrite');
      for (const k of keys) t.objectStore('kv').delete(k);
      t.oncomplete = () => ok();
      t.onerror = () => ok();
    } catch { ok(); }
  });
}
/** The keys that start with these letters. */
export async function kvKeys(start: string): Promise<string[]> {
  const db = await open();
  if (!db) return [];
  return new Promise((ok) => {
    try {
      const r = db.transaction('kv').objectStore('kv').getAllKeys(IDBKeyRange.bound(start, start + '\uffff'));
      r.onsuccess = () => ok(r.result.map(String));
      r.onerror = () => ok([]);
    } catch { ok([]); }
  });
}
