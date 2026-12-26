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
