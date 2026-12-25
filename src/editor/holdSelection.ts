import type { Editor } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

// While a menu has the focus, the editor loses its own highlight. This draws the selected text in the
// selection colour until the menu closes, so the teacher still sees what the menu acts on.
const KEY = new PluginKey('heldSelection');

// The words a comment is being written about: held apart, so opening a menu meanwhile doesn't let go of them.
export const COMMENT_HOLD = new PluginKey('heldForComment');
type Held = { set: DecorationSet; words: string } | null;
/** Where the held words are now, after any changes to the text round them. */
export function heldRange(editor: Editor, key: PluginKey = KEY): { from: number; to: number } | null {
  const held = (key.getState(editor.state) as Held | undefined)?.set.find()[0];
  return held && held.to > held.from ? { from: held.from, to: held.to } : null;
}

const mark = (doc: Node, from: number, to: number, words: string): Held => ({ set: DecorationSet.create(doc, [Decoration.inline(from, to, { class: 'pm-held-sel' })]), words });
// It joins an editor once and stays. A shared document puts its whole text in again whenever a plugin joins or leaves,
// and leaving as a menu closed put the old text back over what was chosen, or lost the place of the next window.
const holder = (key: PluginKey) => new Plugin<Held>({
  key,
  state: {
    init: () => null,
    apply: (tr, held) => {
      const asked = tr.getMeta(key) as { held: Held } | undefined;
      if (asked) return asked.held;
      if (!held || !tr.docChanged) return held;
      const set = held.set.map(tr.mapping, tr.doc), was = held.set.find()[0];
      if (!was || set.find().length) return { ...held, set };
      // The whole text put in again: the same words are still in the same place.
      return was.to <= tr.doc.content.size && tr.doc.textBetween(was.from, was.to, '\n') === held.words ? mark(tr.doc, was.from, was.to, held.words) : { ...held, set };
    },
  },
  props: { decorations: (state) => key.getState(state)?.set },
});

export function holdSelection(editor: Editor, key: PluginKey = KEY): () => void {
  if (editor.isDestroyed) return () => {};
  const { from, to, empty } = editor.state.selection;
  if (empty || editor.state.selection instanceof NodeSelection) return () => {};
  const words = editor.state.doc.textBetween(from, to, '\n');
  if (!key.get(editor.state)) editor.registerPlugin(holder(key));
  const put = (held: Held) => editor.view.dispatch(editor.state.tr.setMeta(key, { held }).setMeta('addToHistory', false));
  const mine = mark(editor.state.doc, from, to, words)!;
  // Another menu may have taken over by the time this one lets go.
  const id = Symbol(); holds.set(editor, new Map(holds.get(editor)).set(key, id));
  put(mine);
  // A menu closes while the editor is still putting in what was chosen from it, so letting go waits until that is in.
  return () => queueMicrotask(() => { if (!editor.isDestroyed && holds.get(editor)?.get(key) === id) put(null); });
}
const holds = new WeakMap<Editor, Map<PluginKey, symbol>>();
