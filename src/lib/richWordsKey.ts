import type { JSONContent } from '@tiptap/react';

// The part of an element's formatted fields (src/editor/richWords.ts) that belongs to the answer key.
// No editor code here: the scoring core built for the server reads this file too.

/** Fields that belong to the answer key: learners get them only with their results. */
export const KEY_FIELDS = ['hint', 'feedback', 'model'];

/** The key's part of richWords (hint, feedback, model) and the rest, which stays in the task. */
export function splitRichWords(attrs: Record<string, unknown> | undefined | null): { learner: Record<string, JSONContent> | null; key: Record<string, JSONContent> } {
  const all = (attrs?.richWords as Record<string, JSONContent> | null | undefined) ?? {};
  const learner: Record<string, JSONContent> = {};
  const key: Record<string, JSONContent> = {};
  for (const [k, v] of Object.entries(all)) (KEY_FIELDS.includes(k.split('.')[0]) ? key : learner)[k] = v;
  return { learner: sortedRich(Object.keys(learner).length ? learner : null), key };
}

/** The richWords key of one part of a list that learners may see in another order (a word to sort, a
 * sentence to put in order): the list's name and the part's own words, so the marks follow the words
 * wherever they go, and the key tells a learner nothing the words don't. Parts that are right and parts
 * that are wrong (a distractor) share one list name, so neither is told apart. */
export const wordKey = (list: string, words: string) => `${list}:${String(words ?? '').trim()}`;

/** The learners' part of richWords in a fixed order, so the order fields were typed in tells nothing. */
export function sortedRich(rich: Record<string, JSONContent> | null): Record<string, JSONContent> | null {
  return rich ? Object.fromEntries(Object.entries(rich).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : null;
}
