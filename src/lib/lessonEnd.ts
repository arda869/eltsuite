import { standing } from './keptPlaces';
import { isAnswered, isDone, isGame, isHandedIn, isMarkedByHand, questionIds } from './questions';
import type { AnswerDoc, Task } from './tasks';
import type { JSONContent } from '@tiptap/react';
import { isMarked } from './needs';
import { kindOf } from './handedInKind';
import { sheetToHandIn } from '../pdf/answerBox';

// The end of a lesson: which tasks are done, from the answers that are saved.
//   none   nothing to answer, so it is never counted or missing
//   done   checked, handed in, or (when a task has no Check) every answer saved
//   check  every question answered, the Check or Hand in button not pressed yet
//   part   some questions answered, or a game not played to its end
//   todo   not started
export type TaskEnd = { state: 'none' | 'done' | 'check' | 'part' | 'todo'; answered: number; total: number; handIn: boolean };

/** These save by themselves: the learner has no button to press. */
export const savesItself = (task: Pick<Task, 'afterCheck' | 'exam'>, qs: { type: string }[]) => !task.exam && (task.afterCheck === 'none' || qs.every((q) => q.type === 'reflect' || isGame(q)));

/** The button says Hand in: everything goes to the teacher, or it is a PDF with writing on it, handed in as one sheet. */
export const handsIn = (content: JSONContent | null | undefined, qs: { type: string }[]) => qs.length > 0 && (qs.every(isHandedIn) || sheetToHandIn(content, isMarkedByHand));

export function taskEnd(task: Pick<Task, 'content' | 'afterCheck' | 'exam'> & { needsLevel?: boolean }, answer: Pick<AnswerDoc, 'responses' | 'checked'> | undefined, examHandedIn = false): TaskEnd {
  const responses = answer?.responses ?? {};
  const qs = questionIds(task.content ?? null, responses);
  const now = standing(task.content, responses), answered = qs.filter((q) => isAnswered(now[q.id])).length;
  const handIn = !!task.exam || handsIn(task.content, qs);
  const end = (state: TaskEnd['state']): TaskEnd => ({ state, answered, total: qs.length, handIn });
  if (!qs.length) return end('none');
  if (answer?.checked || (task.exam && examHandedIn)) return end('done');
  if (!answered || task.needsLevel) return end('todo');
  if (answered < qs.length) return end('part');
  if (!savesItself(task, qs)) return end('check');
  return end(qs.every((q) => isDone(now[q.id])) ? 'done' : 'part');
}

/** What their teacher has from them, in a word: “Your teacher has your recording”. Two kinds are their work. */
export function workWord(qs: { id: string; type: string }[], responses: AnswerDoc['responses']): string {
  const words = new Set(qs.map((q) => {
    if (q.type === 'pronunciation') return 'recording';
    if (q.type !== 'upload') return 'writing';
    const files = (responses[q.id] as { files?: { name: string; type: string }[] } | undefined)?.files ?? [];
    return files.length && files.every((f) => kindOf(f) === 'sound') ? (files.length > 1 ? 'recordings' : 'recording') : files.length > 1 ? 'files' : 'file';
  }));
  return words.size === 1 ? [...words][0] : 'work';
}

export const endLabel = (e: TaskEnd) =>
  e.state === 'part' ? e.answered === e.total ? 'Started' : `${e.answered} of ${e.total} answered` : e.state === 'check' ? (e.handIn ? 'Ready to hand in' : 'Ready to check') : e.state === 'todo' ? 'Not started' : 'Done';

/** What one part of a handed-in exam got. `waits`: the kinds of answer the teacher hasn't marked yet. */
export type PartResult = { score: number; total: number; byHand: boolean; waits: string[]; answered: boolean };
/** null: there is nothing to answer in it. `points` is `pointsOf` (src/lib/reports.ts). */
export function partResult(task: Pick<Task, 'content' | 'showScore'>, answer: AnswerDoc | undefined, points: (a: AnswerDoc[]) => { score: number; total: number; blank: number; byHand: boolean }): PartResult | null {
  const responses = answer?.responses ?? {}, qs = questionIds(task.content ?? null, responses);
  if (!qs.length) return null;
  const now = standing(task.content, responses), answered = qs.some((q) => isAnswered(now[q.id]));
  if (!answer?.checked) return { score: 0, total: 0, byHand: false, waits: answered ? ['other'] : [], answered };
  const waits = (answer.toMark ?? []).filter((id) => !isMarked(answer.marks?.[id])).map((id) => qs.find((q) => q.id === id)?.type ?? 'other');
  const p = task.showScore === false ? { score: 0, total: 0, blank: 0, byHand: false } : points([answer]);
  return { score: p.score, total: p.total + p.blank, byHand: p.byHand, waits, answered };
}
/** Half a point stays; nothing longer. */
export const tidy = (n: number) => String(Math.round(n * 10) / 10);
export const partLabel = (r: PartResult) =>
  r.total > 0 ? `${tidy(r.score)} of ${tidy(r.total)}${r.waits.length ? ' so far' : ''}` : r.waits.length ? 'Not marked yet' : r.answered ? 'Marked' : 'No answers';
/** The whole exam in words: only what is marked is counted, and what isn't is said. */
export function examSays(parts: PartResult[]): { score: number; total: number; text: string } {
  const score = parts.reduce((s, r) => s + r.score, 0), total = parts.reduce((s, r) => s + r.total, 0), waits = [...new Set(parts.flatMap((r) => r.waits))];
  const kind = waits.length !== 1 ? 'the rest of your work' : waits[0] === 'writing' ? 'your writing' : waits[0] === 'pronunciation' ? 'your recording' : waits[0] === 'upload' ? 'your file' : 'the rest of your work';
  const got = !total ? '' : parts.some((r) => r.byHand) ? `You have ${tidy(score)} of ${tidy(total)} points.` : `${tidy(score)} of ${tidy(total)} ${total === 1 ? 'answer is' : `answers ${score === 1 ? 'is' : 'are'}`} right.`;
  return { score, total, text: [got, waits.length ? `Your teacher is still marking ${kind}.` : got ? '' : 'Open a part to see your answers.'].filter(Boolean).join(' ') };
}
