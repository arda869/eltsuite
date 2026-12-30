import { forwardRef, type KeyboardEvent, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { ToolSheet } from '../components/phone/ToolSheet';
import { WinCloseIcon } from '../components/Window';
import { scrollerOf } from '../comments/model';
import { onPhone, usePhone } from '../lib/useMedia';
import './document-windows.css';
import './doc-sheet.css';

/** A window beside the text: Synonyms, Mail merge, the accessibility check. On a phone, a sheet over it. */
export const SideWindow = forwardRef<HTMLElement, { editor: Editor; title: string; /** What Close says. */ close: string; className: string; onClose: () => void; onKeyDown: (e: KeyboardEvent<HTMLElement>) => void; children: ReactNode }>(function SideWindow({ editor, title, close, className, onClose, onKeyDown, children }, ref) {
  if (usePhone()) return <ToolSheet editor={editor} title={title} className={'doc-sheet is-' + className} onClose={onClose}><section ref={ref} className={className}>{children}</section></ToolSheet>;
  return <section ref={ref} className={'document-find ' + className} role="dialog" aria-label={title} onKeyDown={onKeyDown}>
    <div className="document-find-heading"><strong>{title}</strong><button type="button" className="win-x" aria-label={close} data-tip="Close" onClick={onClose}><WinCloseIcon /></button></div>
    {children}
  </section>;
});

/** Back to the text as a window closes. Someone only reading on a phone stays where they were. */
export const backToText = (editor: Editor | null) => { if (editor && (editor.isEditable || !onPhone())) editor.commands.focus(); };

/** Brings a place in the text to the upper part of a phone's screen, clear of a sheet or the keyboard. */
export function bringTo(editor: Editor, pos: number, part = 0.3) {
  const dom = editor.view.nodeDOM(pos), top = dom instanceof HTMLElement ? dom.getBoundingClientRect().top : editor.view.coordsAtPos(pos).top;
  scrollerOf(editor.view.dom as HTMLElement).scrollBy({ top: top - (window.visualViewport?.height ?? window.innerHeight) * part });
}
