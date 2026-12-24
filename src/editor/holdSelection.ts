import type { Editor } from '@tiptap/core';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

// While a menu has the focus, the editor loses its own highlight. This draws the selected text in the
// selection colour until the menu closes, so the teacher still sees what the menu acts on.
const KEY = new PluginKey('heldSelection');

// The words a comment is being written about: held apart, so opening a menu meanwhile doesn't let go of them.
export const COMMENT_HOLD = new PluginKey('heldForComment');
/** Where the held words are now, after any changes to the text round them. */
export function heldRange(editor: Editor, key: PluginKey = KEY): { from: number; to: number } | null {
  const held = (key.getState(editor.state) as DecorationSet | undefined)?.find()[0];
  return held && held.to > held.from ? { from: held.from, to: held.to } : null;
}

export function holdSelection(editor: Editor, key: PluginKey = KEY): () => void {
  if (editor.isDestroyed) return () => {};
  const { from, to, empty } = editor.state.selection;
  if (empty || editor.state.selection instanceof NodeSelection) return () => {};
  const plugin = new Plugin({
    key,
    state: {
      init: (_, state) => DecorationSet.create(state.doc, [Decoration.inline(from, to, { class: 'pm-held-sel' })]),
      apply: (tr, set) => set.map(tr.mapping, tr.doc),
    },
    props: { decorations: (state) => key.getState(state) },
  });
  editor.unregisterPlugin(key);
  editor.registerPlugin(plugin);
  return () => { if (!editor.isDestroyed) editor.unregisterPlugin(key); };
}
