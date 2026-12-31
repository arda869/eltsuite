import type { JSONContent } from '@tiptap/core';

// What a screen reader says for a question inside a sentence: its number, and a few of the words around it. Tabbing
// from gap to gap, “Question 1” alone says nothing about what is missing.

const BEFORE = 5, AFTER = 4;
const IN_LINE = ['gap', 'dropgap', 'choice'];

/** The words beside each question in a sentence, as “I … to Tokyo twice”. A question with no words by it has none. */
export function gapWords(content: JSONContent | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  const line = (block: JSONContent) => {
    const parts: (string | { id: string })[] = [''];
    const read = (n: JSONContent) => {
      if (IN_LINE.includes(n.type ?? '')) parts.push({ id: String(n.attrs?.id ?? '') }, '');
      else if (n.type === 'hardBreak') parts.push('\n');
      else if (n.type === 'text') parts.push(n.text ?? '');
      else n.content?.forEach(read);
    };
    block.content?.forEach(read);
    parts.forEach((p, at) => {
      if (typeof p === 'string' || !p.id) return;
      // As far as the next question, the end of the line or the end of the sentence.
      let left = '', right = '';
      for (let i = at - 1; i >= 0 && typeof parts[i] === 'string' && parts[i] !== '\n'; i--) left = parts[i] + left;
      for (let i = at + 1; i < parts.length && typeof parts[i] === 'string' && parts[i] !== '\n'; i++) right += parts[i];
      const before = words(left.split(/[.!?]\s+/).at(-1) ?? ''), after = words(/^.*?[.!?](?=\s|$)/s.exec(right)?.[0] ?? right);
      if (!before.length && !after.length) return;
      out[p.id] = [...before.slice(-BEFORE), '…', ...after.slice(0, AFTER)].join(' ');
    });
  };
  const walk = (n: JSONContent) => { if (n.type === 'paragraph' || n.type === 'heading') line(n); n.content?.forEach(walk); };
  if (content) walk(content);
  return out;
}
/** Words only: a lone mark (“,”, “–”) isn't one. */
const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
