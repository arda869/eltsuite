import { Extension } from '@tiptap/core';
import type { JSONContent } from '@tiptap/react';
import { wordKey } from '../lib/richWordsKey';
export { KEY_FIELDS, splitRichWords, wordKey } from '../lib/richWordsKey';

// Words with their marks in an element's own fields (a hint, a model answer, a note for learners…),
// typed in the one card editor (src/communicative/CardEditor.tsx). As in the activities' cards
// (src/communicative/richFields.ts), each field keeps its plain words where they always were, so every
// older reader still works (paper, import, pasted text, the answer check). With formatting, the same
// words with their marks also go in `richWords[field]`, a document of paragraphs.

/** The elements with fields of their own that can hold formatting. */
export const RICH_WORD_TYPES = ['gap', 'dropgap', 'choice', 'pq', 'match', 'order', 'mcq', 'writing', 'upload', 'reflect', 'board', 'linkCard', 'dictCut', 'survey', 'wordbank', 'clock', 'calendar', 'subTask', 'reveal', 'cueCards', 'definition', 'tt', 'dialogue', 'dialogueLine', 'timeline', 'chart', 'map', 'diagram', 'diagramCell', 'picture', 'subst', 'flashDeck', 'speakingPractice'];
const parse = (v: string | null) => {
  try {
    const d = JSON.parse(v || 'null');
    return d && typeof d === 'object' ? d : null;
  } catch {
    return null;
  }
};

export const ElementRichWords = Extension.create({
  name: 'elementRichWords',
  addGlobalAttributes() {
    return [{
      types: RICH_WORD_TYPES,
      attributes: {
        richWords: {
          default: null,
          parseHTML: (el: HTMLElement) => parse(el.getAttribute('data-rich-words')),
          renderHTML: (a: { richWords?: unknown }) => (a.richWords ? { 'data-rich-words': JSON.stringify(a.richWords) } : {}),
        },
      },
    }];
  },
});

type Attrs = Record<string, unknown> | undefined | null;
/** A field's words with their marks, or null when they are plain (or the plain words changed since). */
export function richWordsOf(attrs: Attrs, key: string): JSONContent | null {
  const d = (attrs?.richWords as Record<string, JSONContent> | null | undefined)?.[key];
  return d && typeof d === 'object' && Array.isArray(d.content) && d.content.length ? d : null;
}
/** The element's richWords with one field set (or taken away when its words are plain). */
export function withRichWords(attrs: Attrs, key: string, doc: JSONContent | null): Record<string, JSONContent> | null {
  const next = { ...((attrs?.richWords as Record<string, JSONContent> | null | undefined) ?? {}) };
  if (doc) next[key] = doc;
  else delete next[key];
  return Object.keys(next).length ? next : null;
}
/** After a part of a list is added (delta 1) or taken away (delta -1) at `at`, the marks of the parts
 * after it move with them (`options.2` becomes `options.3`). */
export function shiftRichList(rich: unknown, prefix: string, at: number, delta: 1 | -1): Record<string, JSONContent> | null {
  const out: Record<string, JSONContent> = {};
  for (const [k, v] of Object.entries((rich as Record<string, JSONContent> | null | undefined) ?? {})) {
    const m = k.startsWith(prefix + '.') ? /^(\d+)$/.exec(k.slice(prefix.length + 1)) : null;
    if (!m) { out[k] = v; continue; }
    const i = Number(m[1]);
    if (delta < 0 && i === at) continue;
    out[`${prefix}.${i >= at && delta > 0 ? i + 1 : i > at && delta < 0 ? i - 1 : i}`] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** After a part of a list moves, the marks of every part go where it went. */
export function moveRichList(rich: unknown, prefix: string, from: number, to: number): Record<string, JSONContent> | null {
  const out: Record<string, JSONContent> = {};
  for (const [k, v] of Object.entries((rich as Record<string, JSONContent> | null | undefined) ?? {})) {
    const m = k.startsWith(prefix + '.') ? /^(\d+)$/.exec(k.slice(prefix.length + 1)) : null;
    out[m ? `${prefix}.${placeAfter(Number(m[1]), from, to)}` : k] = v;
  }
  return Object.keys(out).length ? out : null;
}
/** Where the part at `i` is once the one at `from` has moved to `to`. */
export const placeAfter = (i: number, from: number, to: number) => (i === from ? to : i > from && i <= to ? i - 1 : i < from && i >= to ? i + 1 : i);
/** A multiple choice with one option moved: its right answers, feedback and marks go with it. */
export function movedOption(attrs: Record<string, unknown>, from: number, to: number) {
  const move = <T>(list: T[]) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; };
  const options = (attrs.options ?? []) as string[], feedback = [...((attrs.optFeedback ?? []) as string[])], right = attrs.correct;
  while (feedback.length && feedback.length < options.length) feedback.push('');
  return {
    options: move(options), optFeedback: move(feedback),
    correct: Array.isArray(right) ? right.map((i: number) => placeAfter(i, from, to)).sort((a, b) => a - b) : typeof right === 'number' && right >= 0 ? placeAfter(right, from, to) : right,
    richWords: moveRichList(moveRichList(attrs.richWords, 'options', from, to), 'feedback', from, to),
  };
}

/** A list part's words with their marks (see wordKey), or null. */
export const richWordOf = (attrs: Attrs, list: string, words: string) => richWordsOf(attrs, wordKey(list, words));
/** The element's richWords after one list part changed from `was` to `now` (its marks in `doc`). The old
 * words' marks go unless another part still has the same words. */
export function withRichWord(attrs: Attrs, list: string, was: string, now: string, doc: JSONContent | null, others: string[] = []): Record<string, JSONContent> | null {
  const old = wordKey(list, was), next = wordKey(list, now);
  let rich = (attrs?.richWords as Record<string, JSONContent> | null | undefined) ?? null;
  if (old !== next && !others.some((o) => wordKey(list, o) === old)) rich = withRichWords({ richWords: rich }, old, null);
  return withRichWords({ richWords: rich }, next, doc);
}
/** The element's richWords keeping, of one list, only the parts still in it. */
export function keepRichWords(attrs: Attrs, list: string, parts: string[]): Record<string, JSONContent> | null {
  const keep = new Set(parts.map((p) => wordKey(list, p)));
  const out = Object.fromEntries(Object.entries((attrs?.richWords as Record<string, JSONContent> | null | undefined) ?? {}).filter(([k]) => !k.startsWith(list + ':') || keep.has(k)));
  return Object.keys(out).length ? out : null;
}
