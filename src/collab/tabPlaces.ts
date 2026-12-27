import type { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import type * as Y from 'yjs';
import { scrollerOf } from '../comments/model';
import { holdPlace, placeNow, type Rel } from './heldPlace';
import { undoOf } from './word/paragraphStyle';

// Each tab keeps its own place while the document is open: how far down it was, where the cursor was, and what Undo
// can take back. Opening another tab makes a new editor, which knew none of it.
export type TabPlace = { top: number; from: Rel | null; to: Rel | null; undo: Y.UndoManager['undoStack']; redo: Y.UndoManager['redoStack'] };
const managerOf = (editor: Editor) => undoOf(editor) as unknown as Y.UndoManager | undefined;

/** Call while the tab's editor is still there. */
export function placeOf(editor: Editor, host: HTMLElement | null): TabPlace {
  const { anchor, head } = editor.state.selection, undo = managerOf(editor);
  return { top: host ? scrollerOf(host).scrollTop : 0, from: holdPlace(editor, anchor), to: holdPlace(editor, head), undo: [...(undo?.undoStack ?? [])], redo: [...(undo?.redoStack ?? [])] };
}
/** The cursor and Undo of a tab opened again. What others wrote meanwhile has moved the cursor with its words. */
export function takeUpAgain(editor: Editor, place: TabPlace) {
  const undo = managerOf(editor), { doc } = editor.state;
  if (undo && !undo.undoStack.length && !undo.redoStack.length) { undo.undoStack.push(...place.undo); undo.redoStack.push(...place.redo); }
  const from = placeNow(editor, place.from), to = placeNow(editor, place.to);
  if (from !== null && to !== null) editor.view.dispatch(editor.state.tr.setSelection(TextSelection.between(doc.resolve(from), doc.resolve(to))).setMeta('addToHistory', false));
}
