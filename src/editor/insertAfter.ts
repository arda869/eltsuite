import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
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

// Elements with writing of their own on the page: a box, a reveal box, picture panels and speech bubbles, a diagram.
const HOLDS_WRITING = new Set(['textBox', 'reveal', 'picturePanels', 'diagram']);
/** Something just added that has writing of its own gets the cursor, in its first empty line or at the end of its
 *  first line, so what is typed next goes in it and not under it. `before`: the document as it was. */
export function writeInNew(e: Editor, before: PMNode) {
  const { doc, selection } = e.state;
  if (doc === before || !(selection instanceof TextSelection)) return;
  const from = before.content.findDiffStart(doc.content);
  if (from === null) return;
  let at = -1;
  doc.nodesBetween(Math.min(from, selection.from), selection.to, (n, pos) => {
    if (at < 0 && pos >= from && pos < selection.from && HOLDS_WRITING.has(n.type.name)) at = pos;
    return at < 0;
  });
  const made = at < 0 ? null : doc.nodeAt(at);
  // One that puts the cursor in itself keeps it where it is.
  if (!made || selection.from < at + made.nodeSize) return;
  let first = -1, empty = -1;
  made.descendants((n, pos) => {
    if (n.isTextblock) { if (first < 0) first = pos; if (empty < 0 && !n.content.size) empty = pos; }
    return !n.isTextblock && empty < 0;
  });
  const line = empty >= 0 ? empty : first;
  if (line < 0) return;
  const start = at + 1 + line + 1;
  e.view.dispatch(e.state.tr.setSelection(TextSelection.create(doc, start + (doc.nodeAt(start - 1)?.content.size ?? 0))));
}
