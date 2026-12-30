import { useEffect, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { holdSelection } from '../../editor/holdSelection';
import { PhoneSheet } from './PhoneSheet';
import '../../collab/doc-sheet.css';

/** While a sheet works on the text, the keyboard stays away and the words chosen stay marked. */
export function useQuietText(editor: Editor, on = true) {
  useEffect(() => {
    if (!on || editor.isDestroyed) return;
    const dom = editor.view.dom as HTMLElement, was = dom.getAttribute('inputmode');
    dom.setAttribute('inputmode', 'none');
    return () => { if (was) dom.setAttribute('inputmode', was); else dom.removeAttribute('inputmode'); };
  }, [editor, on]);
  useEffect(() => (on ? holdSelection(editor) : undefined), [editor, on]);
}

/** What a tool of a computer's toolbar opens, as a sheet over the text it works on. */
export function ToolSheet({ editor, title, sub, className = '', onClose, children }: { editor: Editor; title: string; sub?: string; className?: string; onClose: () => void; children: ReactNode }) {
  useQuietText(editor);
  return <PhoneSheet title={title} sub={sub} clear className={'tool-sheet ' + className} onClose={onClose}>{children}</PhoneSheet>;
}
