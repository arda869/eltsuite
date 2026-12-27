import { useCallback, useEffect, useRef, useState } from 'react';
import { drafts, flagDrafts, freeMakes, holdMake, type KeptMake, type KeptSound } from '../draftStore';
import type { MakeKind } from './maker';

// What is being made is kept in this browser as it goes (draftStore.ts), so closing the window, going back or a closed
// tab never loses words or sounds that were paid for. It goes once the listening or song has been saved, or after 30 days.

export function useKeptWork(uid: string, kind: MakeKind) {
  const [list, setList] = useState<KeptMake[]>([]), [failed, setFailed] = useState(false);
  const id = useRef(''), free = useRef<(() => void) | null>(null), timer = useRef(0), last = useRef<{ title: string; state: unknown } | null>(null), line = useRef<Promise<unknown>>(Promise.resolve());
  const look = useCallback(() => void freeMakes(uid, kind).then((all) => setList(all.filter((m) => m.id !== id.current)), () => {}), [uid, kind]);
  const start = useCallback((as: string = crypto.randomUUID()) => {
    free.current?.();
    id.current = as;
    free.current = holdMake({ uid, kind, id: as });
    last.current = null;
  }, [uid, kind]);
  useEffect(() => { start(); look(); return () => { flush(); free.current?.(); }; }, [start, look]); // eslint-disable-line react-hooks/exhaustive-deps
  // One write after another, so the newest is the one that stays.
  const write = (job: () => Promise<unknown>) => (line.current = line.current.then(job).then(() => { flagDrafts(true); setFailed(false); }, (e) => { console.warn('This browser did not keep it', e); setFailed(true); }));
  const flush = () => {
    clearTimeout(timer.current);
    const w = last.current;
    if (!w) return line.current;
    last.current = null;
    const it: KeptMake = { id: id.current, uid, kind, at: Date.now(), title: w.title, state: w.state };
    return write(() => drafts.keepMake(it));
  };
  return {
    list, failed, flush,
    /** Kept a moment after the last change. */
    keep: (title: string, state: unknown) => { last.current = { title, state }; clearTimeout(timer.current); timer.current = window.setTimeout(flush, 500); },
    /** A sound that was paid for: at once. */
    keepSound: (what: string, x: KeptSound) => { const as = id.current; void write(() => drafts.keepPaid(uid, as, what, x)); },
    /** Saved, so it needn't be kept here. The next change starts a new one. */
    done: () => {
      clearTimeout(timer.current); last.current = null;
      const gone = { uid, kind, id: id.current };
      start();
      return write(() => drafts.dropMake(gone));
    },
    /** On its way to My Files: it stays kept, and isn't offered here, until what this returns is called. */
    handOver: () => {
      const gone = { uid, kind, id: id.current }, was = free.current;
      void flush();
      free.current = null;
      start();
      return () => void write(() => drafts.dropMake(gone)).then(() => was?.());
    },
    /** Which one is being kept now. */
    now: () => ({ kind: kind as string, id: id.current }),
    /** One the teacher doesn't want any more. */
    remove: (m: KeptMake) => { setList((l) => l.filter((x) => x.id !== m.id)); void write(() => drafts.dropMake(m)); },
    /** Carries on with one: its sounds, and from now on it is the one being kept. */
    open: async (m: KeptMake) => { const sounds = await drafts.paid(uid, m.id); start(m.id); setList((l) => l.filter((x) => x.id !== m.id)); return sounds; },
  };
}
export type KeptWork = ReturnType<typeof useKeptWork>;
