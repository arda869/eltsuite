import type { JSONContent } from '@tiptap/react';
import { ADD_CARDS, addName, realKinds } from '../../editor/addCatalogue';
import { newMatch, newOrder } from '../../editor/blocks';
import { newChoice } from '../../editor/nodes';
import { IN_SENTENCE } from './ask';

// The kinds of question the question window offers, by the keys of the Add window (editor/addCatalogue.ts).

export type AskKind = { key: string; name: string; icon: string };
/** The kinds with a button of their own. */
export const FRONT: AskKind[] = [
  { key: 'radio', name: 'Multiple choice', icon: 'choice' },
  { key: 'gap', name: 'Gap', icon: 'gap' },
  { key: 'match', name: 'Matching', icon: 'matching' },
  { key: 'order', name: 'Put in order', icon: 'inOrder' },
];
/** Anything else the Add window has for a message. */
export const ANYTHING = '__more';
/** The rest of the questions, under More. */
export const REST: string[] = [...ADD_CARDS.filter((c) => c.group === 'questions').flatMap((c) => realKinds(c).map((k) => k.key)).filter((k) => !FRONT.some((f) => f.key === k)), 'writing'];
export const kindName = (key: string) => FRONT.find((f) => f.key === key)?.name ?? (key === ANYTHING ? 'Something else' : addName(key));

/** What a kind starts with, under the question's words; null when the editor adds the element itself (`add`). */
export function startOf(kind: string, stem: JSONContent[]): JSONContent | null {
  const line: JSONContent = stem[0] ?? { type: 'paragraph' };
  if (kind === 'radio') return { type: 'doc', content: [line, { type: 'paragraph', content: [newChoice('radio', ['', '', ''])] }] };
  if (kind === 'match') return { type: 'doc', content: [line, newMatch()] };
  if (kind === 'order') return { type: 'doc', content: [line, newOrder()] };
  return IN_SENTENCE.includes(kind) || kind === ANYTHING ? { type: 'doc', content: [line] } : null;
}
