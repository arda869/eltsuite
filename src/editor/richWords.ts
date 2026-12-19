import { Extension } from '@tiptap/core';
import type { JSONContent } from '@tiptap/react';
export { KEY_FIELDS, splitRichWords } from '../lib/richWordsKey';

// Words with their marks in an element's own fields (a hint, a model answer, a note for learners…),
// typed in the one card editor (src/communicative/CardEditor.tsx). As in the activities' cards
// (src/communicative/richFields.ts), each field keeps its plain words where they always were, so every
// older reader still works (paper, import, SuiteScript, the answer check). With formatting, the same
// words with their marks also go in `richWords[field]`, a document of paragraphs.

/** The elements with fields of their own that can hold formatting. */
export const RICH_WORD_TYPES = ['gap', 'dropgap', 'choice', 'pq', 'match', 'order', 'mcq', 'writing', 'upload', 'reflect', 'board', 'linkCard', 'dictCut', 'survey'];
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
