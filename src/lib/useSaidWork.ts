import { useEffect, useMemo, useRef, useState } from 'react';
import { getDoc, getDocs, orderBy, query } from 'firebase/firestore';
import { updateItem, type Item } from './classes';
import { bodyRef } from './privateBodyRef';
import { lessonWork, says, type LessonWork } from './lessonWork';
import { tasksCol, type AnswerDoc, type Task } from './tasks';

const MOST = 20; // lessons looked into on one visit: the newest answers first, then the newest lessons

/** The same lessons, each saying what there is to do in it, so a teacher's page counts as the learner's does. A lesson
 *  nobody has opened in the editor for a long time doesn't say it yet: it is worked out here from its tasks, once, and kept on the lesson by whoever may change it. */
export function useSaidWork(classId: string, items: Item[], answers: AnswerDoc[], may: boolean): Item[] {
  const [found, setFound] = useState<Record<string, LessonWork>>({});
  const asked = useRef(new Set<string>());
  const ask = [...new Set([...[...answers].sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0)).map((a) => a.itemId), ...[...items].sort((a, b) => b.order - a.order).map((i) => i.id)])]
    .filter((id) => { const i = items.find((x) => x.id === id); return !!i && (i.type === 'lesson' || i.type === 'practice' || i.type === 'homework') && !i.tool && !i.givenPdf && !says(i) && !found[id]; }).slice(0, MOST).join(',');
  useEffect(() => {
    for (const id of ask ? ask.split(',') : []) {
      if (asked.current.has(id) || asked.current.size >= MOST) continue;
      asked.current.add(id);
      void getDocs(query(tasksCol(classId, id), orderBy('order'))).then(async (s) => {
        // A task for some learners keeps its words apart.
        const tasks = await Promise.all(s.docs.map(async (d): Promise<Task> => { const t = { id: d.id, ...(d.data() as Omit<Task, 'id'>) }; return t.restricted && !t.content ? { ...t, content: (await getDoc(bodyRef(classId, id, t.id))).data()?.content } : t; }));
        const n = tasks.filter((t) => t.kind !== 'section' && !t.hidden && !(t.family && t.family !== t.id)).length, work = lessonWork(id, n, tasks);
        if (!work || !n) return;
        setFound((was) => ({ ...was, [id]: work }));
        if (may) await updateItem(classId, id, { taskCount: n, work }).catch(() => {});
      }).catch((e) => console.error('what there is to do', e));
    }
  }, [classId, ask]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => items.map((i) => (!says(i) && found[i.id] ? { ...i, taskCount: found[i.id].n, work: found[i.id] } : i)), [items, found]);
}
