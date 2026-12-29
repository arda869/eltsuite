import type { Editor } from '@tiptap/react';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { E, T, lessMotion } from '../lib/motion';
import { sameLook } from './look';

// After Enter, or when lines are deleted or joined, the lines below ease into their new places. They are there
// already: only their picture moves, for a moment, and the next key or press ends it, so a click always lands on what
// is under the pointer. Only somebody's own key does this: never a paste, an undo or a colleague's writing.

const MOST = 40, FAR = 220; // blocks moved at once, and the furthest they come from
const KEYS = new Set(['Enter', 'Backspace', 'Delete']);
let key = '', keyAt = 0;
type Moving = { el: HTMLElement; run: Animation; top: number };
let moving: Moving[] = [], waiting: (() => void) | null = null, over: () => void = () => {};

export const stillLines = () => { waiting = null; if (!moving.length) return; const was = moving; moving = []; was.forEach((m) => m.run.cancel()); over(); };
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { stillLines(); key = e.isComposing ? '' : e.key; keyAt = performance.now(); }, true);
  for (const on of ['pointerdown', 'wheel', 'beforeinput', 'resize'] as const) window.addEventListener(on, () => { if (on !== 'beforeinput' || performance.now() - keyAt > 50) stillLines(); }, { capture: true, passive: true });
}
/** Laying out the pages of a document measures the lines where they really are, and then they go on. */
export function whereTheyAre(measure: () => void) {
  const held = moving.map((m) => ({ ...m, at: m.run.currentTime }));
  moving = []; held.forEach((m) => m.run.cancel());
  measure();
  if (waiting) { const go = waiting; waiting = null; return go(); }
  if (!held.length) return;
  // The pages have put it somewhere else: it is simply there.
  for (const { at, ...m } of held) if (m.el.isConnected && Math.abs(topIn(m.el) - m.top) < 1.5) { m.run.play(); m.run.currentTime = at; moving.push(m); }
  if (!moving.length) over();
}
const homeOf = (el: Element) => el.closest('.ProseMirror')!;
const topIn = (el: HTMLElement) => { const home = homeOf(el); return el.getBoundingClientRect().top - home.getBoundingClientRect().top; };

/** Somebody's own Enter, Backspace or Delete that adds a line, takes one away or joins two. */
export function movesLines(tr: Transaction, before: EditorState, after: EditorState): boolean {
  if (!tr.docChanged || !KEYS.has(key) || performance.now() - keyAt > 400) return false;
  const meta = (tr as unknown as { meta: Record<string, unknown> }).meta;
  if (meta.paste || meta.uiEvent || Object.keys(meta).some((k) => /^(history|y-sync|y-undo)\$/.test(k))) return false;
  return !sameLook(before, after);
}
/** The parts of the text under the one the cursor is in, at every level: the list items after it, then what follows the list. */
function below(editor: Editor): HTMLElement[] {
  const dom = editor.view.dom as HTMLElement, at = editor.view.domAtPos(editor.state.selection.to).node;
  let el = (at.nodeType === 1 ? at : at.parentElement) as HTMLElement | null;
  if (!el || !dom.contains(el)) return [];
  // Rows of a table and columns side by side stay with their lines: only what follows the whole moves.
  for (let t = el.closest<HTMLElement>('table, .tableWrapper, .doc-section, .cols'); t && t !== dom && dom.contains(t); t = t.parentElement?.closest<HTMLElement>('table, .tableWrapper, .doc-section, .cols') ?? null) el = t;
  const out: HTMLElement[] = [], end = window.innerHeight;
  for (; el && el !== dom; el = el.parentElement) for (let n = el.nextElementSibling; n && out.length < MOST; n = n.nextElementSibling) {
    if (!(n instanceof HTMLElement) || n.tagName === 'BR' || n.matches('.ProseMirror-widget, .ProseMirror-separator')) continue;
    const r = n.getBoundingClientRect();
    if (r.top > end + FAR) break;
    if (r.height && r.bottom > -FAR) out.push(n);
  }
  return out;
}

// The editor sometimes writes a line's words into the one beside it, as when the same text has been put in again. So a
// line is known by its words and by how far it is from the end, which one more line above it doesn't change.
type Line = { el: HTMLElement; top: number; list: HTMLElement; last: number; words: string | null };
const lineAt = (el: HTMLElement, from: number): Line => { const list = el.parentElement!; return { el, top: el.getBoundingClientRect().top - from, list, last: list.children.length - Array.prototype.indexOf.call(list.children, el), words: el.textContent }; };
const lineNow = (f: Line) => { const el = f.list.children[f.list.children.length - f.last]; return el instanceof HTMLElement && el.isConnected && el.textContent === f.words ? el : f.el.isConnected && f.el.textContent === f.words ? f.el : null; };

/** The lines of one editor. `before` is called as a change is about to be drawn, `after` once it has been. */
export function smoothLines(editor: Editor, ended: (still: boolean) => void) {
  let was: Line[] = [];
  const home = editor.view.dom as HTMLElement;
  return {
    /** Whether lines are about to move. */
    ready: () => was.length > 0,
    before(tr: Transaction, next: EditorState) {
      was = [];
      if (!tr.docChanged) return;
      // One key can be several changes: the second starts from where the first has the lines now.
      if (!editor.isDestroyed && editor.view.hasFocus() && movesLines(tr, editor.state, next) && !lessMotion(home)) { const top = home.getBoundingClientRect().top; was = below(editor).map((el) => lineAt(el, top)); }
      stillLines();
    },
    after() {
      const from = was; was = [];
      if (!from.length) return;
      const go = () => {
        if (editor.isDestroyed) return;
        const top = home.getBoundingClientRect().top;
        const all = from.flatMap((f) => { const el = lineNow(f); return el && home.contains(el) ? [{ el, top: f.top, now: el.getBoundingClientRect().top - top }] : []; });
        const todo = all.filter((f) => { const by = f.top - f.now; return Math.abs(by) > 1 && Math.abs(by) < FAR; });
        if (!todo.length) return;
        ended(false); over = () => { over = () => {}; ended(true); };
        // The page is made larger or smaller around the text: what is measured is in the window's pixels.
        const k = home.getBoundingClientRect().width / home.offsetWidth || 1, size = Math.abs(k - 1) < .005 ? 1 : k;
        moving = todo.map((f) => ({ el: f.el, top: f.now, run: f.el.animate([{ translate: `0 ${(f.top - f.now) / size}px` }, { translate: '0 0' }], { duration: T.move, easing: E.out }) }));
        const mine = moving;
        void Promise.allSettled(mine.map((m) => m.run.finished)).then(() => { if (moving === mine) { moving = []; over(); } });
      };
      // Pages are laid out just before the next frame: the lines start from where that puts them.
      if (home.closest('.pg-on')) { waiting = go; requestAnimationFrame(() => requestAnimationFrame(() => { if (waiting === go) waiting = null; })); } else go();
    },
    stop() { stillLines(); },
  };
}
