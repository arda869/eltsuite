import { useEffect } from 'react';
import type { Editor } from '@tiptap/react';
import { openCallNow } from '../lib/calls';
import { T } from '../lib/motion';
import { afterDrawn } from './after';

// While somebody writes, the page steps back: the handles at the sides, the controls that come with the pointer and
// the buttons nobody writes with fade, and the bars soften a little (typing.css). All of it is still there to press, and
// comes back with the pointer, Escape, a key for the menus or when a key moves to something else on the page.
// Never while teaching, in a call or while something needs reading.

const AFTER = 1400, KEYS = 6; // writing for this long, and more than a word put right
const root = () => document.documentElement;
let since = 0, letters = 0, last = 0, from: { x: number; y: number } | null = null, holding = 0;

export function endCalm() {
  since = 0; letters = 0;
  if (root().dataset.calm !== '') return;
  // Everything fades back in, and then nothing here has a say in how it looks.
  root().dataset.calm = 'over'; window.setTimeout(() => { if (root().dataset.calm === 'over') delete root().dataset.calm; }, T.move + 40);
}
/** Something on the page is worth reading, or somebody is waiting: a class, a call, a warning, an open menu or window. */
const needed = () => matchMedia('(prefers-contrast: more), (forced-colors: active), (pointer: coarse)').matches || holding > 0 || !!openCallNow() || !!document.querySelector('.save-state.problem, [role="dialog"], [role="alertdialog"], [role="menu"], [aria-expanded="true"][aria-haspopup]');
function typed(e: KeyboardEvent) {
  const now = performance.now();
  if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Escape' || e.key === 'ContextMenu' || e.key === 'Tab' || /^F\d+$/.test(e.key)) return endCalm();
  if (e.key.length !== 1 && !/^(Enter|Backspace|Process|Unidentified)$/.test(e.key)) return;
  if (now - last > 2500) { since = now; letters = 0; }
  last = now; letters++; since ||= now;
  if (root().dataset.calm === '') { look(); return; }
  // It doesn't wait for a pause: it is while the letters come that nothing else is wanted.
  if (letters < KEYS || now - since < AFTER) return;
  look();
}
/** The page is looked over once the letter is there to see, and not for every letter. */
let looked = 0, looking = false;
function look() {
  if (looking || performance.now() - looked < 250) return;
  looking = true;
  afterDrawn(() => {
    looking = false; looked = performance.now();
    if (root().dataset.calm === '') { if (needed()) endCalm(); }
    else if (since && document.hasFocus() && !needed()) { from = null; root().dataset.calm = ''; }
  });
}
// The pointer can be shaken a little by the table it lies on.
const pointed = (e: PointerEvent) => { if (root().dataset.calm !== '') { if (since) from = null; return; } from ??= { x: e.clientX, y: e.clientY }; if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) endCalm(); };

let writing = 0;
/** The page calms around the writing in this editor. */
export function calmAround(editor: Editor) {
  const dom = editor.view.dom as HTMLElement;
  const left = (e: FocusEvent) => { if (!dom.contains(e.relatedTarget as Node | null)) endCalm(); };
  dom.addEventListener('keydown', typed); dom.addEventListener('focusout', left);
  if (!writing++) { window.addEventListener('pointermove', pointed, { passive: true }); window.addEventListener('pointerdown', endCalm, true); window.addEventListener('blur', endCalm); window.addEventListener('focusin', outside); }
  return () => {
    dom.removeEventListener('keydown', typed); dom.removeEventListener('focusout', left);
    if (!--writing) { endCalm(); window.removeEventListener('pointermove', pointed); window.removeEventListener('pointerdown', endCalm, true); window.removeEventListener('blur', endCalm); window.removeEventListener('focusin', outside); }
  };
}
const outside = (e: FocusEvent) => { if (!(e.target as Element | null)?.closest?.('.ProseMirror')) endCalm(); };
/** Nothing fades while this is so: a lesson is being taught. */
export function useNoCalm(on: boolean) {
  useEffect(() => { if (!on) return; holding++; endCalm(); return () => { holding--; }; }, [on]);
}
