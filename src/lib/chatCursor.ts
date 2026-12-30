import { EditorState } from '@tiptap/pm/state';
import type { Editor } from '@tiptap/react';
import { autoFocusOk, typingIn } from './keys';

// The cursor goes to a chat's message box when the person opens the chat themselves, on a computer: on a phone the
// keyboard would jump up over the messages.

/** The message box of the chat inside this part of the page. */
export const messageBox = (within?: Element | null) => within?.querySelector<HTMLElement>('.chat-editor .ProseMirror[contenteditable="true"]') ?? null;

/** Puts the cursor in the box, after what is written there. */
export function writeAtEnd(el: HTMLElement | null): boolean {
  const box = el as (HTMLElement & { editor?: Editor }) | null;
  if (!box) return false;
  box.editor?.commands.setTextSelection(box.editor.state.doc.content.size);
  box.focus();
  return document.activeElement === box;
}

/** Before a key does anything: what is selected on the page now is what it is for. The browser tells the editor of a new
 *  selection a moment later, and a Delete pressed in that moment would leave the words that had just been selected. */
export function hearSelection(el: HTMLElement | null) {
  const ed = (el as (HTMLElement & { editor?: Editor }) | null)?.editor;
  if (!ed || ed.isDestroyed || ed.view.composing) return;
  (ed.view as unknown as { domObserver: { onSelectionChange(): void } }).domObserver.onSelectionChange();
}

/** Empties the box after a message is sent. It is the same box, so the next letter typed goes in it, and a phone's keyboard
 *  stays up. Undo can't bring the message back into it. */
export function emptyBox(el: HTMLElement | null): boolean {
  const ed = (el as (HTMLElement & { editor?: Editor }) | null)?.editor;
  if (!ed || ed.isDestroyed) return false;
  ed.view.updateState(EditorState.create({ schema: ed.schema, plugins: ed.state.plugins }));
  ed.view.dispatch(ed.state.tr); // whoever follows what is in it hears of it
  return true;
}

/** The same as soon as the box is there, for up to five seconds. It stops once `go` says no, or when they have started
 *  typing somewhere else. Timers, not animation frames: those stop while the window is out of sight. */
export function writeSoon(find: () => HTMLElement | null, go: () => boolean = () => true, done?: () => void) {
  if (!autoFocusOk) return () => {};
  const from = document.activeElement;
  let timer = 0, tries = 0;
  const look = () => {
    if (!go()) return;
    const now = document.activeElement, elsewhere = now !== from && typingIn(now) && now !== find();
    if (elsewhere || writeAtEnd(find()) || ++tries > 100) return done?.();
    timer = window.setTimeout(look, 50);
  };
  timer = window.setTimeout(look, 0);
  return () => window.clearTimeout(timer);
}
