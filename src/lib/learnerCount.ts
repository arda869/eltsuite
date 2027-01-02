import { useEffect, useState } from 'react';
import { onSnapshot, query, where } from 'firebase/firestore';
import type { Item } from './classes';
import { useTaskBodies } from './groups';
import { lessonWork, says, stillDone, tasksDone, unitDone, type WorkUnit } from './lessonWork';
import { isIn, type ItemResult } from './reports';
import { allSent } from './toCorrect';
import { tasksCol, type AnswerDoc, type Task } from './tasks';

/** What there is to do in a lesson that doesn't say it, read from its tasks as this learner may see them. */
export function useReadUnits(classId: string, item: Item, learnerId: string): WorkUnit[] | null {
  const [raw, setRaw] = useState<Task[] | null>(null);
  useEffect(() => {
    setRaw(null);
    if (!classId) return;
    return onSnapshot(query(tasksCol(classId, item.id), where('hidden', '==', false), where('locked', '==', false)), (s) => setRaw(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }))), () => {});
  }, [classId, item.id]);
  const canOpen = (t: Task) => !t.restricted || !!t.allowed?.includes(learnerId);
  const tasks = useTaskBodies(classId, item.id, raw ?? [], canOpen);
  return raw && (lessonWork(item.id, 0, tasks.filter(canOpen))?.units ?? null);
}

export type LearnerCount = { done: number; of: number };
/** How many of a lesson's tasks this learner has done, counted as the end of the lesson counts them; null while it isn't
 *  known. `read`: from useReadUnits, for a lesson that doesn't say what there is to do in it. */
export function learnerCount(item: Item, answers: AnswerDoc[], learnerId: string, read?: WorkUnit[] | null): LearnerCount | null {
  const units = says(item) ? item.work!.units : read;
  return units ? tasksDone(units, stillDone(item, allSent(answers).filter((a) => a.itemId === item.id)), learnerId, (item.lockedTaskOutlines ?? []).map((t) => t.id)) : null;
}

/** A lesson in a learner's own lists, in one or two words. '': there is nothing to do in it. An exam has words of its own. */
export type LessonMark = { state: 'done' | 'part' | 'new' | ''; text: string };
export function lessonMark(r: Pick<ItemResult, 'status' | 'tasksDone' | 'tasksTotal'>, n: LearnerCount | null): LessonMark {
  if (n && !n.of) return { state: '', text: '' };
  if (n ? n.done >= n.of : isIn(r.status)) return { state: 'done', text: 'Done' };
  if (r.status === 'not-started') return { state: 'new', text: 'New' };
  const { done, of } = n ?? { done: r.tasksDone, of: r.tasksTotal };
  return { state: 'part', text: `${Math.min(done, of)} of ${of} done` };
}

/** The first task in a lesson this learner hasn't done yet; '' when it isn't known. */
export function firstToDo(item: Item, answers: AnswerDoc[], learnerId: string, read?: WorkUnit[] | null): string {
  const units = says(item) ? item.work!.units : read, closed = (item.lockedTaskOutlines ?? []).map((t) => t.id);
  const sent = stillDone(item, allSent(answers).filter((a) => a.itemId === item.id));
  return units?.find((u) => (!u.to || u.to.includes(learnerId)) && !u.t.some((t) => closed.includes(t)) && !unitDone(u, sent))?.t[0] ?? '';
}
