import type { JSONContent } from '@tiptap/core';
import { isDone, questionIds } from './questions';
import { savesItself } from './lessonEnd';
import type { AnswerDoc, Task } from './tasks';

// What there is to do in a lesson, kept on the lesson so that Home, Lessons and Reports know when a learner has finished
// without opening every task: only the tasks with something to answer, and who has each one. The lesson editor keeps it
// up to date. A lesson nobody has opened there since has none, and is counted by its number of tasks, as before.

/** `t`: the task, with its versions. `to`: the learners who have it, when it isn't for everyone. `own`: a task with no
 *  Check, done when its answers are saved, and how many it has. */
export type WorkUnit = { t: string[]; to?: string[]; own?: number };
/** `of`: the lesson it was worked out for, so a copy never uses the first one's. `n`: the lesson's `taskCount` then.
 *  `only`: every task is for some learners, and these are all who have one. Nobody else has anything in the lesson. */
export type LessonWork = { of: string; n: number; units: WorkUnit[]; only?: string[] };

const hasNamedSurvey = (n: JSONContent): boolean => (n.type === 'survey' && !n.attrs?.anonymous) || !!n.content?.some(hasNamedSurvey);

/** null while the content of a task for some learners hasn't been read yet. */
export function lessonWork(itemId: string, n: number, tasks: Task[]): LessonWork | null {
  if (tasks.some((t) => t.kind !== 'section' && t.restricted && !t.content)) return null;
  const units = new Map<string, WorkUnit>();
  for (const t of tasks) {
    if (t.kind === 'section' || t.hidden || !t.content || t.print?.show === 'paper') continue;
    const survey = hasNamedSurvey(t.content), questions = questionIds(t.content);
    if (!questions.length && !survey) continue;
    const id = t.family ?? t.id, was = units.get(id), to = t.restricted ? t.allowed ?? [] : undefined;
    units.set(id, {
      t: [...(was?.t ?? []), t.id],
      ...(to && (!was || was.to) ? { to: [...new Set([...(was?.to ?? []), ...to])].sort() } : {}),
      ...(!survey && savesItself(t, questions) ? { own: questions.length } : {}),
    });
  }
  const shown = tasks.filter((t) => t.kind !== 'section' && !t.hidden && t.print?.show !== 'paper');
  const only = shown.length && shown.every((t) => t.restricted) ? [...new Set(shown.flatMap((t) => t.allowed ?? []))].sort() : null;
  return { of: itemId, n, units: [...units.values()], ...(only ? { only } : {}) };
}

/** A task is done when it is checked, handed in, taken in by the end of a live lesson or, with no Check, when every answer is saved. */
export const unitDone = (u: WorkUnit, answers: AnswerDoc[]) => answers.some((a) => u.t.includes(a.taskId) && (((a.checked || a.takenIn) && !a.spoken) || (!!u.own && Object.values(a.responses ?? {}).filter(isDone).length >= u.own)));
/** Self-practice that was checked once stays done while the learner does it again. Anywhere else, work that is open again isn't done. */
export const stillDone = (item: { type?: string } | null | undefined, answers: AnswerDoc[]) => (item?.type !== 'practice' ? answers : answers.map((a) => (a.checked || !a.attempts ? a : { ...a, checked: true })));
/** A learner's own count of a lesson, the same on their Home and at the end of the lesson: the tasks they have, without
 *  the ones their teacher hasn't opened (`closed`). */
export function tasksDone(units: WorkUnit[], answers: AnswerDoc[], learnerId?: string, closed: string[] = []): { done: number; of: number } {
  const mine = units.filter((u) => (!u.to || !learnerId || u.to.includes(learnerId)) && !u.t.some((t) => closed.includes(t)));
  return { done: mine.filter((u) => unitDone(u, answers)).length, of: mine.length };
}
/** The count in words. */
export const tasksSay = ({ done, of, all = 0 }: { done: number; of: number; /** How many tasks the list beside these words has, when it is there: a text to read is in it too, and isn't counted. */ all?: number }) =>
  all > of ? of === 1 ? (done ? 'The task with answers is done' : 'The task with answers isn’t done yet') : `${done === of ? `All ${of}` : `${done} of ${of}`} tasks with answers ${done === 1 ? 'is' : 'are'} done` : of === 1 ? (done ? 'Your task is done' : 'Your task isn’t done yet') : done === of ? of === 2 ? 'Both tasks are done' : `All ${of} tasks are done` : `${done} of ${of} tasks ${done === 1 ? 'is' : 'are'} done`;

/** The lesson says what there is to do in it as it is now. */
export const says = (item: { id: string; taskCount?: number; work?: LessonWork | null }) => !!item.work && item.work.of === item.id && item.work.n === item.taskCount;
/** Nothing in this lesson is for this learner: their teacher set it for others, so it isn't on their pages, and nobody
 *  waits for them. A test that doesn't say `only` yet is theirs when one of its tasks with answers is. */
export function forOthers(item: { id: string; type?: string; taskCount?: number; work?: LessonWork | null }, learnerId?: string): boolean {
  if (!learnerId || !says(item)) return false;
  const { only, units } = item.work!;
  return only ? !only.includes(learnerId) : item.type === 'exam' && units.length > 0 && units.every((u) => !!u.to && !u.to.includes(learnerId));
}
/** The tasks this learner has to do and how many of them are done; null when the lesson doesn't say. */
export function workDone(item: { id: string; type?: string; taskCount?: number; work?: LessonWork | null; givenPdf?: unknown }, answers: AnswerDoc[], learnerId?: string): { done: number; of: number } | null {
  const w = item.work;
  if (!w || !says(item)) return null;
  // A PDF each learner writes on has Hand in: it isn't done because every box has an answer.
  return tasksDone(item.givenPdf ? w.units.map(({ own: _, ...u }) => u) : w.units, stillDone(item, answers), learnerId);
}

const plain = (w?: LessonWork | null) => JSON.stringify(w ? [w.of, w.n, w.units.map((u) => [u.t, u.to ?? null, u.own ?? 0]), w.only ?? null] : null);
/** The database gives the fields back in an order of its own. */
export const sameWork = (a?: LessonWork | null, b?: LessonWork | null) => plain(a) === plain(b);
