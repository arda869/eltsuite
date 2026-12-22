import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';

// The place in the live teaching pane where a communicative activity puts its learner tracking
// (who has finished, each learner's response), so the activity itself shows only the activity.
let slot: HTMLElement | null = null;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());
const set = (el: HTMLElement | null) => { if (slot !== el) { slot = el; notify(); } };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

// Whether the pane that holds the slot is on screen. A closed right-hand pane is still mounted, only not displayed,
// and commands put in it would be out of reach.
let shown = true;
const setShown = (v: boolean) => { if (shown !== v) { shown = v; notify(); } };

export function ActivitySideSlot() {
  const mine = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // The pane, not the slot: an empty slot is not displayed, and would never be seen coming back.
    const pane = mine.current?.closest<HTMLElement>('.task-side') ?? mine.current?.parentElement;
    if (!pane) return;
    const look = () => setShown(pane.getClientRects().length > 0);
    look();
    const View = pane.ownerDocument.defaultView ?? window;
    const watch = 'ResizeObserver' in View ? new View.ResizeObserver(look) : null;
    watch?.observe(pane);
    View.addEventListener('resize', look);
    return () => { watch?.disconnect(); View.removeEventListener('resize', look); setShown(true); };
  }, []);
  return <div className="ca-side-slot" ref={(el) => { if (el) { mine.current = el; set(el); } else if (slot === mine.current) set(null); }} />;
}
/** Whether the pane with the slot is displayed now. */
export const useActivitySideShown = () => useSyncExternalStore(subscribe, () => shown, () => true);

// Only one activity fills the slot: the newest one that is on the page (an editor can keep an old,
// detached copy of a node for a moment).
const claims: { id: symbol; root: RefObject<HTMLElement | null> }[] = [];
let owner: symbol | null = null;
const pick = () => {
  const next = [...claims].reverse().find((c) => c.root.current?.isConnected)?.id ?? null;
  if (next !== owner) { owner = next; notify(); }
};

/** The right-hand pane's slot, when the editor shows one and this activity is the one to fill it. */
export function useActivitySideSlot(root: RefObject<HTMLElement | null>) {
  const [id] = useState(() => Symbol('activity'));
  useEffect(() => {
    claims.push({ id, root });
    pick();
    const later = setTimeout(pick, 50);
    return () => { clearTimeout(later); claims.splice(claims.findIndex((c) => c.id === id), 1); pick(); };
  }, [id, root]);
  const el = useSyncExternalStore(subscribe, () => slot, () => null);
  const mine = useSyncExternalStore(subscribe, () => owner === id, () => false);
  return mine ? el : null;
}
