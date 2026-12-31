// An exam is marked by the server when it is handed in (markRun in functions/learning/assessment.js). Until its
// results are released the scores are in examMarks, which only the class's teachers can read. Here they are put
// on the answers, so Reports, To mark and the class page read one kind of answer.
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from './firebase';
import type { Item } from './classes';
import type { AnswerDoc } from './tasks';
import { settleExam, withExtra, type ExamRun, type SavedExtra } from './exam';
import { nextSettling, withExamMarks, withGiven, type ExamMarks } from './examResults';

function useDocs<T>(path: string | null, field?: string, value?: string) {
  const [list, setList] = useState<T[] | null>(null);
  useEffect(() => {
    setList(null);
    if (!path) return;
    const all = collection(db, path);
    return onSnapshot(field ? query(all, where(field, '==', value ?? '')) : all, (s) => setList(s.docs.map((d) => d.data() as T)), () => setList([]));
  }, [path, field, value]);
  return list;
}

/** A class's answers, or one learner's, with the scores of handed-in exams. For teachers. */
export function useWithExamMarks(classId: string, answers: AnswerDoc[], on: boolean, uid?: string): AnswerDoc[] {
  const marks = useDocs<ExamMarks>(on && classId ? `classes/${classId}/examMarks` : null, uid ? 'learnerUid' : undefined, uid);
  return useMemo(() => withExamMarks(answers, marks ?? []), [answers, marks]);
}

/** The answers to one task, with what teachers gave by hand on an exam whose results aren't released. For teachers. */
export function useWithGiven(classId: string, answers: AnswerDoc[] | null, exam: boolean): AnswerDoc[] | null {
  const itemId = exam ? answers?.find((a) => a.itemId)?.itemId : undefined;
  const marks = useDocs<ExamMarks>(itemId ? `classes/${classId}/examMarks` : null, 'itemId', itemId);
  return useMemo(() => answers && withGiven(answers, marks ?? []), [answers, marks]);
}

export type OpenExam = { scope: string; itemId: string; minutes: number | null; released: boolean };
export const examsOf = (items: Item[]): OpenExam[] => items.filter((i) => i.type === 'exam').map((i) => ({ scope: 'i_' + i.id, itemId: i.id, minutes: i.exam?.minutes ?? null, released: !!i.examReleased }));

/** While a teacher has the class open: exams whose time is over are handed in, and what isn't marked yet is marked. */
export function useExamsSettled(classId: string, exams: OpenExam[], on: boolean) {
  const path = on && classId && exams.length ? `classes/${classId}` : null;
  const runs = useDocs<ExamRun>(path && `${path}/examRuns`), marks = useDocs<ExamMarks>(path && `${path}/examMarks`), extras = useDocs<SavedExtra>(path && `${path}/extraTime`);
  const [tick, setTick] = useState(0), tried = useRef(new Map<string, number>());
  const key = JSON.stringify(exams);
  useEffect(() => {
    if (!runs || !marks || !extras) return;
    const timed = withExtra(runs, extras);
    let next = Infinity;
    const now = Date.now();
    for (const e of JSON.parse(key) as OpenExam[]) {
      const at = nextSettling(e, timed, marks, now);
      if (at === null) continue;
      // Asked at most once a minute for each exam, so a server that can't answer isn't asked over and over.
      const due = Math.max(at, (tried.current.get(e.scope) ?? 0) + 60_000);
      if (due > now) { next = Math.min(next, due); continue; }
      tried.current.set(e.scope, now);
      next = Math.min(next, now + 61_000);
      void settleExam(classId, e.scope, e.itemId).catch((error) => console.error('We couldn’t mark the exam', error));
    }
    if (next === Infinity) return;
    const timer = window.setTimeout(() => setTick((n) => n + 1), Math.min(next - now + 500, 2 ** 31 - 1));
    return () => window.clearTimeout(timer);
  }, [classId, key, runs, marks, extras, tick]);
}
