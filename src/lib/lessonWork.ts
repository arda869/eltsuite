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
/** `of`: the lesson it was worked out for, so a copy never uses the first one's. `n`: the lesson's `taskCount` then. */
export type LessonWork = { of: string; n: number; units: WorkUnit[] };

const hasNamedSurvey = (n: JSONContent): boolean => (n.type === 'survey' && !n.attrs?.anonymous) || !!n.content?.some(hasNamedSurvey);

/** null while the content of a task for some learners hasn't been read yet. */
export function lessonWork(itemId: string, n: number, tasks: Task[]): LessonWork | null {
  if (tasks.some((t) => t.kind !== 'section' && t.restricted && !t.content)) return null;
  const units = new Map<string, WorkUnit>();
  for (const t of tasks) {
    if (t.kind === 'section' || t.hidden || !t.content) continue;
    const survey = hasNamedSurvey(t.content), questions = questionIds(t.content);
    if (!questions.length && !survey) continue;
    const id = t.family ?? t.id, was = units.get(id), to = t.restricted ? t.allowed ?? [] : undefined;
    units.set(id, {
      t: [...(was?.t ?? []), t.id],
      ...(to && (!was || was.to) ? { to: [...new Set([...(was?.to ?? []), ...to])].sort() } : {}),
      ...(!survey && savesItself(t, questions) ? { own: questions.length } : {}),
    });
  }
  return { of: itemId, n, units: [...units.values()] };
}

/** The tasks this learner has to do and how many of them are done; null when the lesson doesn't say. */
export function workDone(item: { id: string; taskCount?: number; work?: LessonWork | null }, answers: AnswerDoc[], learnerId?: string): { done: number; of: number } | null {
  const w = item.work;
  if (!w || w.of !== item.id || w.n !== item.taskCount) return null;
  const mine = w.units.filter((u) => !u.to || !learnerId || u.to.includes(learnerId));
  const done = mine.filter((u) => answers.some((a) => u.t.includes(a.taskId) && ((a.checked && !a.spoken) || (!!u.own && Object.values(a.responses ?? {}).filter(isDone).length >= u.own))));
  return { done: done.length, of: mine.length };
}

const plain = (w?: LessonWork | null) => JSON.stringify(w ? [w.of, w.n, w.units.map((u) => [u.t, u.to ?? null, u.own ?? 0])] : null);
/** The database gives the fields back in an order of its own. */
export const sameWork = (a?: LessonWork | null, b?: LessonWork | null) => plain(a) === plain(b);
