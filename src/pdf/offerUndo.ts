import type { Editor } from '@tiptap/core';
import { yUndoPluginKey } from 'y-prosemirror';
import type * as Y from 'yjs';
import { showUndo, undone } from '../components/UndoToast';

type Steps = Pick<Y.UndoManager, 'undoStack' | 'stopCapturing'> & { on: (name: never, f: () => void) => void; off: (name: never, f: () => void) => void };
const EVENTS = ['stack-item-added', 'stack-item-popped', 'stack-item-updated', 'stack-cleared'] as never[];

/** Calls `gone` once the newest step isn't the one it is now: something else was done, or this was undone another way. */
export function whileNewest(um: Steps, gone: () => void): () => void {
  um.stopCapturing(); // what comes next is a step of its own
  const mine = um.undoStack[um.undoStack.length - 1];
  const stop = () => EVENTS.forEach((e) => um.off(e, check));
  const check = () => { if (um.undoStack[um.undoStack.length - 1] !== mine) { stop(); gone(); } };
  EVENTS.forEach((e) => um.on(e, check));
  return stop;
}

/** “Page 3 deleted.” with Undo, for what was just done to the PDF. Undo goes back one step, so the notice goes as soon as
 *  there is a newer one: its Undo would undo that instead. The bar's own Undo still goes back through them all. */
export function offerUndo(editor: Editor, message: string) {
  const um = yUndoPluginKey.getState(editor.state)?.undoManager as unknown as Steps | undefined;
  if (!um?.undoStack.length) return;
  const undo = () => { stop(); if (!editor.isDestroyed) editor.commands.undo(); };
  const stop = whileNewest(um, () => undone(undo));
  showUndo(message, undo);
}
