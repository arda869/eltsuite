import type { JSONContent } from '@tiptap/core';
import { isQuestion } from './questions';

// Making a version of a task easier without writing it again: fewer of its questions.
// The first ones stay, because a teacher usually starts with the easiest.

const some = (n: JSONContent, test: (n: JSONContent) => boolean): boolean => test(n) || !!n.content?.some((c) => some(c, test));
const asks = (n: JSONContent) => some(n, isQuestion);
/** A question that stands on lines of its own, so it can go without leaving a hole in a text. */
const ALONE = ['mcq', 'choice', 'match', 'order', 'writing', 'upload', 'pronunciation', 'pq', 'tt'];
const alone = (n: JSONContent) => (n.type === 'listItem' && asks(n)) || (isQuestion(n) && ALONE.includes(n.type ?? ''));

function each(n: JSONContent, test: (n: JSONContent) => boolean, out: JSONContent[] = []): JSONContent[] {
  if (test(n)) out.push(n); else n.content?.forEach((c) => each(c, test, out));
  return out;
}
const pairs = (n: JSONContent) => (n.type === 'match' && Array.isArray(n.attrs?.pairs) ? n.attrs.pairs.length : 0);
/** How many numbers a question takes: a matching set has one for each pair. */
const numbers = (n: JSONContent) => pairs(n) || 1;

/** The task with about half its questions, and how many stay; null when it has too few to take any out. */
export function fewerQuestions(content: JSONContent): { content: JSONContent; kept: number; of: number; gaps?: boolean } | null {
  const own = each(content, alone);
  const of = own.reduce((t, n) => t + numbers(n), 0);
  if (own.length >= 3) {
    const stay = new Set<JSONContent>();
    let kept = 0;
    for (const n of own) if (kept < Math.ceil(of / 2)) { stay.add(n); kept += numbers(n); }
    if (stay.size === own.length) return null;
    const walk = (n: JSONContent): JSONContent | null => {
      if (alone(n)) return stay.has(n) ? n : null;
      if (!n.content) return n;
      const inside = n.content.map(walk).filter((c): c is JSONContent => !!c);
      // A list left with nothing in it goes too.
      return !inside.length && n.content.length ? (n.type === 'doc' ? { ...n, content: [{ type: 'paragraph' }] } : null) : { ...n, content: inside };
    };
    return { content: walk(content)!, kept, of };
  }
  // Gaps in a running text: every second one shows its word, so the text still reads.
  const gap = (n: JSONContent) => isQuestion(n) && n.type === 'gap' && !!String(n.attrs?.answers?.[0] ?? '').trim();
  const gaps = each(content, gap).length;
  if (gaps < 3) {
    // One matching question: fewer pairs.
    const most = Math.max(0, ...own.map(pairs));
    if (most < 4) return null;
    const cut = (n: JSONContent): JSONContent => (pairs(n) === most ? { ...n, attrs: { ...n.attrs, pairs: n.attrs!.pairs.slice(0, Math.ceil(most / 2)) } } : n.content ? { ...n, content: n.content.map(cut) } : n);
    return { content: cut(content), kept: Math.ceil(most / 2), of: most };
  }
  let seen = 0;
  const fill = (n: JSONContent): JSONContent => (gap(n) ? (seen++ % 2 ? { type: 'text', text: String(n.attrs!.answers[0]).trim() } : n) : n.content ? { ...n, content: n.content.map(fill) } : n);
  return { content: fill(content), kept: Math.ceil(gaps / 2), of: gaps, gaps: true };
}

/** Whether the task's gaps could do with a box of their words: it has some, and no box yet. */
export const wantsWordBox = (content: JSONContent) =>
  each(content, (n) => isQuestion(n) && n.type === 'gap' && !!String(n.attrs?.answers?.[0] ?? '').trim()).length >= 2 && !some(content, (n) => n.type === 'textBox' && n.attrs?.label === 'Word box');
