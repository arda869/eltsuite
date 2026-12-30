import { useRef, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../CommandIcons';
import { ToolButton } from '../ToolButton';
import { ToolSheet } from './ToolSheet';
import './writing-bar.css';
import './phone-tool.css';

/** A text tool on a phone, whatever bar it is in: what it offers is a sheet over the text, Back closes only that, and
 *  the text and its keyboard come back. The tools themselves use it (TextColorTool, HighlightTool, ProsodyTool, SymbolTool). */
export function PhoneTool({ editor, label, icon, on, bar, children }: { editor: Editor; label: string; icon: string; on?: boolean; bar?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  // A choice puts the cursor back in the text while its keyboard is held away: let go first, or the keyboard stays away.
  // A tool in a sheet without the text in it (the Class Notebook’s Add) goes back to that sheet.
  const close = () => { setOpen(false); window.setTimeout(() => {
    const over = box.current?.closest('.pho-sheet');
    if (editor.isDestroyed || (over && !over.contains(editor.view.dom))) return;
    editor.view.dom.blur(); editor.commands.focus();
  }, 0); };
  return <span ref={box} className="phone-tool" onKeyDown={(e) => open && e.stopPropagation()}><ToolButton label={label} on={!!on} onClick={() => setOpen(true)}><Glyph icon={icon} bar={bar} /></ToolButton>{open && children(close)}</span>;
}
export const SwatchSheet = ({ editor, title, onClose, children }: { editor: Editor; title: string; onClose: () => void; children: ReactNode }) => <ToolSheet editor={editor} title={title} onClose={onClose}><div className="wtext">{children}</div></ToolSheet>;
