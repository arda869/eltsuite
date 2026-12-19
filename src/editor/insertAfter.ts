import type { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';

/**
 * Adding something while a whole part is selected (an activity, a box, a picture) puts it after
 * that part, never in its place: the caret moves to an empty line just after the part first.
 */
export function leaveSelectedNode(e: Editor) {
  const sel = e.state.selection;
  if (!(sel instanceof NodeSelection)) return;
  const { state } = e;
  const tr = state.tr;
  if (sel.node.isInline) {
    tr.setSelection(TextSelection.create(tr.doc, sel.to));
  } else {
    const after = sel.to;
    const next = state.doc.nodeAt(after);
    const paragraph = state.schema.nodes.paragraph;
    if (next?.type === paragraph && next.content.size === 0) {
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
    } else {
      const $after = state.doc.resolve(after);
      if (paragraph && $after.parent.canReplaceWith($after.index(), $after.index(), paragraph)) {
        tr.insert(after, paragraph.create());
        tr.setSelection(TextSelection.create(tr.doc, after + 1));
      } else {
        tr.setSelection(TextSelection.near(tr.doc.resolve(after)));
      }
    }
  }
  e.view.dispatch(tr.scrollIntoView());
}
