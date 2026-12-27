import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

/**
 * Puts the cursor in a field at once, at its end, at a place in it, or with all its words chosen. The editor's own focus
 * command waits for the next frame: a letter typed before then is lost, and one pressed Enter can be pulled back.
 */
export function cursorIn(editor: Editor, at: number | 'end' | 'all' = 'end') {
  if (editor.isDestroyed) return;
  const { doc } = editor.state, end = TextSelection.atEnd(doc);
  const sel = at === 'end' ? end : at === 'all' ? TextSelection.between(TextSelection.atStart(doc).$from, end.$to) : TextSelection.near(doc.resolve(Math.min(at, doc.content.size)));
  if (!editor.state.selection.eq(sel)) editor.view.dispatch(editor.state.tr.setSelection(sel));
  editor.view.focus();
}
