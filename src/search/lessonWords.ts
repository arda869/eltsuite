import type { JSONContent } from '@tiptap/react';
import { wordFields } from '../lib/lessonFind';

// The words in a lesson, for Search everything: each task's name, instruction and text, and the words in its questions and
// activities. Never a sound's script, and never the teacher's notes. Only plain logic: test/lesson-words.test.mjs.

export type TaskWords = { id: string; text: string };
type Worded = { id: string; title?: string; instructions?: string; content?: JSONContent | null };
/** Longer than any lesson: one record holds 1 MB. */
const MOST = 200_000, TASK = 20_000;

const INLINE = new Set(['text', 'hardBreak']);
function said(n: JSONContent, out: string[]) {
  const line: string[] = [], rest: JSONContent[] = [];
  for (const c of n.content ?? []) {
    if (INLINE.has(c.type ?? '')) line.push(c.type === 'text' ? c.text ?? '' : ' ');
    // A gap in a sentence reads as its answer, where the lesson has it there (a class lesson keeps its answers apart).
    else if (c.type === 'gap' || c.type === 'dropgap') { const [first, ...more] = wordFields(c); line.push(first?.[1] || ' ___ '); out.push(...more.map(([, v]) => v)); }
    else { line.push(' '); rest.push(c); }
  }
  if (line.some((x) => x.trim())) out.push(line.join(''));
  out.push(...wordFields(n).map(([, v]) => v));
  rest.forEach((c) => said(c, out));
}
const tidy = (s: string) => s.replace(/\{\{\d*|\}\}/g, ' ').replace(/\s+/g, ' ').trim();

/** One line for each task, in the lesson's order. A task with no words has none. */
export function lessonWords(tasks: readonly Worded[]): TaskWords[] {
  const out: TaskWords[] = [];
  let left = MOST;
  for (const t of tasks) {
    const title = tidy(t.title ?? ''), parts = [t.instructions ?? ''];
    if (t.content) said(t.content, parts);
    const text = [title, [...new Set(parts.map(tidy).filter(Boolean))].join(' ')].filter(Boolean).join(' · ').slice(0, Math.min(TASK, left));
    if (!text) continue;
    out.push({ id: t.id, text });
    left -= text.length;
    if (left <= 0) break;
  }
  return out;
}
export const sameWords = (a: readonly TaskWords[] | null, b: readonly TaskWords[]) => !!a && a.length === b.length && a.every((t, i) => t.id === b[i].id && t.text === b[i].text);
/** What Search looks through: a line for each task, and which task each line is. */
export const asText = (words: readonly TaskWords[]) => ({ text: words.map((w) => w.text).join('\n'), places: words.map((w) => w.id) });
