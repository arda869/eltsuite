import type { Project } from '../lib/mix';
import type { TrackRef } from './trackStore';
import type { Way } from '../lib/listeningWays';
import type { Away } from './away';

// An unsaved recording, kept in this browser until it is saved, discarded or started again, or for 30 days.
// It has a database of its own beside the search one (src/search/kv.ts). Nothing here is sent anywhere.
//
// A draft belongs to one teacher and one recording (its media id, or “new”). It is keyed by the recording,
// never by the editor's address. Two tabs can each have a new recording open, so each draft also has an id
// of its own, and an open editor holds a lock on it: a draft that is being worked on is never offered.
// Each raw sound is written once, beside the draft, as 16-bit samples.

export type Draft = { id: string; uid: string; rec: string; at: number; title: string; project: Project; sounds: { id: string; name: string; len: number }[]; refs: TrackRef[]; rate: number; going?: Going; /** Its editor was closed: it goes to My Files by itself. */ away?: Away };
// A finished recording on its way up (rec “going”, id its media id): where it goes, so it goes up next time if the tab closes.
// make: the listening or song it came from, which is done with once it is up.
export type Going = { classId: string; folder: string; archiveId: string; way?: Way; make?: { kind: string; id: string } };
// A voice that is recorded but not sent yet (keptTakes.tsx), in the same place and for as long.
export type KeptTake = { id: string; uid: string; where: string; at: number; name: string; blob: Blob; round?: number; start?: number; duration?: number; from?: number; more?: Blob /* a voice note: what was being said when the page closed, after `blob` */ };
// A listening or a song being made with AI (make/), in the same place and for as long: its words and choices, and beside
// it each sound that was paid for, written once under what it was made from.
export type KeptMake = { id: string; uid: string; kind: string; at: number; title: string; state: unknown };
export type KeptSound = Blob | { samples: Float32Array; rate: number; transcript: string };
export type DraftWork = Pick<Draft, 'title' | 'project' | 'refs' | 'rate' | 'going' | 'away'> & { sources: Record<string, Float32Array>; names: Record<string, string> };

// Where drafts are kept: the browser's own database, or a stand-in for tests. A write that is refused throws.
export type DraftBox = {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
  del(keys: string[]): Promise<void>;
  keys(): Promise<string[]>;
};

export const KEEP_DAYS = 30;
const D = 'draft|', S = 'sound|', V = 'take|', M = 'make|', P = 'paid|';
const part = (s: string) => encodeURIComponent(s);
const draftKey = (uid: string, rec: string, id: string) => D + [uid, rec, id].map(part).join('|');
const soundKey = (uid: string, rec: string, id: string, src: string) => S + [uid, rec, id, src].map(part).join('|');

const takeKey = (t: Pick<KeptTake, 'uid' | 'where' | 'id'>) => V + [t.uid, t.where, t.id].map(part).join('|');

const makeKey = (m: Pick<KeptMake, 'uid' | 'kind' | 'id'>) => M + [m.uid, m.kind, m.id].map(part).join('|');
const paidKey = (uid: string, id: string, what: string) => P + [uid, id, what].map(part).join('|');

const to16 = (x: Float32Array) => {
  const out = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) { const v = Math.max(-1, Math.min(1, x[i])); out[i] = Math.round(v * 0x7fff); }
  return out;
};
const from16 = (x: Int16Array) => {
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] / 0x7fff;
  return out;
};

export function draftStore(box: DraftBox) {
  const written = new Set<string>(); // sounds already kept, by key
  const mine = async (uid: string, rec: string) => {
    const from = D + part(uid) + '|' + part(rec) + '|';
    const found = await Promise.all((await box.keys()).filter((k) => k.startsWith(from)).map((k) => box.get(k)));
    return (found.filter(Boolean) as Draft[]).sort((a, b) => b.at - a.at);
  };
  const remove = async (d: Pick<Draft, 'uid' | 'rec' | 'id'>) => {
    const sounds = soundKey(d.uid, d.rec, d.id, '');
    const gone = (await box.keys()).filter((k) => k === draftKey(d.uid, d.rec, d.id) || k.startsWith(sounds));
    await box.del(gone);
    gone.forEach((k) => written.delete(k));
  };
  const dropMake = async (m: Pick<KeptMake, 'uid' | 'kind' | 'id'>) => {
    const sounds = paidKey(m.uid, m.id, '');
    await box.del((await box.keys()).filter((k) => k === makeKey(m) || k.startsWith(sounds)));
  };
  return {
    keepMake: (m: KeptMake) => box.put(makeKey(m), m),
    dropMake,
    // This teacher's unfinished listenings, or songs, newest first.
    async makes(uid: string, kind: string): Promise<KeptMake[]> {
      const from = M + part(uid) + '|' + part(kind) + '|';
      const found = await Promise.all((await box.keys()).filter((k) => k.startsWith(from)).map((k) => box.get(k)));
      return (found.filter(Boolean) as KeptMake[]).sort((a, b) => b.at - a.at);
    },
    keepPaid: (uid: string, id: string, what: string, x: KeptSound) => box.put(paidKey(uid, id, what), x instanceof Blob ? x : { ...x, samples: to16(x.samples) }),
    async paid(uid: string, id: string): Promise<Map<string, KeptSound>> {
      const from = paidKey(uid, id, ''), out = new Map<string, KeptSound>();
      for (const k of (await box.keys()).filter((x) => x.startsWith(from))) {
        const x = await box.get(k) as Blob | { samples: Int16Array; rate: number; transcript: string } | undefined;
        if (x) out.set(decodeURIComponent(k.slice(from.length)), x instanceof Blob ? x : { ...x, samples: from16(x.samples) });
      }
      return out;
    },
    async save(d: Pick<Draft, 'uid' | 'rec' | 'id'>, w: DraftWork, now = Date.now()) {
      // Silence is made again when the draft is opened.
      const used = [...new Set(w.project.tracks.flatMap((t) => t.clips.map((c) => c.src)))].filter((s) => s !== 'silence' && w.sources[s]);
      for (const s of used) {
        const k = soundKey(d.uid, d.rec, d.id, s);
        if (written.has(k)) continue;
        await box.put(k, to16(w.sources[s]));
        written.add(k);
      }
      const out: Draft = { id: d.id, uid: d.uid, rec: d.rec, at: now, title: w.title, project: w.project, refs: w.refs, rate: w.rate, ...(w.going ? { going: w.going } : {}), ...(w.away ? { away: w.away } : {}), sounds: used.map((s) => ({ id: s, name: w.names[s] || 'Track', len: w.sources[s].length })) };
      await box.put(draftKey(d.uid, d.rec, d.id), out);
    },
    // This teacher's drafts of this recording, newest first.
    list: mine,
    // Every raw sound, or null when one of them is gone (cleared by the browser): then there is nothing to carry on with.
    async open(d: Draft): Promise<{ sources: Record<string, Float32Array>; names: Record<string, string> } | null> {
      const sources: Record<string, Float32Array> = {}, names: Record<string, string> = {};
      for (const s of d.sounds) {
        const x = await box.get(soundKey(d.uid, d.rec, d.id, s.id));
        if (!(x instanceof Int16Array) || x.length !== s.len) return null;
        sources[s.id] = from16(x);
        names[s.id] = s.name;
        written.add(soundKey(d.uid, d.rec, d.id, s.id));
      }
      return { sources, names };
    },
    remove,
    // It can’t go by itself after all: opening its recording offers it.
    stay: ({ away: _, ...d }: Draft) => box.put(draftKey(d.uid, d.rec, d.id), d),
    // Whatever this teacher left to go by itself.
    async away(uid: string): Promise<Draft[]> {
      const found = await Promise.all((await box.keys()).filter((k) => k.startsWith(D + part(uid) + '|')).map((k) => box.get(k)));
      return (found.filter(Boolean) as Draft[]).filter((d) => d.away);
    },
    keepTake: (t: KeptTake) => box.put(takeKey(t), t),
    dropTake: (t: Pick<KeptTake, 'uid' | 'where' | 'id'>) => box.del([takeKey(t)]),
    // This teacher's voices for one session or video, oldest first.
    async takes(uid: string, where: string): Promise<KeptTake[]> {
      const from = V + part(uid) + '|' + part(where) + '|';
      const found = await Promise.all((await box.keys()).filter((k) => k.startsWith(from)).map((k) => box.get(k)));
      return (found.filter(Boolean) as KeptTake[]).sort((a, b) => a.at - b.at);
    },
    // Where this person has voices that were not sent: the places only.
    async placesOfTakes(uid: string): Promise<string[]> {
      const from = V + part(uid) + '|';
      return (await box.keys()).filter((k) => k.startsWith(from)).map((k) => decodeURIComponent(k.slice(from.length).split('|')[0]));
    },
    // Drafts nobody has come back to go after 30 days, whoever they belong to.
    async sweep(now = Date.now()) {
      const all = await box.keys();
      const drafts = (await Promise.all(all.filter((k) => k.startsWith(D)).map((k) => box.get(k)))).filter(Boolean) as Draft[];
      for (const d of drafts) if (now - d.at > KEEP_DAYS * 864e5) await remove(d);
      let takes = 0;
      for (const k of all.filter((x) => x.startsWith(V))) {
        const t = (await box.get(k)) as KeptTake | undefined;
        if (!t || now - t.at > KEEP_DAYS * 864e5) await box.del([k]);
        else takes++;
      }
      for (const k of all.filter((x) => x.startsWith(M))) {
        const m = (await box.get(k)) as KeptMake | undefined;
        if (!m || now - m.at > KEEP_DAYS * 864e5) await (m ? dropMake(m) : box.del([k]));
        else takes++;
      }
      return takes + drafts.filter((d) => now - d.at <= KEEP_DAYS * 864e5).length;
    },
  };
}

// ------------------------------------------------------------------ the browser's own database

const DB = 'elt-drafts';
let opened: Promise<IDBDatabase> | null = null;
const db = () => (opened ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
  r.onblocked = () => no(new Error('blocked'));
}).catch((e) => { opened = null; throw e; }));
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const t = (await db()).transaction('kv', mode);
  return new Promise((ok, no) => {
    const r = f(t.objectStore('kv'));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(t.error ?? new Error('refused'));
  });
}
const browserBox: DraftBox = {
  get: (k) => run('readonly', (s) => s.get(k)),
  put: async (k, v) => void (await run('readwrite', (s) => s.put(v, k))),
  del: async (keys) => void (await run('readwrite', (s) => { keys.forEach((k) => s.delete(k)); })),
  keys: async () => ((await run('readonly', (s) => s.getAllKeys())) ?? []).map(String),
};
export const drafts = draftStore(browserBox);

// The flag says there may be a draft, so the app only opens the database when there is something to look at.
const FLAG = 'll.recordingDrafts';
export const flagDrafts = (on: boolean) => { try { if (on) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch { /* fine */ } };
export const mayHaveDrafts = () => { try { return !!localStorage.getItem(FLAG); } catch { return false; } };
export async function sweepDrafts() {
  try { flagDrafts((await drafts.sweep()) > 0); } catch { /* no database here */ }
}

// While an editor has a draft, no other tab offers it. The lock goes by itself when the tab closes.
const lockName = (d: Pick<Draft, 'uid' | 'rec' | 'id'>) => 'elt-draft|' + draftKey(d.uid, d.rec, d.id);
export const holdDraft = (d: Pick<Draft, 'uid' | 'rec' | 'id'>) => hold(lockName(d));
/** The same, but only if no other tab has it: null when one does. Two tabs that open together never send it twice. */
export const takeDraft = (d: Pick<Draft, 'uid' | 'rec' | 'id'>) => new Promise<(() => void) | null>((ok) => {
  if (!navigator.locks) return ok(() => {});
  navigator.locks.request(lockName(d), { ifAvailable: true }, (lock) => (lock ? new Promise<void>((free) => ok(free)) : ok(null))).catch(() => ok(null));
});
export const holdMake = (m: Pick<KeptMake, 'uid' | 'kind' | 'id'>) => hold('elt-' + makeKey(m));
export async function freeMakes(uid: string, kind: string): Promise<KeptMake[]> {
  const all = await drafts.makes(uid, kind);
  if (!all.length || !navigator.locks) return all;
  const held = new Set((await navigator.locks.query()).held?.map((l) => l.name));
  return all.filter((m) => !held.has('elt-' + makeKey(m)));
}
// A voice note somebody is recording in another tab isn't offered here.
const takeLock = (t: Pick<KeptTake, 'uid' | 'where' | 'id'>) => 'elt-' + takeKey(t);
export const holdTake = (t: Pick<KeptTake, 'uid' | 'where' | 'id'>) => hold(takeLock(t));
export async function freeTakes(uid: string, where: string): Promise<KeptTake[]> {
  const all = await drafts.takes(uid, where);
  if (!all.length || !navigator.locks) return all;
  const held = new Set((await navigator.locks.query()).held?.map((l) => l.name));
  return all.filter((t) => !held.has(takeLock(t)));
}
function hold(name: string): () => void {
  let freed = false, free = () => {};
  if (navigator.locks) void navigator.locks.request(name, () => freed ? undefined : new Promise<void>((ok) => { free = ok; })).catch(() => {});
  return () => { freed = true; free(); };
}
export const freeDrafts = async (uid: string, rec: string) => onlyFree(await drafts.list(uid, rec));
export async function onlyFree(all: Draft[]): Promise<Draft[]> {
  if (!all.length || !navigator.locks) return all;
  const held = new Set((await navigator.locks.query()).held?.map((l) => l.name));
  return all.filter((d) => !held.has(lockName(d)));
}

// ------------------------------------------------------------------ words

const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
export function whenKept(at: number, now = Date.now()): string {
  const time = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((day(now) - day(at)) / 864e5);
  if (days <= 0) return `today at ${time}`;
  if (days === 1) return `yesterday at ${time}`;
  return `on ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })} at ${time}`;
}
