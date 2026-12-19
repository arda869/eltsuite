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
  return { learner: Object.keys(learner).length ? learner : null, key };
}
