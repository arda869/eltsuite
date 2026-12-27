import { standing } from './keptPlaces';
import { isAnswered, isDone, isGame, isHandedIn, isMarkedByHand, questionIds } from './questions';
import type { AnswerDoc, Task } from './tasks';
import type { JSONContent } from '@tiptap/react';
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

export const endLabel = (e: TaskEnd) =>
  e.state === 'part' ? e.answered === e.total ? 'Started' : `${e.answered} of ${e.total} answered` : e.state === 'check' ? (e.handIn ? 'Ready to hand in' : 'Ready to check') : e.state === 'todo' ? 'Not started' : 'Done';
