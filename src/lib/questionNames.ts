import type { JSONContent } from '@tiptap/core';
import { listLabel } from './listLabel';
import { numberQuestions, rowsOf, saidNumber } from './questionNumbers';
import { isAnswered, isGame, questionIds, type Responses } from './questions';
import { shownAnswers } from './keptPlaces';
import { NO_SOUND } from './pack';

// What a question is called beside its task (the answers pane, one learner's answers): the number the
// task itself shows. A matching set is “2–4”, two gaps in line 3 are “3a” and “3b” (the line shows only its
// 3, so in words they are its first and second answer), and something with
// no number in the task (files to hand in, a game) has its own word, so “Question 3” is one thing only.
export type QuestionName = { short: string; long: string };
const WORDS: Record<string, string> = { reflect: 'Reflect', upload: 'Files', pronunciation: 'Pronunciation', tt: 'Table', miniGame: 'Game' };

export function questionNames(content: JSONContent | null | undefined): Record<string, QuestionName> {
  const doc = content ?? null, qs = questionIds(doc), q0 = numberQuestions(doc), { numbers, lines } = q0;
  // The letter of the part each question is in, if the task has parts.
  const partOf: Record<string, string> = {};
  let parts = 0;
  const walk = (n: JSONContent, part: string) => {
    if (n.type === 'subTask') part = listLabel(++parts, 'a');
    if (n.attrs?.id) partOf[n.attrs.id] = part;
    n.content?.forEach((c) => walk(c, part));
  };
  if (doc) walk(doc, '');
  const seen: Record<string, number> = {};
  return Object.fromEntries(qs.map((q) => {
    const n = numbers[q.id];
    if (n === undefined && qs.length > 1) {
      const word = WORDS[q.type] ?? 'Other', same = qs.filter((x) => (WORDS[x.type] ?? 'Other') === word && numbers[x.id] === undefined).length;
      const name = same > 1 ? `${word} ${(seen[word] = (seen[word] ?? 0) + 1)}` : word;
      return [q.id, { short: name, long: name }];
    }
    const line = lines[q.id], part = partOf[q.id] ?? '';
    if (line) return [q.id, { short: part + line.label + (line.of > 1 ? 'abcdefghijklmnopqrstuvwxyz'[line.at % 26] : ''), long: `Question ${part}${line.label ? saidNumber(q0, q.id) : ''}` }];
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
const rowsOfQuestion = (doc: JSONContent | null, id: string) => { const n = find(doc, id); return n ? rowsOf(n) : 1; };

/** “3 of 5 answered”, counted the way the task is numbered: each row of a matching set is one.
 * `drawn`: with it, only the questions on cards drawn so far count (questionIds). */
export function answeredOf(content: JSONContent | null | undefined, responses: Responses | null | undefined, drawn?: Responses): { answered: number; of: number } {
  return countsOf(content, responses, drawn).reduce((sum, q) => ({ answered: sum.answered + q.done, of: sum.of + q.rows }), { answered: 0, of: 0 });
}
/** The questions with no answer yet, or with a row that has none. */
export const unansweredIn = (content: JSONContent | null | undefined, responses: Responses | null | undefined, drawn?: Responses) => countsOf(content, responses, drawn).filter((q) => q.done < q.rows).map((q) => q.id);
function countsOf(content: JSONContent | null | undefined, responses: Responses | null | undefined, drawn?: Responses): { id: string; done: number; rows: number }[] {
  const doc = content ?? null, now = shownAnswers(doc, responses ?? {});
  // A game counts its own words and keeps its own score, so it is no question of the task here.
  return questionIds(doc, drawn).filter((q) => !isGame(q)).map((q) => {
    // A word skipped because its sound didn't come has nothing left to answer.
    const rows = rowsOfQuestion(doc, q.id), r = now[q.id];
    const done = rows > 1 && Array.isArray(r) ? r.slice(0, rows).filter((x) => typeof x === 'number' && (x >= 0 || x === NO_SOUND)).length : isAnswered(r) ? rows : 0;
    return { id: q.id, done, rows };
  });
}
