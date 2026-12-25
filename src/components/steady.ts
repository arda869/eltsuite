import { cloneElement, isValidElement, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { steadyKeys, type Steady } from '../lib/steadyKeys';

/** Gives what is drawn for a part of the task the key that goes with it when the teacher changes the task. */
export function useSteadyKeys(content: JSONContent | null | undefined) {
  const before = useRef<Steady | null>(null);
  const now = useMemo(() => steadyKeys(content, before.current), [content]);
  useEffect(() => { before.current = now; }, [now]);
  return (node: JSONContent | undefined, place: string, drawn: ReactNode): ReactNode => {
    const key = node && now.keys.get(node);
    if (!key || !isValidElement(drawn) || drawn.key === null) return drawn;
    return cloneElement(drawn, { key: key + (String(drawn.key).startsWith(place) ? String(drawn.key).slice(place.length) : '') });
  };
}

const FIELDS = 'input:not([type=radio]):not([type=checkbox]), textarea, [contenteditable="true"]';
// Where someone is writing, for every task on the page. A field taken away with a change is still remembered here.
let writing: { el: HTMLElement; id: string; n: number } | null = null, listening = false;
function listen() {
  if (listening) return;
  listening = true;
  document.addEventListener('focusin', (e) => {
    const el = e.target instanceof HTMLElement ? e.target : null, q = el?.closest<HTMLElement>('.task-body [data-qid]');
    writing = el && q && el.matches(FIELDS) ? { el, id: q.dataset.qid!, n: [...q.querySelectorAll(FIELDS)].indexOf(el) } : null;
  });
  // They left it themselves: it is still on the page, and this window is still the one in use.
  document.addEventListener('focusout', () => { window.setTimeout(() => { if (writing?.el.isConnected && document.hasFocus() && document.activeElement !== writing.el) writing = null; }); });
}
/** A line turned into a list, or a question moved into a table, is made again all the same. Someone writing in it
 *  goes on where they were. */
export function useKeepWriting(content: JSONContent | null | undefined) {
  useEffect(listen, []);
  useLayoutEffect(() => {
    const was = writing;
    if (!was || was.el.isConnected) return;
    const again = [...document.querySelectorAll<HTMLElement>('.task-body [data-qid]')].find((q) => q.dataset.qid === was.id)?.querySelectorAll<HTMLElement>(FIELDS)[was.n];
    writing = null;
    if (!again || (document.activeElement && document.activeElement !== document.body)) return;
    again.focus({ preventScroll: true });
    const from = was.el as HTMLInputElement, to = again as HTMLInputElement;
    if (typeof from.selectionStart === 'number' && 'setSelectionRange' in to) to.setSelectionRange(from.selectionStart, from.selectionEnd);
  }, [content]);
}
