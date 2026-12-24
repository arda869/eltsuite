import type { Editor } from '@tiptap/core';
import { showUndo } from '../components/UndoToast';

/** Deleting a whole part from its own Delete button says so, with Undo, like deleting a file. */
export function deleteWithUndo(remove: () => void, editor: Editor) {
  remove();
  showUndo('Deleted.', () => { editor.chain().focus().undo().run(); }, true);
}
