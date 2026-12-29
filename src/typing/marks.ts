import type { Editor } from '@tiptap/react';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { E, T, lessMotion } from '../lib/motion';

// Small touches: the bullet, number or tick box of a line somebody has just started comes in softly, and a box that is
// ticked answers the press. Pictures of what is there already, for a moment: the text is as it was.

const itemAt = (editor: Editor) => {
  const at = editor.view.domAtPos(editor.state.selection.from).node, el = (at.nodeType === 1 ? at : at.parentElement) as HTMLElement | null, li = el?.closest<HTMLElement>('li') ?? null;
  return li && editor.view.dom.contains(li) ? li : null;
};
/** The mark in front of a line: its tick box, or its bullet or number, which is drawn in one of two ways. */
function comeIn(li: HTMLElement) {
  const box = li.querySelector<HTMLElement>(':scope > label > input[type="checkbox"]');
  if (box) return void box.animate([{ opacity: 0, scale: .5 }, { opacity: 1, scale: 1 }], { duration: T.move, easing: E.out });
  const drawn = getComputedStyle(li, '::before'), own = !['none', 'normal', '""'].includes(drawn.content);
  if (own) return void li.animate([{ opacity: 0, scale: .5 }, { opacity: 1, scale: 1 }], { duration: T.move, easing: E.out, pseudoElement: '::before' });
  li.animate([{ color: 'transparent' }, { color: getComputedStyle(li, '::marker').color }], { duration: T.move, easing: E.out, pseudoElement: '::marker' });
}

export function smallTouches(editor: Editor) {
  const dom = editor.view.dom as HTMLElement;
  let was: Set<Element> | null = null;
  const ticked = (e: Event) => { const box = e.target; if (box instanceof HTMLInputElement && box.type === 'checkbox' && box.closest('ul[data-type="taskList"]') && !lessMotion(dom)) box.animate([{ scale: .8 }, { scale: 1 }], { duration: T.move, easing: E.out }); };
  dom.addEventListener('change', ticked);
  return {
    before(tr: Transaction, next: EditorState) {
      was = null;
      const meta = (tr as unknown as { meta: Record<string, unknown> }).meta;
      if (!tr.docChanged || !next.selection.empty || editor.isDestroyed || !editor.view.hasFocus() || meta.paste || meta.uiEvent || Object.keys(meta).some((k) => /^(history|y-sync|y-undo)\$/.test(k)) || lessMotion(dom)) return;
      const $at = next.selection.$from;
      let list = false; for (let d = $at.depth; d > 0 && !list; d--) list = /Item$/.test($at.node(d).type.name);
      // A line just started: with words in front of the cursor it was there before.
      if (!list || $at.parentOffset) return;
      const li = itemAt(editor); was = new Set(li ? li.parentElement!.children : []); if (li) was.add(li);
    },
    after() { const known = was; was = null; if (!known || editor.isDestroyed) return; const li = itemAt(editor); if (li && !known.has(li)) comeIn(li); },
    stop() { dom.removeEventListener('change', ticked); },
  };
}

/** Words put in for the teacher (a suggestion they took) turn from grey to ink, where they stand. Call it once they are in the text. */
export function easeWordsIn(view: EditorView, from: number, to: number) {
  if (to <= from || view.isDestroyed || lessMotion(view.dom)) return;
  const doc = view.state.doc, had = view.props.decorations;
  const mine = (state: EditorState) => (state.doc === doc ? DecorationSet.create(doc, [Decoration.inline(from, to, { class: 'words-in' })]) : null);
  view.setProps({ decorations: mine });
  window.setTimeout(() => { if (!view.isDestroyed && view.props.decorations === mine) view.setProps({ decorations: had }); }, T.move);
}
