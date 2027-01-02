import { useEffect, useRef, useState } from 'react';
import { tell } from '../lib/ask';
import { saidOr } from '../lib/saidOr';

// A draft in Publishing that keeps itself: a second after the last change, and when the page is left, one save at a
// time. Publish is the only button that changes what teachers see. Used by a lesson's details and a collection's look.

// Our own reasons are in plain words already; one from the database or the network is not.
export const friendlyError = (error: unknown) => error instanceof Error && !('code' in error) ? saidOr(error, 'Check your connection and try again.') : 'Check your connection and try again.';

// What was typed since a copy of a draft was read, to keep on top of a newer copy. Saving and publishing look after the rest.
const NOT_TYPED = new Set(['id', 'sections', 'sourceHash', 'state', 'revision', 'publishedRevision', 'publishedAt', 'updatedAt', 'authorUid']);
const typedSince = <D extends object>(now: D, base: D) => Object.fromEntries(Object.entries(now).filter(([key, value]) => !NOT_TYPED.has(key) && JSON.stringify(value) !== JSON.stringify(base[key as keyof D]))) as Partial<D>;

export function useKeptDraft<D extends { title: string; revision: number }>(save: (next: D, expectedRevision: number) => Promise<D>, { busy, onError, thing }: { busy: boolean; onError: (message: string) => void; thing: string }) {
  const [saved, setSaved] = useState<D | null>(null);
  const [draft, setDraft] = useState<D | null>(null);
  const latest = useRef<D | null>(null);
  latest.current = draft;
  const kept = useRef<D | null>(null);
  const turn = useRef<Promise<unknown>>(Promise.resolve());
  const gone = useRef(false);
  const open = (value: D | null) => { kept.current = value; setSaved(value); setDraft(value); };
  const take = (next: D, sent: D) => { kept.current = next; setSaved(next); setDraft(current => current ? { ...next, ...typedSince(current, sent) } : next); };
  const keep = (): Promise<D> => {
    const mine = turn.current.then(async () => {
      const from = kept.current, now = latest.current;
      if (!from || !now) throw new Error('This is still opening.');
      const typed = typedSince(now, from);
      if (gone.current || !Object.keys(typed).length) return from;
      const next = await save({ ...from, ...typed }, from.revision);
      take(next, now);
      return next;
    });
    turn.current = mine.catch(() => {});
    return mine;
  };
  const keepRef = useRef(keep);
  keepRef.current = keep;
  const [missed, setMissed] = useState(0);
  const dirty = !!saved && !!draft && Object.keys(typedSince(draft, saved)).length > 0;
  useEffect(() => {
    if (!dirty || busy) return;
    const timer = window.setTimeout(() => void keepRef.current().then(() => { if (missed) { setMissed(0); onError(''); } }, cause => { setMissed(count => count + 1); onError(`We couldn’t save your changes. ${friendlyError(cause)} They’re still here.`); }), missed ? 8000 : 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, dirty, busy, missed]);
  const thingRef = useRef(thing);
  thingRef.current = thing;
  useEffect(() => () => { if (latest.current && kept.current) void keepRef.current().catch(() => tell(`We couldn’t save your last changes to ${thingRef.current}. Check your connection, then open it and make them again.`)); }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const patch = (value: Partial<D>) => setDraft(current => current ? { ...current, ...value } : current);
  return { draft, dirty, patch, open, take, keep, kept, gone };
}
