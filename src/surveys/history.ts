import { useCallback, useEffect, useRef, useState } from 'react';

// Undo for a file that is written on its page: each step back is one thing somebody did. Words typed in one go in one field
// are one step. It starts again when the file is changed somewhere else, so a step back never loses a colleague's work.

const MOST = 60, PAUSE = 2500;
type Mark = { field: string; shape: string; at: number };
export type History<T> = { back: T[]; on: T[]; mark: Mark | null };
export const noHistory = <T,>(): History<T> => ({ back: [], on: [], mark: null });
/** The same thing with every word taken out: it changes when something is added, taken away or moved, not while typing. */
export const shapeOf = (v: unknown) => JSON.stringify(v).replace(/"(?:[^"\\]|\\.)*"/g, '""');
/** `field`: where the words are typed, or '' for anything else that was done. */
export function stepped<T>(h: History<T>, was: T, now: T, field: string, at: number): History<T> {
  const shape = shapeOf(now), typed = !!field && shapeOf(was) === shape, m = h.mark;
  if (typed && m && m.field === field && m.shape === shape && at - m.at < PAUSE) return { ...h, on: [], mark: { ...m, at } };
  return { back: [...h.back, was].slice(-MOST), on: [], mark: typed ? { field, shape, at } : null };
}
export const undone = <T,>(h: History<T>, now: T): [History<T>, T] | null => (h.back.length ? [{ back: h.back.slice(0, -1), on: [...h.on, now], mark: null }, h.back.at(-1)!] : null);
export const redone = <T,>(h: History<T>, now: T): [History<T>, T] | null => (h.on.length ? [{ back: [...h.back, now], on: h.on.slice(0, -1), mark: null }, h.on.at(-1)!] : null);

const names = new WeakMap<Element, string>();
let count = 0;
const typing = () => { const el = document.activeElement; if (!(el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(text|number|search|)$/.test(el.type)))) return ''; let n = names.get(el); if (!n) names.set(el, (n = `f${++count}`)); return n; };

/** `change` with its history. `clean`: how the file is kept, so its own words coming back aren't somebody else's. `on`: Ctrl+Z
 *  works on this page now, in anything inside data-history. */
export function useHistory<T>(value: T, change: (t: T) => void, clean: (t: T) => T, on: boolean) {
  const h = useRef<History<T>>(noHistory()), now = useRef(value), mine = useRef(''), [, draw] = useState(0);
  now.current = value;
  const text = JSON.stringify(value);
  useEffect(() => { if (mine.current && mine.current !== text && JSON.stringify(clean(JSON.parse(mine.current) as T)) !== JSON.stringify(clean(JSON.parse(text) as T))) { h.current = noHistory(); mine.current = ''; draw((n) => n + 1); } }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = useCallback((t: T) => { now.current = t; mine.current = JSON.stringify(t); change(t); draw((n) => n + 1); }, [change]);
  const make = useCallback((t: T) => { h.current = stepped(h.current, now.current, t, typing(), Date.now()); put(t); }, [put]);
  const go = useCallback((way: typeof undone) => { const r = way(h.current, now.current); if (r) { h.current = r[0]; put(r[1] as T); } return !!r; }, [put]);
  const undo = useCallback(() => go(undone), [go]), redo = useCallback(() => go(redone), [go]);
  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y')) return;
      const el = e.target as HTMLElement, field = el.closest('input, textarea, [contenteditable="true"]');
      // The words of the page and its settings have this one history; a field anywhere else has its own.
      if (e.defaultPrevented || el.closest('[role="dialog"], dialog, .svy') || (field && !el.closest('[data-history]'))) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) redo(); else undo();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [on, undo, redo]);
  return { change: make, undo, redo, canUndo: h.current.back.length > 0, latest: now };
}
