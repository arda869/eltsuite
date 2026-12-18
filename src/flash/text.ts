import type { JSONContent } from '@tiptap/react';

// The text of a card's value, kept free of browser code so the rules that use it can be tested on
// their own (test/flash-cards.test.mjs).
//
// A text field holds plain words, or, when the teacher adds language marks (word stress, sentence
// stress, weak forms, linking, phonemes, grammar labels and the rest of the lesson editor's marks),
// the same rich document the lesson editor makes. The marks are for showing; the words are what a
// learner types.

export type CardValue = string | JSONContent | null;

const BLOCKS = new Set(['paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote']);

export const isDoc = (v: CardValue | undefined): v is JSONContent => !!v && typeof v === 'object';

// Plain text of a value, for the table, search, games and checking answers. With ipa: false, IPA in
// the text is left out: it is there to show how the words sound, never to be typed.
export function plainOf(v: CardValue | undefined, opts: { ipa?: boolean } = {}): string {
  if (!v) return '';
  if (typeof v === 'string') return v.startsWith('data:') ? '' : v;
  const withIpa = opts.ipa !== false;
  const walk = (n: JSONContent): string => {
    if (n.type === 'ipa') return withIpa ? `/${String(n.attrs?.text ?? '')}/` : '';
    if (n.type === 'stress') return ((n.attrs?.syllables as string[]) ?? []).join('');
    if (n.type === 'hardBreak') return ' ';
    // Blocks (paragraphs, list items) go on lines of their own; the pieces of a line run on.
    const kids = n.content ?? [];
    const blocks = kids.some((k) => BLOCKS.has(k.type ?? ''));
    return (n.text ?? '') + kids.map(walk).join(blocks ? '\n' : '');
  };
  return walk(v).replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
}

// True when a document carries anything plain text can't: a mark, or a node such as word stress.
export function hasMarks(doc: JSONContent | null | undefined): boolean {
  if (!doc) return false;
  const walk = (n: JSONContent): boolean => (n.marks?.length ?? 0) > 0 || !['doc', 'paragraph', 'text'].includes(n.type ?? '') || (n.content ?? []).some(walk);
  return walk(doc);
}
