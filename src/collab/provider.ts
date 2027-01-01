import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, modifyAwarenessUpdate, removeAwarenessStates } from 'y-protocols/awareness';
import { get, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, onValue, push, ref, remove, runTransaction, serverTimestamp, set, update, type DatabaseReference } from 'firebase/database';
import { rtdb } from '../lib/firebase';
import { collabRef } from './place';
import { serverNow, watchServerTime } from '../lib/serverTime';
import { draftPlace, draftsOf, keepRefused, keptChanged, notIn, wordsIn } from './refused';
import { saveSuggestions } from './saveSuggestions';

// Live shared documents: a Yjs document kept in the Realtime Database. Every change is a small
// update appended to a list; a client that finds the list long folds it into one snapshot.
// Who is in the document, and where their cursor is, travels the same way (awareness).

export const b64 = (u: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export { collabRef };

/** closed: this person can't open the document any more. */
export type SaveStatus = 'saved' | 'pending' | 'error' | 'refused' | 'closed';
/** The database said no, rather than not answering. */
export const wasDenied = (e: unknown) => /permission.?denied/i.test(`${(e as { code?: string } | null)?.code ?? ''} ${(e as Error | null)?.message ?? ''}`);
/** Whether this person can read the document now. Without a connection there is no answer, and it throws. */
export const canRead = (key: string) => get(collabRef(key, 'init')).then(() => true, (e) => { if (wasDenied(e)) return false; throw e; });
/** Listens to a part of a document. Access can arrive a moment after the page opens, so when it is refused it asks again. */
export function listen(key: string, sub: string, f: (v: unknown) => void) {
  let off = () => {}, timer = 0, done = false;
  const on = () => { off = onValue(collabRef(key, sub), (s) => f(s.val()), () => { if (!done) timer = window.setTimeout(on, 3000); }); };
  on();
  return () => { done = true; window.clearTimeout(timer); off(); };
}

// Changes this page has sent and not heard about. The database shows them to the page at once, before it has taken them, and
// takes them away again when it refuses: somebody who may only look by then would see words that are nowhere else.
const sending = new Map<string, Promise<boolean>>();

/** How long somebody who has stopped saying they are here still counts: a window in the background says so once a minute. */
const GONE_MS = 90_000;
/** Who a cursor belongs to. */
function whose(update: Uint8Array) {
  let uid = '';
  modifyAwarenessUpdate(update, (s: { user?: { uid?: string } } | null) => { uid ||= s?.user?.uid ?? ''; return s; });
  return uid;
}

export class RtdbProvider {
  doc: Y.Doc;
  awareness: Awareness;
  synced = false;
  saveStatus: SaveStatus = 'saved';
  private saveListeners = new Set<(status: SaveStatus) => void>();
  /** Makes suggestions again of what this person wrote, on the text as it is now (onlySuggestions.ts), and gives their change. */
  mend: ((base: Y.Doc) => Uint8Array) | null = null;
  private tries = 0;
  /** How often in a row the database has said no, and how often a change left from before may still be refused while access arrives. */
  private denials = 0;
  private patience = 0;
  private key: string;
  private uid: string;
  private writable: boolean;
  private offs: (() => void)[] = [];
  private seen = new Set<string>();
  private pending: Uint8Array[] = [];
  private timer = 0;
  private startTimer = 0;
  private writing = false;
  private mending = false;
  private inFlight: Uint8Array | null = null;
  private onSynced: ((p: RtdbProvider) => void)[] = [];
  private awRef: DatabaseReference;
  private dead = false;
  /** Where this tab keeps what isn’t saved, and what it last put there. Two tabs never write in the same place. */
  private draft: { key: string; now: string } | null = null;
  private found = new Map<string, string>();
  /** What was left on the device, until it is in the text on this page. */
  private left: Uint8Array[] = [];

  // folds: may fold the list of changes into a snapshot. In a class notebook only a teacher's screen does.
  // suggests: can only suggest, so changes go through the server's check, one lot at a time, about a second after they are made.
  constructor(key: string, doc: Y.Doc, uid: string, writable = true, private folds = true, private suggests = false) {
    this.key = key;
    this.doc = doc;
    this.uid = uid;
    this.writable = writable;
    this.awareness = new Awareness(doc);
    this.awRef = collabRef(key, `aw/${doc.clientID}`);
    if (this.writable) {
      try {
        // What was not saved last time, from every tab it was written in.
        for (const { at, text } of draftsOf(key, uid)) try { const u = unb64(text); this.pending.push(u); this.left.push(u); this.found.set(at, text); } catch { /* not ours to read: it stays */ }
      } catch { /* Keep edits in memory if device storage is unavailable. */ }
    }
    if (this.pending.length) { this.saveStatus = 'pending'; this.patience = 3; }
    doc.on('update', this.onUpdate);
    if (this.writable) {
      window.addEventListener('pagehide', this.flush);
      window.addEventListener('online', this.flush);
    }
    this.awareness.on('update', this.onAwareness);
    window.addEventListener('pagehide', this.leave);
    window.addEventListener('pageshow', this.comeBack);
    this.connect();
  }

  watchSave(listener: (status: SaveStatus) => void) {
    this.saveListeners.add(listener);
    listener(this.saveStatus);
    return () => { this.saveListeners.delete(listener); };
  }
  private setSaveStatus(status: SaveStatus) {
    this.saveStatus = status;
    this.saveListeners.forEach(listener => listener(status));
  }
  retrySave() { if (this.writable) this.flush(); }
  private persist() {
    try {
      const unsaved = [...(this.inFlight ? [this.inFlight] : []), ...this.pending], base = draftPlace(this.key, this.uid);
      const kept = this.draft && localStorage.getItem(this.draft.key) === this.draft.now ? this.draft : null;
      // This page has closed, and what it kept has been taken over by the one that opened the document next.
      if (this.dead && this.draft && !kept) return;
      if (unsaved.length) {
        const key = kept?.key ?? (localStorage.getItem(base) === null ? base : `${base}:${this.doc.clientID}`), now = b64(Y.mergeUpdates(unsaved));
        localStorage.setItem(key, now);
        this.draft = { key, now };
        this.tidy(key);
        return;
      }
      if (kept) localStorage.removeItem(kept.key);
      this.draft = null;
      this.tidy('');
    } catch { /* Keep the in-memory queue. */ } finally { if (this.dead) keptChanged(); }
  }
  /** What was found on the device is in this page's own copy now, or saved. Another tab may have written more since: what is there now is its own. */
  private tidy(mine: string) {
    this.found.forEach((was, k) => { if (k !== mine && localStorage.getItem(k) === was) localStorage.removeItem(k); });
    this.found.clear();
  }
  private connect() {
    void this.start().catch((e) => {
      console.error('collab sync', e);
      // A document just shared can take a few seconds to open.
      if (wasDenied(e) && ++this.denials >= 8) this.closed();
      if (!this.dead) this.startTimer = window.setTimeout(() => this.connect(), 2000);
    });
  }

  private closed() { if (!this.dead && !this.key.startsWith('notebookPages/')) this.setSaveStatus('closed'); }
  /** A change was refused, or the changes stopped coming: is the document still theirs to open? */
  private look() { void canRead(this.key).then((yes) => { if (!yes) this.closed(); }, () => {}); }

  whenSynced(f: (p: RtdbProvider) => void) {
    if (this.synced) f(this);
    else this.onSynced.push(f);
  }

  private async start() {
    // The changes first, then the snapshot: if someone folds the changes into it in between, they are in both, never in neither.
    // Both are asked for at once, so that the page waits one trip and not two. That holds only for a snapshot that is still
    // the one there after the changes came: its time is looked at then, and one folded in between is put in as well.
    const folded = collabRef(this.key, 'snap'), first = get(folded).then((s) => s, () => null);
    const list = await get(collabRef(this.key, 'u')), early = await first;
    if (this.dead) return;
    let snap = early ?? await get(folded);
    type Folded = { s?: string; at?: number } | null;
    const time = early ? get(collabRef(this.key, 'snap/at')).then((t) => (t.val() as number | null) ?? null) : null, newer = async () => ((await time) !== ((early?.val() as Folded)?.at ?? null) ? get(folded) : null);
    // Nothing in either: a new document, or one folded this very moment. It isn't called empty before that is known.
    if (time && !snap.val() && !list.val()) snap = (await newer()) ?? snap;
    else if (time) void newer().then((s) => { const now = s?.val() as Folded; if (now?.s && !this.dead) Y.applyUpdate(this.doc, unb64(now.s), this); }, () => {});
    if (this.dead) return;
    Y.transact(
      this.doc,
      () => {
        const s = snap?.val() as { s?: string } | null;
        if (s?.s) Y.applyUpdate(this.doc, unb64(s.s), this);
        const all = (list?.val() ?? {}) as Record<string, { u: string }>;
        for (const [k, v] of Object.entries(all)) {
          this.seen.add(k);
          this.take(k, v);
        }
        // They may have been sent already, before this: the page has them all the same.
        for (const update of this.left.splice(0)) Y.applyUpdate(this.doc, update, this);
      },
      this,
    );
    this.synced = true;
    this.denials = 0;
    if (this.pending.length) this.timer = window.setTimeout(this.flush, 0);
    this.onSynced.splice(0).forEach((f) => f(this));
    // New changes from everyone else.
    this.offs.push(
      onChildAdded(collabRef(this.key, 'u'), (c) => {
        if (!c.key || this.seen.has(c.key)) return;
        this.seen.add(c.key);
        const v = c.val() as { u?: string; by?: string; c?: number };
        if (v?.c !== this.doc.clientID) this.take(c.key, v);
      }, () => { if (!this.dead) window.setTimeout(() => this.look(), 1000); }),
    );
    // Fold a long list into one snapshot, keeping only what was read.
    if (this.writable && this.folds && this.seen.size > 250) void this.compact();
    // Who is here.
    watchServerTime();
    const aw = collabRef(this.key, 'aw');
    const apply = (c: { key: string | null; val: () => unknown }) => {
      const v = c.val() as { a?: string; at?: number } | null;
      if (!c.key || Number(c.key) === this.doc.clientID || !v?.a) return;
      // Somebody who is here says so every fifteen seconds. What a closed window left behind is nobody.
      if (typeof v.at === 'number' && serverNow() - v.at > GONE_MS) return;
      const a = unb64(v.a);
      // This person's own other window, or the page before it was loaded again: they never see themselves as somebody else.
      if (whose(a) !== this.uid) applyAwarenessUpdate(this.awareness, a, this);
    };
    this.offs.push(onChildAdded(aw, apply), onChildChanged(aw, apply), onChildRemoved(aw, (c) => c.key && removeAwarenessStates(this.awareness, [Number(c.key)], this)));
    // Each time there is a connection, or the next time it is lost they would stay here for good.
    this.offs.push(onValue(ref(rtdb, '.info/connected'), (s) => { if (s.val()) { onDisconnect(this.awRef).remove().catch(() => {}); this.sayHere(); } }));
  }

  /** A change from the list goes into the text; one still on its way from this page, once the database has taken it. */
  private take(k: string, v: { u?: string } | null) {
    const add = () => { if (v?.u) Y.applyUpdate(this.doc, unb64(v.u), this); }, sent = sending.get(k);
    if (sent) void sent.then((yes) => { if (yes && !this.dead) add(); }); else add();
  }

  private onUpdate = (u: Uint8Array, origin: unknown) => {
    if (origin === this || this.dead || !this.writable || this.mending) return;
    this.pending.push(u);
    this.persist();
    if (this.saveStatus === 'refused') return;
    this.setSaveStatus('pending');
    if (this.suggests) { this.timer ||= window.setTimeout(this.flush, 1000); return; }
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(this.flush, 120); // typing sends a few updates a second, not one per key
  };

  private flush = () => {
    if (!this.writable || !this.pending.length || this.writing || this.saveStatus === 'refused') return;
    if (this.suggests) return void this.send();
    this.writing = true;
    const u = this.pending.length === 1 ? this.pending[0] : Y.mergeUpdates(this.pending);
    this.pending = [];
    this.inFlight = u;
    this.persist();
    const r = push(collabRef(this.key, 'u'));
    if (r.key) this.seen.add(r.key);
    // Noted before it goes: the page hears of its own change while it is being sent.
    const k = r.key ?? '';
    let heard = (_: boolean) => {};
    sending.set(k, new Promise((f) => { heard = f; }));
    const sent = set(r, { u: b64(u), by: this.uid, c: this.doc.clientID, at: serverTimestamp() });
    void sent.then(() => true, () => false).then((yes) => { sending.delete(k); heard(yes); });
    sent.then(() => {
      this.inFlight = null;
      this.writing = false;
      this.denials = 0;
      this.persist();
      this.setSaveStatus(this.pending.length ? 'pending' : 'saved');
      if (this.pending.length) this.timer = window.setTimeout(this.flush, 0);
    }).catch((e) => {
      console.error('collab', e);
      if (r.key) this.seen.delete(r.key);
      this.pending.unshift(u);
      this.inFlight = null;
      this.writing = false;
      this.persist();
      this.setSaveStatus('error');
      if (wasDenied(e) && ++this.denials % 5 === 2) this.look();
      if (!this.dead) this.timer = window.setTimeout(this.flush, 2000);
    });
  };

  private async send() {
    // Before the first text is here there is nothing to check a change against, or to put it right with.
    if (!this.synced) return;
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.writing = true;
    let u = this.pending.length === 1 ? this.pending[0] : Y.mergeUpdates(this.pending), wait = 0;
    this.pending = [];
    this.inFlight = u;
    this.persist();
    try {
      let verdict = await saveSuggestions(this.key, b64(u), this.doc.clientID);
      if (verdict === 'refused' && this.mend && !this.dead) {
        // Somebody wrote in the same place at the same moment: the text as it is now, and this person's words on it.
        const now = await readState(this.key, true), base = new Y.Doc();
        if (now && !this.dead) {
          Y.applyUpdate(base, now);
          Y.applyUpdate(this.doc, now, this);
          const words = wordsIn(this.doc, u);
          this.mending = true;
          try { u = this.mend(base); } finally { this.mending = false; }
          // Words in something a suggestion can't hold, such as a new table.
          keepRefused(this.key, this.uid, notIn(this.doc, words));
          this.pending = [];
          this.inFlight = u;
          this.persist();
          verdict = await saveSuggestions(this.key, b64(u), this.doc.clientID);
        }
        base.destroy();
      }
      if (verdict === 'refused' && this.patience > 0 && !this.dead) { this.patience--; verdict = 'again'; }
      if (verdict === 'refused') {
        // Nothing more is sent from here. The words stay on this device until the person has them (refused.ts).
        this.pending.unshift(u);
        this.inFlight = null;
        this.writing = false;
        if (this.dead) return this.persist(); // it is tried again, and put right, the next time the document is opened
        keepRefused(this.key, this.uid, wordsIn(this.doc, Y.mergeUpdates(this.pending)));
        this.pending = [];
        this.persist();
        return this.setSaveStatus('refused');
      }
      if (verdict === 'ok') { this.tries = 0; this.patience = 0; this.inFlight = null; } else throw new Error('Not now');
    } catch (e) {
      console.error('collab', e);
      this.pending.unshift(u);
      this.inFlight = null;
      wait = Math.min(30_000, 2000 * 2 ** this.tries++);
    }
    this.writing = false;
    this.persist();
    this.setSaveStatus(wait ? (navigator.onLine === false ? 'pending' : 'error') : this.pending.length ? 'pending' : 'saved');
    // After leaving the page, what is left is sent once more; if that fails it is on this device for next time.
    if (this.pending.length && !(this.dead && wait)) this.timer = window.setTimeout(this.flush, wait || (this.dead ? 0 : 1000));
  }

  private onAwareness = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
    if (origin === this || this.dead) return;
    if (![...added, ...updated, ...removed].includes(this.doc.clientID)) return;
    this.sayHere();
  };
  private sayHere = () => {
    if (this.dead || this.away) return;
    set(this.awRef, { a: b64(encodeAwarenessUpdate(this.awareness, [this.doc.clientID])), at: serverTimestamp() }).catch(() => {});
  };

  // The window closes or is loaded again: they have left the document, and come back if the browser brings the page back.
  private away = false;
  private leave = () => { this.away = true; remove(this.awRef).catch(() => {}); };
  private comeBack = () => { if (!this.away) return; this.away = false; if (this.synced) this.sayHere(); };

  async compact() {
    if (!this.writable || !this.folds) return;
    const keys = [...this.seen];
    // With whatever someone else folded in meanwhile.
    const now = await get(collabRef(this.key, 'snap')).catch(() => null);
    if (!now || this.dead) return;
    const was = (now.val() as { s?: string } | null)?.s, mine = Y.encodeStateAsUpdate(this.doc);
    const patch: Record<string, unknown> = { snap: { s: b64(was ? Y.mergeUpdates([unb64(was), mine]) : mine), at: serverTimestamp(), by: this.uid } };
    keys.forEach((k) => (patch['u/' + k] = null));
    await update(collabRef(this.key), patch).catch(() => {});
  }

  destroy() {
    if (this.writable) this.flush();
    window.removeEventListener('pagehide', this.flush);
    window.removeEventListener('online', this.flush);
    window.removeEventListener('pagehide', this.leave);
    window.removeEventListener('pageshow', this.comeBack);
    this.dead = true;
    window.clearTimeout(this.timer);
    window.clearTimeout(this.startTimer);
    this.offs.forEach((f) => f());
    this.doc.off('update', this.onUpdate);
    this.awareness.off('update', this.onAwareness);
    removeAwarenessStates(this.awareness, [this.doc.clientID], 'local');
    remove(this.awRef).catch(() => {});
    this.awareness.destroy();
    this.saveListeners.clear();
  }
}

// The first person to open an empty document fills it with the teacher's starting text.
export async function claimStart(key: string) {
  const r = await runTransaction(collabRef(key, 'init'), (cur) => (cur ? undefined : { at: Date.now() })).catch(() => null);
  return !!r?.committed;
}

// Live flags for a document: locked by the teacher (only the class's teachers can change it),
// and shared with the group (by the learner who owns it).
const lockRef = (classId: string, key: string) => ref(rtdb, `collabLocks/${classId}/${key.replace(/[.#$[\]]/g, '_')}`);
export function watchFlags(key: string, cb: (f: { lock?: boolean; shared?: boolean }) => void, classId = '') {
  let lock = false;
  let shared = false;
  const fire = () => cb({ lock, shared });
  const a = listen(key, 'flags/shared', (v) => ((shared = !!v), fire()));
  const b = classId ? onValue(lockRef(classId, key), (s) => ((lock = !!s.val()), fire())) : () => {};
  return () => (a(), b());
}
export const setShared = (key: string, v: boolean) => set(collabRef(key, 'flags/shared'), v || null);
export const setLock = (classId: string, key: string, v: boolean) => set(lockRef(classId, key), v || null);

// Everything written in a document so far, as one update (for starting another from it).
export async function readState(key: string, strict=false): Promise<Uint8Array | null> {
  const list = await get(collabRef(key, 'u')).catch(e => {if(strict)throw e;return null;}), snap = await get(collabRef(key, 'snap')).catch(e => {if(strict)throw e;return null;});
  const parts: Uint8Array[] = [];
  const s = snap?.val() as { s?: string } | null;
  if (s?.s) parts.push(unb64(s.s));
  for (const v of Object.values((list?.val() ?? {}) as Record<string, { u?: string }>)) if (v?.u) parts.push(unb64(v.u));
  return parts.length ? Y.mergeUpdates(parts) : null;
}

/** What a new document starts with, already as shared text. */
export const writeState = (to: string, state: Uint8Array) => update(collabRef(to), { snap: { s: b64(state), at: serverTimestamp(), by: 'copy' }, init: { at: Date.now() } });

// A new document that begins with everything written in another one so far.
export async function copyState(from: string, to: string) {
  const s = await readState(from);
  if (!s) return false;
  await writeState(to, s);
  return true;
}
