import { useEffect, useState } from 'react';
import { onSnapshot, query, where } from 'firebase/firestore';
import type { Item } from './classes';
import { useTaskBodies } from './groups';
import { lessonWork, says, tasksDone } from './lessonWork';
import { tasksCol, type AnswerDoc, type Task } from './tasks';

/** How many of a lesson's tasks this learner has done, counted as the end of the lesson counts them; null while it isn't
 *  known. A lesson that doesn't say what there is to do in it is read, as this learner may see it. */
export function useTasksDone(classId: string, item: Item, answers: AnswerDoc[], learnerId: string) {
  const known = says(item), [raw, setRaw] = useState<Task[] | null>(null);
  useEffect(() => {
    setRaw(null);
    if (known || !classId) return;
    return onSnapshot(query(tasksCol(classId, item.id), where('hidden', '==', false), where('locked', '==', false)), (s) => setRaw(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }))), () => {});
  }, [classId, item.id, known]);
  const canOpen = (t: Task) => !t.restricted || !!t.allowed?.includes(learnerId);
  const tasks = useTaskBodies(classId, item.id, raw ?? [], canOpen);
  const units = known ? item.work!.units : raw && lessonWork(item.id, 0, tasks.filter(canOpen))?.units;
  return units ? tasksDone(units, answers.filter((a) => a.itemId === item.id), learnerId, (item.lockedTaskOutlines ?? []).map((t) => t.id)) : null;
}
