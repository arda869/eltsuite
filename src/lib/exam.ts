import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, where, type Timestamp } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import type { Item } from './classes';
import type { Task } from './tasks';
import { heardServerTime, serverNow, watchServerTime } from './serverTime';

// Exams: a whole lesson of type "exam", or one task in exam mode. Learners press Start, a timer
// runs, there is no Check answers, and answers lock when they submit or time runs out. The
// teacher releases the results.

export type ExamSettings = { minutes: number | null; single?: boolean };
export type ExamRun = { scope: string; uid: string; learnerId: string; name?: string; startedAt?: Timestamp; startMs: number; submittedMs?: number | null };
export type ExamScope = { id: string; kind: 'item' | 'task'; minutes: number | null; released: boolean; title: string };

// The exam a task belongs to, if any.
export function examScope(item: Item | null | undefined, task: Task | undefined): ExamScope | null {
  if (item?.type === 'exam') return { id: 'i_' + item.id, kind: 'item', minutes: item.exam?.minutes ?? null, released: !!item.examReleased, title: item.title };
  if (task?.exam) return { id: 't_' + task.id, kind: 'task', minutes: task.exam.minutes ?? null, released: !!task.examReleased, title: task.title };
  return null;
}

const runRef = (classId: string, scope: string, uid: string) => doc(db, 'classes', classId, 'examRuns', `${scope}_${uid}`);
const manage = (classId: string, scope: string, itemId: string, action: 'start' | 'submit' | 'settle', extra: { ifOver?: boolean; again?: boolean } = {}) =>
  httpsCallable<Record<string, unknown>, ExamRun & { now?: number }>(getFunctions(app, 'us-central1'), 'manageExam')({ classId, scope, itemId, action, ...extra });
/** How long after the end the rules still take words written before it (EXAM_GRACE_MS in functions/learning/assessment.js). */
export const EXAM_GRACE_MS = 60_000;
export const startExam = (classId: string, scope: string, _uid: string, _learnerId: string, _name: string, itemId = '') => manage(classId, scope, itemId, 'start');
/** `ifOver`: only when the time is over by the server's clock. Without a time it isn't handed in. */
export const submitExam = (classId: string, scope: string, _uid: string, itemId = '', ifOver = false) => manage(classId, scope, itemId, 'submit', ifOver ? { ifOver } : {}).then((r) => { heardServerTime(r.data.now); return r.data.submittedMs ?? null; });
/** For the class's teachers: hands in exams whose time is over and marks what was handed in. */
export const settleExam = (classId: string, scope: string, itemId: string, again = false) => manage(classId, scope, itemId, 'settle', { again });
export const resetExam = (classId: string, scope: string, uid: string) => deleteDoc(runRef(classId, scope, uid));

export const loadMyRun = async (classId: string, scope: string, uid: string) => (await getDoc(runRef(classId, scope, uid))).data() as ExamRun | undefined;

export function useMyRun(classId: string, scope: string | undefined, uid: string | undefined) {
  const [run, setRun] = useState<ExamRun | null | undefined>(undefined);
  // Before the exam is started there is nothing the database lets a learner look at, and it stops telling them.
  // Starting it asks again.
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    setRun(undefined);
    if (!classId || !scope || !uid) return;
    watchServerTime();
    return onSnapshot(runRef(classId, scope, uid), (s) => setRun(s.exists() ? (s.data() as ExamRun) : null), () => setRun(null));
  }, [classId, scope, uid, asked]);
  return [run, () => setAsked((n) => n + 1)] as const;
}
export function useRuns(classId: string, scope: string | undefined) {
  const [list, setList] = useState<ExamRun[]>([]);
  useEffect(() => {
    setList([]);
    if (!classId || !scope) return;
    return onSnapshot(query(collection(db, 'classes', classId, 'examRuns'), where('scope', '==', scope)), (s) => setList(s.docs.map((d) => d.data() as ExamRun)), () => {});
  }, [classId, scope]);
  return list;
}

// Milliseconds left, or null for no time limit.
export function timeLeft(run: ExamRun | null | undefined, minutes: number | null, now = serverNow()) {
  if (!run || !minutes) return null;
  return Math.max(0, run.startMs + minutes * 60000 - now);
}
export const fmt = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s % 60).padStart(2, '0');
};
