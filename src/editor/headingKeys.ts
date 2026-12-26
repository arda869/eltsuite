import type { KeyboardEvent } from 'react';
import type { Editor } from '@tiptap/react';
import { Selection } from '@tiptap/pm/state';
import { EDIT_TASK } from './plainPaste';

// Writing a task without the mouse. Enter goes from the title to the instruction, and from there to the task's text;
// Shift+Enter is still a new line in the instruction. Tab goes title, instruction, text, then “Add a label”, which
// stands beside the title but is needed least, and on to what follows the text. Shift+Tab is the browser's own.
const TABBABLE = 'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]';
const canTab = (el: HTMLElement) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const after = (from: Node, el: Node) => !!(from.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
const editorOf = (el: Element | null) => (el as (HTMLElement & { editor?: Editor }) | null)?.editor;

export function headingKeys(e: KeyboardEvent<HTMLElement>) {
  if (e.nativeEvent.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'Enter' && e.key !== 'Tab')) return;
  const frame = e.currentTarget, at = e.target as HTMLElement, tab = e.key === 'Tab';
  const instruction = frame.querySelector<HTMLElement>('.frame-head .instr-editor');
  const text = frame.querySelector<HTMLElement>('.frame-body .task-editor .ProseMirror');
  const go = (el: HTMLElement | null, end: boolean) => {
    const ed = editorOf(el);
    if (!el || !ed) return;
    e.preventDefault();
    ed.view.dispatch(ed.state.tr.setSelection(end ? Selection.atEnd(ed.state.doc) : Selection.atStart(ed.state.doc)));
    // At once, so a quick typist's next letter goes there; a task at rest needs a moment to open.
    ed.view.focus();
    if (document.activeElement !== el) window.setTimeout(() => ed.isDestroyed || ed.view.focus(), 60);
  };
  if (at.matches('.frame-head input.task-title')) return go(instruction, true);
  if (at === instruction) {
    // At rest the task shows its answers: it opens for writing first.
    text?.dispatchEvent(new Event(EDIT_TASK, { bubbles: true }));
    return go(text, false);
  }
  if (!tab || !text) return;
  const label = frame.querySelector<HTMLElement>('.frame-head .aid-row button');
  if (at === text && !e.defaultPrevented) {
    // Not past anything to fill in further down the text.
    const caret = window.getSelection()?.focusNode ?? text;
    if (!label || [...text.querySelectorAll<HTMLElement>(TABBABLE)].some((el) => after(caret, el) && canTab(el))) return;
    e.preventDefault();
    label.focus();
  } else if (label && at === label) {
    const next = [...document.querySelectorAll<HTMLElement>(TABBABLE)].find((el) => after(text, el) && !text.contains(el) && canTab(el));
    if (next) { e.preventDefault(); next.focus(); }
  }
}
