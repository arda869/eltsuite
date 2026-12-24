import type { JSONContent } from '@tiptap/core';
import { listLabel } from './listLabel';
import { olStarts } from './olNumbers';
import { numberQuestions } from './questionNumbers';
import { isAnswered, questionIds, type Responses } from './questions';

// What a question is called beside its task (the answers pane, one learner's answers): the number the
// task itself shows. A matching set is “2–4”, two gaps in line 3 are “3a” and “3b”, and something with
// no number in the task (files to hand in, a game) has its own word, so “Question 3” is one thing only.
export type QuestionName = { short: string; long: string };
const WORDS: Record<string, string> = { reflect: 'Reflect', upload: 'Files', tt: 'Table', miniGame: 'Game' };

export function questionNames(content: JSONContent | null | undefined): Record<string, QuestionName> {
  const doc = content ?? null, qs = questionIds(doc), { numbers, listed, subOf } = numberQuestions(doc), starts = olStarts(doc);
  // The numbered line each question is in, with its part's letter if the task has parts.
  const lineOf: Record<string, string> = {}, partOf: Record<string, string> = {};
  let parts = 0;
  const walk = (n: JSONContent, line: string, part: string) => {
    if (n.type === 'subTask') part = listLabel(++parts, 'a');
    if (n.attrs?.id) { lineOf[n.attrs.id] = line; partOf[n.attrs.id] = part; }
    n.content?.forEach((c, i) => walk(c, n.type === 'orderedList' ? listLabel((starts.get(n) ?? 1) + i, String(n.attrs?.listType ?? '1')) : n.type === 'bulletList' ? '' : line, part));
  };
  if (doc) walk(doc, '', '');
  const seen: Record<string, number> = {};
  return Object.fromEntries(qs.map((q) => {
    const n = numbers[q.id];
    if (n === undefined && qs.length > 1) {
      const word = WORDS[q.type] ?? 'Other', same = qs.filter((x) => (WORDS[x.type] ?? 'Other') === word && numbers[x.id] === undefined).length;
      const name = same > 1 ? `${word} ${(seen[word] = (seen[word] ?? 0) + 1)}` : word;
      return [q.id, { short: name, long: name }];
    }
    const line = lineOf[q.id] && (listed.has(q.id) || subOf[q.id]) ? partOf[q.id] + lineOf[q.id] + (subOf[q.id] ?? '') : '';
    if (line) return [q.id, { short: line, long: `Question ${line}` }];
    const first = n ?? 1, last = first + rowsOfQuestion(doc, q.id) - 1;
    return [q.id, last > first ? { short: `${first}–${last}`, long: `Questions ${first}–${last}` } : { short: String(first), long: `Question ${first}` }];
  }));
}

const find = (n: JSONContent | null, id: string): JSONContent | null => {
  if (!n || n.attrs?.id === id) return n;
  for (const c of n.content ?? []) { const got = find(c, id); if (got) return got; }
  return null;
};
/** How many of the task's numbers a question takes: a matching set has one for each row. */
const rowsOfQuestion = (doc: JSONContent | null, id: string) => {
  const n = find(doc, id), a = n?.attrs;
  return n?.type === 'match' ? Math.max(1, (a?.left ?? a?.pairs ?? []).length) : n?.type === 'pq' && a?.kind === 'matching' ? Math.max(1, (a.data?.statements ?? []).length) : 1;
};

/** “3 of 5 answered”, counted the way the task is numbered: each row of a matching set is one.
 * `drawn`: with it, only the questions on cards drawn so far count (questionIds). */
export function answeredOf(content: JSONContent | null | undefined, responses: Responses | null | undefined, drawn?: Responses): { answered: number; of: number } {
  const doc = content ?? null;
  return questionIds(doc, drawn).reduce((sum, q) => {
    const rows = rowsOfQuestion(doc, q.id), r = responses?.[q.id];
    const done = rows > 1 && Array.isArray(r) ? r.slice(0, rows).filter((x) => typeof x === 'number' && x >= 0).length : isAnswered(r) ? rows : 0;
    return { answered: sum.answered + done, of: sum.of + rows };
  }, { answered: 0, of: 0 });
}
