import type { Transaction } from '@tiptap/pm/state';

// The words kept for a “/” typed over a selection (fromWords.ts), and how long they stay kept: only for that
// “/” and its own menu. Kept apart from the editor so it can be checked on its own.

export type Held = { from: number; to: number } | null;

/** What follows the words while their “/” is still the one being typed: the space, the “/” and what the
 *  menu takes as its search (the same pattern the menu uses), so the words are let go when the menu is. */
const OWN_SLASH = /^ \/[\p{L}\p{N} -]{0,20}$/iu;

/** The held words after a change: kept only while the caret stays after their “/”, beside the words. */
export function heldAfter(tr: Transaction, held: Held): Held {
  if (!held) return null;
  const from = tr.mapping.map(held.from, 1), to = tr.mapping.map(held.to, -1), { $from, empty } = tr.selection;
  return to > from && empty && $from.pos > to && $from.sameParent(tr.doc.resolve(to)) && OWN_SLASH.test(tr.doc.textBetween(to, $from.pos, undefined, '\ufffc')) ? { from, to } : null;
}

/** What taking a typed “/…” away deletes. The held words count only for their own “/” (it sits one space
 *  after them; Backspace gives the space itself): then the space goes too and `select` is the words to select
 *  again. Any other “/” loses only itself. */
export function slashToClear(held: Held, from: number, to: number): { from: number; to: number; select: Held } {
  const own = !!held && (from === held.to || from === held.to + 1);
  return own ? { from: held.to, to, select: held } : { from, to, select: null };
}
