import { createContext, useContext, useEffect, useReducer, useSyncExternalStore } from 'react';
import type { Editor } from '@tiptap/react';
import { onPhone } from '../lib/useMedia';
import { drawOnLook } from '../typing/later';

// The lesson's one row of text tools (under its menus, above the task list, the task and the settings).
// The task's own editor puts its formatting bar there (TaskEditor with `row`), and it stays put while you
// edit. An element's own text (an option, a matching pair) and the task's instruction have no bar of their
// own then: while one of them has the cursor, the row's buttons act on it, and the tools that can't apply
// there are disabled, not hidden.

/** Where the row is drawn: given by the lesson page (LessonEditor), null elsewhere. */
export const ToolRowContext = createContext<HTMLElement | null>(null);
export const useToolRow = () => useContext(ToolRowContext);

/** A field the row is acting on: its editor, what it can hold, and its own windows. */
export type RowField = {
  editor: Editor;
  /** As InstrEditor's `tools`: 'all' is the task instruction; 'words' adds a definition and a link to the marks.
   *  'notes' is the teacher's notes under the task: marks, headings, lists and web links. */
  tools: 'all' | 'marks' | 'words' | 'card' | 'notes';
  definition?: () => void;
  link?: () => void;
};

let owner: HTMLElement | null = null;
let field: RowField | null = null;
let version = 0;
const listeners = new Set<() => void>();
const changed = () => {
  version++;
  listeners.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

/** The task editor whose bar is in the row (its `.task-editor` box), or null. */
export function setRowOwner(el: HTMLElement | null) {
  if (owner === el) return;
  owner = el;
  if (!el) field = null;
  changed();
}
export const rowOwner = () => owner;

/** Whether a field's bar belongs in the row: a field inside the row's task (not a card of an
 *  activity, whose bar stays over the card) or in the same task's heading (its instruction). */
export function fieldUsesRow(wrap: HTMLElement | null, tools?: RowField['tools']): boolean {
  const o = owner;
  if (!wrap || !o || !o.isConnected) return false;
  if (o.contains(wrap)) return !wrap.closest('.ca-editor-node, .pick-node');
  // The words of a minigame are typed in its settings, beside the task (src/minigames/MiniFields.tsx).
  if (wrap.closest('.mini-words')) return true;
  // A question's form, in its settings beside the task (a matching's pairs): a bar of its own would cover the row above. A card
  // keeps its bar, which has its picture, and on a phone the settings cover the row.
  if (tools !== 'card' && !onPhone() && wrap.closest('.ar-form')) return true;
  // On a phone there is room for one bar over the keyboard: a card's settings (src/flash/fields.tsx) use the set's.
  if (onPhone() && wrap.closest('.fs-marked')) return true;
  return !!wrap.closest('.frame-head') && !!wrap.closest('.frame-inner')?.contains(o);
}

export function setRowField(f: RowField | null) {
  if (field === f || (f && field && field.editor === f.editor && field.tools === f.tools)) {
    if (f) field = f; // the newest windows, without a redraw
    return;
  }
  field = f;
  changed();
}
/** A field going away (or its editor taking itself out) lets the row act on the task again. */
export function dropRowField(editor: Editor) {
  if (field?.editor === editor) setRowField(null);
}
export const rowField = () => field;

const isGone = (f: RowField) => f.editor.isDestroyed;

/** The field the row is acting on, redrawn as its text and marks change. */
export function useRowField(): RowField | null {
  useSyncExternalStore(subscribe, () => version);
  const f = field && !isGone(field) ? field : null;
  const [, tick] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!f) return;
    const ed = f.editor;
    return drawOnLook(ed, tick);
  }, [f?.editor]); // eslint-disable-line react-hooks/exhaustive-deps
  return f;
}

/** Re-renders when the row's owner or field changes. */
export function useRowVersion() {
  return useSyncExternalStore(subscribe, () => version);
}
