import type { JSONContent } from '@tiptap/react';

// How long a document is. On its own, so that a count never brings the making of files with it.

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const isCredit = (n: JSONContent) => !!n.attrs?.pictureCredit;

// Words in the document, without the reference list (as assignments count them).
export function documentStats(json: JSONContent) {
  let paragraphs = 0;
  const textOf = (n: JSONContent): string => {
    if (n.type === 'refList' || isCredit(n) || n.marks?.some((m) => m.type === 'suggestDel')) return '';
    if (n.type === 'text') return n.text ?? '';
    if (n.type === 'cite') return ' citation reference ';
    if (n.type === 'inlineMedia' && n.attrs?.media) return `<span>[Video: ${esc(String(n.attrs.title || 'Video'))}]</span>`;
  if (n.type === 'hardBreak') return '\n';
    const text = (n.content ?? []).map(textOf).join('');
    if (n.type === 'paragraph' || n.type === 'heading') { if (text.trim()) paragraphs++; return text + '\n'; }
    return text;
  };
  const text = textOf(json).trim();
  const words = (text.match(/[\p{L}\p{N}]+(?:['’_-][\p{L}\p{N}]+)*/gu) ?? []).length;
  return { words, characters: Array.from(text).length, charactersNoSpaces: Array.from(text.replace(/\s/g, '')).length, paragraphs, readingMinutes: Math.ceil(words / 200) };
}
export const wordCount = (json: JSONContent): number => documentStats(json).words;
