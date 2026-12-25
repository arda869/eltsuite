import type { Editor } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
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
  const words = editor.state.doc.textBetween(from, to, '\n');
  const mark = (doc: Node, a: number, b: number) => DecorationSet.create(doc, [Decoration.inline(a, b, { class: 'pm-held-sel' })]);
  const plugin = new Plugin<DecorationSet>({
    key,
    state: {
      init: (_, state) => mark(state.doc, from, to),
      apply: (tr, set) => {
        const next = set.map(tr.mapping, tr.doc), was = set.find()[0];
        if (!was || next.find().length) return next;
        // A shared document puts its whole text in again when a plugin joins: the same words are still in the same place.
        return was.to <= tr.doc.content.size && tr.doc.textBetween(was.from, was.to, '\n') === words ? mark(tr.doc, was.from, was.to) : next;
      },
    },
    props: { decorations: (state) => key.getState(state) },
  });
  editor.unregisterPlugin(key);
  editor.registerPlugin(plugin);
  // A menu closes while the editor is still putting in what was chosen from it. Letting go of the words at that moment
  // would put the old text back over the new, so it waits until the change is in.
  return () => queueMicrotask(() => { if (!editor.isDestroyed && editor.state.plugins.includes(plugin)) editor.unregisterPlugin(key); });
}
