import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

// The page itself, around the text: clicking these puts the caret in the text. Anything else on the
// page (a button, the ruler, the header and footer zones, a picture's tools) keeps its own click.
const SURFACE = '.cd-page, .pg-desk, .pg-column, .pg-flow-column, .pg-paper, .pg-flow, .pg-sheet, .pg-text, .pg-break, .editor-host, .cd-doc';

/**
 * A click on the page outside the text puts the caret where you would expect, like a word processor:
 * below the last line, at the end (with an empty line to type in if the document ends with a table,
 * a picture or an activity); in the side margins, at the nearest place on that line.
 */
export function clickOnPage(editor: Editor | null, e: React.MouseEvent) {
  if (!editor || !editor.isEditable || e.button !== 0 || e.shiftKey || e.detail > 1) return;
  const target = e.target as HTMLElement | null;
  if (!target || target.closest('.ProseMirror') || !target.matches(SURFACE)) return;
  const view = editor.view;
  const box = view.dom.getBoundingClientRect();
  if (!box.width || !box.height) return;
  e.preventDefault();
  const { doc } = view.state;
  if (e.clientY > box.bottom) {
    const last = doc.lastChild;
    const tr = view.state.tr;
    if (!last || last.type.name !== 'paragraph') tr.insert(doc.content.size, view.state.schema.nodes.paragraph.create());
    tr.setSelection(TextSelection.atEnd(tr.doc));
    view.dispatch(tr.scrollIntoView());
    view.focus();
    return;
  }
  const left = Math.min(Math.max(e.clientX, box.left + 2), box.right - 2);
  const top = Math.min(Math.max(e.clientY, box.top + 2), box.bottom - 2);
  const hit = view.posAtCoords({ left, top });
  if (!hit) return void view.focus();
  try {
    view.dispatch(view.state.tr.setSelection(TextSelection.near(doc.resolve(hit.pos))));
  } catch { /* leave the selection */ }
  view.focus();
}
