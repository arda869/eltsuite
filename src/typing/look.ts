import type { EditorState, Transaction } from '@tiptap/pm/state';

// What a bar, a menu or a pane shows of the text: the kind of paragraph the cursor is in, its marks, where it is.
// A letter typed among others changes none of it, so nothing but the text itself has to be drawn again for it.

type Marks = readonly { eq: (other: never) => boolean }[] | null | undefined;
const sameMarks = (a: Marks, b: Marks) => a === b || (!!a && !!b && a.length === b.length && a.every((m, i) => m.eq(b[i] as never)));

/** The cursor stands in the same paragraph with the same look around it as before; at most, letters came or went. */
export function sameLook(a: EditorState, b: EditorState): boolean {
  if (a === b) return true;
  const s = a.selection, t = b.selection;
  if (a.schema !== b.schema || !s.empty || !t.empty || !('$cursor' in s && s.$cursor) || !('$cursor' in t && t.$cursor)) return false;
  const x = s.$from, y = t.$from;
  if (x.depth !== y.depth || !sameMarks(a.storedMarks, b.storedMarks) || a.doc.childCount !== b.doc.childCount) return false;
  for (let d = 0; d <= x.depth; d++) {
    const p = x.node(d), q = y.node(d);
    if (p.type !== q.type || p.attrs !== q.attrs || p.childCount !== q.childCount || (d && (x.start(d) !== y.start(d) || x.index(d - 1) !== y.index(d - 1)))) return false;
  }
  // The first letter of an empty line, or the last to go, changes what stands beside it.
  return !!x.parent.content.size === !!y.parent.content.size && sameMarks(x.marks(), y.marks());
}

/** Undo and Redo there to be used: 0 to 3. The step a letter joins is not one of its own. */
export function undoable(state: EditorState): number {
  for (const p of state.plugins) {
    const key = (p as unknown as { key: string }).key;
    if (!/^(history|y-undo)\$/.test(key)) continue;
    const s = p.getState(state) as { done?: { eventCount: number }; undone?: { eventCount: number }; undoManager?: { undoStack: unknown[]; redoStack: unknown[] } } | undefined;
    return s?.undoManager ? (s.undoManager.undoStack.length ? 1 : 0) + (s.undoManager.redoStack.length ? 2 : 0) : (s?.done?.eventCount ? 1 : 0) + (s?.undone?.eventCount ? 2 : 0);
  }
  return 0;
}

/** Only where somebody's cursor is: drawn in the text by itself. */
export const onlyCursors = (tr: Transaction) => !tr.docChanged && !tr.selectionSet && !tr.storedMarksSet && Object.keys((tr as unknown as { meta: Record<string, unknown> }).meta).every((k) => /^yjs-cursor\$|^addToHistory$/.test(k)) && !!Object.keys((tr as unknown as { meta: object }).meta).length;

type Json = { type?: string; text?: string; attrs?: unknown; marks?: unknown; content?: Json[] };
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Two texts that differ only in their letters: the same parts, in the same order, with the same settings. */
export function sameParts(a: Json | null | undefined, b: Json | null | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.type !== b.type || !same(a.attrs, b.attrs) || !same(a.marks, b.marks) || a.content?.length !== b.content?.length || !a.text !== !b.text) return false;
  return !a.content || a.content.every((x, i) => sameParts(x, b.content![i]));
}
