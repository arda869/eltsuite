import { createContext, useContext } from 'react';
import { doc, runTransaction, setDoc } from 'firebase/firestore';
import { meaningsOf } from '../../functions/cantonese/jyutping.js';
import type { Did } from '../../functions/cantonese/levels.js';
import { db } from '../lib/firebase';
import type { Study } from '../flash/study';
import { soundOn } from './sound';
import type { Known, Side } from './spacing';
import type { Hard, LogEvent, Phrase } from './data';

// The practice log: a line for each thing done with a phrase. The time in it is only time in use: while the page is open
// in front, and something was touched or played in the last minute. It counts for one thing at a time, the latest begun.
// What is going on is kept on the device every few seconds, and sent when it is finished. Anything left from a page that
// closed too soon is finished and sent the next time. A finished line has `logged`, which the server fills in once the
// line is in the owner's sheet, so a finished line is never written a second time.

const QUIET = 60_000, SAVE = 5_000, BREAK = 30 * 60_000, LEFT = 2 * 60_000;
type Kept = { beat: number; open: LogEvent[]; queue: LogEvent[] };
export type Ending = { result?: string; hard?: Hard[]; unsure?: number[]; level?: number; side?: Side; read?: boolean; number?: LogEvent['number'] };
/** One thing going on. pause: its time stands still. end: it is finished, and sent. drop: it never was. */
export type Doing = { readonly id: string; readonly ended: boolean; pause: () => void; /** Its time runs on. */ go: () => void; /** Done once more: counted in the same line. */ again: () => void; /** What is known of it so far. */ note: (e: Ending) => void; end: (e?: Ending) => void; drop: () => void };
type Going = { event: LogEvent; ms: number; runs: boolean; ended: boolean; wait: boolean };

const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 20);
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };

export class Log {
  session = newId();
  private all: Going[] = []; private queue: LogEvent[] = []; private last = Date.now(); private touched = Date.now(); private ms = 0; private done = 0; private left = 0; private saved = 0;
  private stopAll: (() => void)[] = [];
  /** Called when the page is put away, once what was going on is finished. */
  onAway: () => void = () => {};
  constructor(private uid: string) {
    const on = (t: EventTarget, kinds: string, f: () => void) => kinds.split(' ').forEach((k) => { t.addEventListener(k, f, { passive: true, capture: true }); this.stopAll.push(() => t.removeEventListener(k, f, { capture: true })); });
    on(window, 'pointerdown pointermove keydown wheel scroll', () => { this.touched = Date.now(); });
    on(document, 'visibilitychange', () => { if (document.hidden) this.away(); else this.back(); });
    on(window, 'pagehide', () => this.away());
    on(window, 'online', () => this.sendLeft());
    const beat = window.setInterval(() => this.tick(), 1000);
    this.stopAll.push(() => window.clearInterval(beat));
    this.sendLeft();
  }
  private key = (session = this.session) => `cantonese-log::${this.uid}::${session}`;
  private tick() {
    const now = Date.now(), gone = Math.min(5000, now - this.last);
    this.last = now;
    if (!document.hidden && (now - this.touched < QUIET || soundOn())) { this.ms += gone; const top = this.all.filter((g) => g.runs).at(-1); if (top) top.ms += gone; }
    if (now - this.saved > SAVE) this.save();
  }
  private save() {
    this.saved = Date.now();
    try { const open = this.all.map((g) => this.made(g)); if (open.length || this.queue.length) localStorage.setItem(this.key(), JSON.stringify({ beat: this.saved, open, queue: this.queue } satisfies Kept)); else localStorage.removeItem(this.key()); } catch { /* no room on this device: what is finished still goes to the server */ }
  }
  private made = (g: Going): LogEvent => ({ ...g.event, seconds: Math.round(g.ms / 1000) });
  private send(e: LogEvent) {
    const { id, ...rest } = { ...e, logged: '' };
    this.queue.push({ ...e, logged: '' }); this.save();
    // It waits on the device while there is no connection, and is taken off the list once the server has it.
    void setDoc(doc(db, 'cantonese', this.uid, 'events', id), JSON.parse(JSON.stringify(rest))).then(() => { this.queue = this.queue.filter((x) => x.id !== id); this.save(); }, (err) => console.error(err));
  }
  begin(p: Phrase | null, did: Did, more: Partial<LogEvent> = {}, { wait = false } = {}): Doing {
    this.tick(); this.touched = Date.now();
    const g: Going = { ms: (more.seconds ?? 0) * 1000, runs: true, ended: false, wait, event: { id: newId(), at: Date.now(), zone: zone(), session: this.session, phrase: p?.id ?? '', text: p?.text ?? '', jyutping: p?.jyutping ?? '', english: p ? meaningsOf(p.english).first : '', did, result: '', hard: [], seconds: 0, ...more } };
    this.all.push(g); this.save();
    const take = () => { this.tick(); g.ended = true; this.all = this.all.filter((x) => x !== g); };
    return {
      get id() { return g.event.id; }, get ended() { return g.ended; },
      pause: () => { this.tick(); g.runs = false; },
      // The latest begun is the one whose time counts.
      go: () => { if (g.ended) return; this.tick(); g.runs = true; this.all = [...this.all.filter((x) => x !== g), g]; },
      again() { if (g.ended) return; g.event.times = (g.event.times ?? 1) + 1; this.go(); },
      note: (e) => { Object.assign(g.event, e); },
      end: (e = {}) => { if (g.ended) return; take(); Object.assign(g.event, e); this.finish(g); },
      drop: () => { if (!g.ended) { take(); this.save(); } },
    };
  }
  private finish(g: Going) {
    const e = this.made(g);
    // Passing by isn't opening.
    if (e.did === 'opened' && e.seconds < 2) return this.save();
    this.done++;
    this.send(e);
  }
  /** Every second in use since the visit began. */
  get seconds() { this.tick(); return Math.round(this.ms / 1000); }
  /** How many lines were finished in this visit. */
  get lines() { return this.done; }
  private away() {
    if (this.left) return;
    this.tick(); this.left = Date.now();
    // What still waits for an answer (a recording being listened to) is finished by it, or the next time the page opens.
    const all = this.all.filter((g) => !g.wait);
    for (const g of all) { g.ended = true; this.finish(g); }
    this.all = this.all.filter((g) => g.wait);
    if (!this.done && this.ms >= 2000) { const g: Going = { ms: this.ms, runs: false, ended: true, wait: false, event: { id: newId(), at: Date.now() - this.ms, zone: zone(), session: this.session, phrase: '', text: '', jyutping: '', english: '', did: 'visit', result: '', hard: [], seconds: 0 } }; this.finish(g); }
    this.save(); this.onAway();
  }
  private back() {
    if (this.left && Date.now() - this.left > BREAK && !this.all.length) { this.save(); this.session = newId(); this.ms = 0; this.done = 0; }
    this.left = 0; this.last = this.touched = Date.now();
  }
  /** What another visit left behind on this device: finished, and sent if the server doesn't have it. */
  private sendLeft() {
    let keys: string[] = [];
    try { keys = Object.keys(localStorage).filter((k) => k.startsWith(`cantonese-log::${this.uid}::`) && k !== this.key()); } catch { return; }
    for (const k of keys) {
      let was: Kept;
      try { was = JSON.parse(localStorage.getItem(k) ?? ''); } catch { localStorage.removeItem(k); continue; }
      if (Date.now() - was.beat < LEFT) continue; // another window is still using it
      const all = [...was.queue, ...was.open.filter((e) => e.did !== 'opened' || e.seconds >= 2).map((e) => ({ ...e, result: (e.did === 'said' || e.did === 'said-part') && !e.result ? 'recorded' : e.result, logged: '' }))];
      void Promise.all(all.map(({ id, ...e }) => { const ref = doc(db, 'cantonese', this.uid, 'events', id); return runTransaction(db, async (t) => { if (!(await t.get(ref)).exists()) t.set(ref, e); }); })).then(() => localStorage.removeItem(k), (e) => console.error(e));
    }
  }
  close() { this.away(); this.stopAll.forEach((f) => f()); }
}
/** What every screen of the app shares: the log, and how well each phrase is said, followed by ear, and read. */
export type Studies = { log: Log } & Record<Side, Study>;
export const StudiesContext = createContext<Studies | null>(null);
export const useStudies = () => useContext(StudiesContext)!;

export const knownOf = ({ say, hear, read }: Studies): Known => ({ say: say.progress, hear: hear.progress, read: read.progress });
