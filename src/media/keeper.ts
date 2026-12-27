// When a recording that keeps itself is put in My Files: straight away when there is a new sound, and a little after
// the last of several edits, so a run of small changes goes up once. One at a time, and never the older over the newer.
// What is kept, and how, is the editor's (SoundEditor.tsx); this only decides when.

export type Why = 'offline' | 'full' | 'failed' | 'changed' | 'gone' | 'used';
/** It can't be kept as things are. The first three are tried again by themselves; the rest wait for the teacher. */
export class Stuck extends Error { constructor(readonly why: Why) { super(why); } }
/** Something was changed while it was being made ready. Not a fault: the newer one goes up when it settles. */
export class Moved extends Error {}

export const RETRY_MS = 60_000;
export const SETTLE_MS = 3000;
/** Longer sounds wait longer, so each change to a long recording doesn't send all of it: 3 to 30 seconds. */
export const settleFor = (seconds: number) => Math.min(30_000, Math.max(SETTLE_MS, (seconds / 10) * 1000));

type Timer = ReturnType<typeof setTimeout>;
export type Keeper = {
  /** Something changed: soon, or now when there is a new sound. */
  touch: (now?: boolean) => void;
  /** Everything there is, now. True when it is all kept. */
  flush: () => Promise<boolean>;
  why: () => Why | null;
  /** The teacher chose what to do about it: start again. */
  again: () => void;
  start: () => void;
  stop: () => void;
};

export function makeKeeper(o: { keep: () => Promise<void>; dirty: () => boolean; settle: () => number; told: (why: Why | null) => void }): Keeper {
  let timer: Timer | undefined, busy: Promise<boolean> | null = null, why: Why | null = null, stopped = false;
  const wait = (ms: number) => { clearTimeout(timer); if (!stopped) timer = setTimeout(() => void run(), ms); };
  const say = (now: Why | null) => { if (now !== why) o.told((why = now)); };
  const waits = () => why === 'changed' || why === 'gone' || why === 'used';
  // One go. False when it couldn't be kept.
  const run = (): Promise<boolean> => {
    clearTimeout(timer);
    if (busy) return busy;
    if (!o.dirty()) { if (!waits()) say(null); return Promise.resolve(true); }
    busy = o.keep().then(() => { say(null); return true; }, (e) => {
      if (e instanceof Moved) return true;
      if (!(e instanceof Stuck)) console.warn(e);
      say(e instanceof Stuck ? e.why : 'failed');
      return false;
    }).then((ok) => {
      busy = null;
      if (o.dirty() && !waits()) wait(ok ? o.settle() : RETRY_MS);
      return ok;
    });
    return busy;
  };
  return {
    touch: (now) => { if (stopped || waits() || busy) return; if (now) void run(); else wait(o.settle()); },
    flush: async () => {
      if (busy) await busy;
      for (let k = 0; k < 5 && o.dirty() && !waits(); k++) if (!(await run())) return false;
      return !o.dirty();
    },
    why: () => why,
    again: () => say(null),
    start: () => { stopped = false; },
    stop: () => { stopped = true; clearTimeout(timer); },
  };
}
