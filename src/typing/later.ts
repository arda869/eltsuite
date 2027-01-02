import { startTransition, useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Editor } from '@tiptap/react';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { afterDrawn } from './after';
import { onlyCursors, sameLook, undoable } from './look';

// Letters first. While somebody types plain letters, the page around the text waits: it is brought up to date when
// they pause, or at once when they press the mouse, a shortcut, Enter or Tab, or leave the text. So nothing they do
// ever meets a page that is behind.

const PAUSE = 320;
const waiting = new Map<object, (now: boolean) => void>();
let timer = 0;
const catchUp = () => startTransition(() => waiting.forEach((f) => f(false)));
function wait(who: object, bring: (now: boolean) => void) {
  waiting.set(who, bring);
  window.clearTimeout(timer);
  timer = window.setTimeout(catchUp, PAUSE);
}
/** Not at the pause but straight after this letter is drawn, between the next ones. */
const quick = (who: object) => afterDrawn(() => { const f = waiting.get(who); if (f) startTransition(() => f(false)); });
const done = (who: object) => { waiting.delete(who); if (!waiting.size) window.clearTimeout(timer); };
/** Brings the page up to date now. */
export function settle() {
  if (!waiting.size) return;
  window.clearTimeout(timer);
  flushSync(() => waiting.forEach((f) => f(true)));
}
/** A letter is on its way in, and isn't on the screen yet. */
let letter = false;
export const typing = () => letter;
if (typeof window !== 'undefined') {
  const plain = (e: KeyboardEvent) => e.isComposing || (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || /^(Backspace|Delete|Shift|CapsLock|Dead|Process|Unidentified|Arrow\w+)$/.test(e.key)));
  for (const on of ['pointerdown', 'click', 'contextmenu', 'dragstart', 'beforeunload', 'pagehide'] as const) window.addEventListener(on, settle, true);
  window.addEventListener('keydown', (e) => {
    if (!plain(e)) return settle();
    if (!letter && (e.key.length === 1 || e.isComposing)) { letter = true; afterDrawn(() => { letter = false; }); }
  }, true);
  window.addEventListener('focusout', () => { if (waiting.size) queueMicrotask(settle); }, true);
}

/** Typing in a box of an item's settings, or in one on the page: it shows what the text holds, so the page can't be behind.
 *  A box drawn again with older words would take the letter back. */
const inBox = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');

/** Calls `draw` when what a bar shows of this text may have changed, and once more when the letters pause. */
export function onLook(editor: Editor, draw: (tr: Transaction) => void, later: (who: object) => void, gone: (who: object) => void) {
  const who = {};
  let was: EditorState = editor.state, could = undoable(was);
  const seen = ({ transaction }: { transaction: Transaction }) => {
    const now = editor.state, can = undoable(now), quiet = onlyCursors(transaction) || ((transaction.docChanged || transaction.selectionSet) && can === could && sameLook(was, now));
    was = now; could = can;
    if ((transaction.docChanged && inBox()) || (!quiet && !(letter && transaction.docChanged))) return draw(transaction);
    if (transaction.docChanged) later(who);
    // A first letter lights Undo, and may bring a line: that is shown straight after it.
    if (!quiet) quick(who);
  };
  editor.on('transaction', seen);
  return () => { editor.off('transaction', seen); gone(who); };
}

/** `draw` for what shows the look only: at once when it changes, and when the letters pause. */
export const drawOnLook = (editor: Editor, draw: () => void) => onLook(editor, draw, (who) => wait(who, () => { done(who); draw(); }), done);

/** Draws this component again as the look around the cursor changes (look.ts), not for each letter. */
export function useLook(editor: Editor | null) {
  const [seen, look] = useReducer((_: number, n: number) => n, 0), n = useRef(0), late = useRef<object | null>(null);
  useLayoutEffect(() => { if (late.current && seen === n.current) { done(late.current); late.current = null; } });
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    return onLook(editor, () => look(++n.current), (who) => { n.current++; late.current = who; wait(who, () => look(n.current)); }, done);
  }, [editor]);
}

/** State that can be written ahead of the page: `now` always holds the newest, `soon` shows it when letters pause
 *  and `next` straight after the letter that brought it. */
export function useAheadState<T>(first: T): { shown: T; now: { current: T }; set: (v: T) => void; soon: (v: T) => void; next: (v: T) => void } {
  const [shown, show] = useState(first), now = useRef(first), who = useRef({}).current;
  useLayoutEffect(() => { if (shown === now.current) done(who); });
  useEffect(() => () => done(who), [who]);
  const set = useCallback((v: T) => { now.current = v; show(() => v); }, []);
  const soon = useCallback((v: T) => { now.current = v; wait(who, () => show(() => now.current)); }, [who]);
  const next = useCallback((v: T) => { soon(v); quick(who); }, [soon, who]);
  return { shown, now, set, soon, next };
}
