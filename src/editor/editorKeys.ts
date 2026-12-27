import { useEffect, useRef } from 'react';
import { Selection } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { inField } from '../lib/keys';
import { pressed } from '../lib/shortcuts';

// The editor shortcuts every rich editor shares (lessons, shared documents, PD notes, messages):
// Ctrl+K links the selected words, Alt+↑/↓ (⌃⌘↑/↓ on a Mac) moves the paragraph or box the cursor is in.
// Keys typed in a question's own fields (an answer box, a title) are left alone.
export function useEditorKeys(editor: Editor | null, onLink?: () => boolean, move = true) {
  const link = useRef(onLink);
  link.current = onLink;
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || inField(e)) return;
      if (pressed(e, 'link')) {
        // With words selected (or the cursor in a link), Ctrl/⌘K means a link. Otherwise it opens Search, as everywhere.
        if (link.current?.()) e.preventDefault();
        return;
      }
      const dir = !move ? 0 : pressed(e, 'moveUp') ? -1 : pressed(e, 'moveDown') ? 1 : 0;
      if (dir && moveBlock(editor, dir)) e.preventDefault();
    };
    dom.addEventListener('keydown', key);
    return () => dom.removeEventListener('keydown', key);
  }, [editor, move]);
}

// Move the paragraph or box the cursor is in up (-1) or down (1): its keys and Edit › Move up/down.
export function moveBlock(editor: Editor, dir: -1 | 1): boolean {
  if (!editor.isEditable) return false;
  const { state } = editor;
  const index = state.selection.$from.index(0);
  const doc = state.doc;
  const j = index + dir;
  if (j < 0 || j >= doc.childCount) return false;
  const a = doc.child(Math.min(index, j));
  const b = doc.child(Math.max(index, j));
  let pos = 0;
  for (let k = 0; k < Math.min(index, j); k++) pos += doc.child(k).nodeSize;
  const tr = state.tr.replaceWith(pos, pos + a.nodeSize + b.nodeSize, [b, a]);
  const offset = state.selection.from - (pos + (index < j ? 0 : a.nodeSize));
  const newStart = index < j ? pos + b.nodeSize : pos;
  try {
    tr.setSelection(Selection.near(tr.doc.resolve(Math.max(0, Math.min(tr.doc.content.size, newStart + offset)))));
  } catch {
    /* keep the cursor where it lands */
  }
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}
