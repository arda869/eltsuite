import { ownOut } from '../emoji/copy';
import { inWords } from '../../functions/emoji/teaching.js';
import { DOMSerializer } from '@tiptap/pm/model';
import type { Editor } from '@tiptap/react';
import { pasteFromClipboard } from '../editor/clipboard';
import { afterChosen } from '../editor/pasteAfter';
import { tell } from '../lib/ask';

export async function documentClipboard(editor: Editor, action: 'copy' | 'cut' | 'paste' | 'plain') {
  try {
    if (action === 'copy' || action === 'cut') {
      const { from, to } = editor.state.selection;
      const original=editor.state.doc;
      if (from === to) return;
      const text = editor.state.doc.textBetween(from, to, '\n', ' ');
      const div = document.createElement('div');
      div.append(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.state.selection.content().content));
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([inWords(text)], { type: 'text/plain' }), 'text/html': new Blob([ownOut(div.innerHTML)], { type: 'text/html' }) })]);
      else await navigator.clipboard.writeText(text);
      if (action === 'cut'&&editor.state.doc.eq(original)&&editor.isEditable) editor.view.dispatch(editor.state.tr.delete(from,to));
    } else {
      editor.view.focus();
      const after = afterChosen(editor.state);
      if (after && action === 'plain') editor.view.dispatch(after);
      if (action === 'paste' && typeof navigator.clipboard.read === 'function') { await pasteFromClipboard(editor.view.dom); return; }
      const text = await navigator.clipboard.readText();
      // The same as Ctrl+Shift+V: words go in where the cursor is, and only a new line starts a new paragraph.
      if (text) editor.view.pasteText(text);
    }
  } catch {
    await tell('Your browser could not access the clipboard. Use the keyboard shortcut for copy, cut or paste. Paste without formatting uses Ctrl+Shift+V (⌘⇧V on Mac).');
  }
}
