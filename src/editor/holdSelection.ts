import type { Editor } from '@tiptap/core';
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

// While a menu has the focus, the editor loses its own highlight. This draws the selected text in the
// selection colour until the menu closes, so the teacher still sees what the menu acts on.
const KEY = new PluginKey('heldSelection');

export function holdSelection(editor: Editor): () => void {
  if (editor.isDestroyed) return () => {};
  const { from, to, empty } = editor.state.selection;
  if (empty || editor.state.selection instanceof NodeSelection) return () => {};
  const plugin = new Plugin({
    key: KEY,
    state: {
      init: (_, state) => DecorationSet.create(state.doc, [Decoration.inline(from, to, { class: 'pm-held-sel' })]),
      apply: (tr, set) => set.map(tr.mapping, tr.doc),
    },
    props: { decorations: (state) => KEY.getState(state) },
  });
  editor.unregisterPlugin(KEY);
  editor.registerPlugin(plugin);
  return () => { if (!editor.isDestroyed) editor.unregisterPlugin(KEY); };
}
