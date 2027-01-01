import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, onSnapshot, query, where, type Timestamp } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import { minutesFor, type ExtraTime } from '../../functions/learning/extra-time.js';
import type { Item } from './classes';
import { examWord } from './itemKind';
import type { Task } from './tasks';
import { heardServerTime, serverNow, watchServerTime } from './serverTime';

// Tests and the older exams: a whole lesson of type "exam", or one task in exam mode (only older ones). Learners press Start, a timer
// runs, there is no Check answers, and answers lock when they submit or time runs out. The
// teacher releases the results.

export type ExamSettings = { minutes: number | null; single?: boolean; /** Learners who always have the script (support.ts) have it in this test too. Off unless a teacher turns it on: it may be a test of what they hear. */ scripts?: boolean };
export type ExamRun = { scope: string; uid: string; learnerId: string; name?: string; startedAt?: Timestamp; startMs: number; submittedMs?: number | null; /** Extra time this learner has (functions/learning/extra-time.js). Never on the saved run: put here by withExtra. */ extra?: ExtraTime;
  /** Opened again after the results were released: this learner's wait until they are released once more. */ held?: boolean;
  /** Opened again with a time limit, and not started yet: the minutes they have from when they press Start. Until then `startMs` is 0. */ waits?: number;
  /** Each time a teacher opened it again. The learner reads the last one. */ reopened?: { at: number; handedInMs: number; minutes: number | null; by: string; name: string; why: string }[] };
export type ExamScope = { id: string; kind: 'item' | 'task'; minutes: number | null; released: boolean; title: string; /** What people read. */ word: 'test' | 'exam' };

// The exam a task belongs to, if any.
export function examScope(item: Item | null | undefined, task: Task | undefined): ExamScope | null {
  if (item?.type === 'exam') return { id: 'i_' + item.id, kind: 'item', minutes: item.exam?.minutes ?? null, released: !!item.examReleased, title: item.title, word: examWord(item) };
  if (task?.exam) return { id: 't_' + task.id, kind: 'task', minutes: task.exam.minutes ?? null, released: !!task.examReleased, title: task.title, word: 'exam' };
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
/** What a learner had left of their time when their exam was handed in. */
export const minutesLeftOf = (run: Pick<ExamRun, 'startMs' | 'submittedMs' | 'extra'>, minutes: number) => { const all = minutesFor(minutes, run.extra)!; return Math.max(0, Math.min(all, Math.floor((run.startMs + all * 60_000 - (run.submittedMs ?? 0)) / 60_000))); };
/** For the class's teachers: opens one learner's handed-in exam again. `submittedMs`: the hand-in the teacher saw. */
export const reopenExam = (classId: string, scope: string, itemId: string, more: { learnerUid: string; submittedMs: number; minutes: number | null; why: string }) =>
  httpsCallable<Record<string, unknown>, { opened?: boolean; alreadyOpen?: boolean }>(getFunctions(app, 'us-central1'), 'manageExam')({ classId, scope, itemId, action: 'reopen', ...more }).then((r) => r.data);

/** For the class's teachers: extra time for one learner in one test, before they start or while they write. null: none. */
export const setExtraTime = (classId: string, scope: string, itemId: string, learnerId: string, extra: ExtraTime | null) =>
  httpsCallable(getFunctions(app, 'us-central1'), 'manageExam')({ classId, scope, itemId, action: 'extra', learnerId, extra });
export type SavedExtra = ExtraTime & { scope: string; learnerId: string; /** What they have in every test, saved when they started. */ always?: true };
/** Runs with each learner's extra time, which is kept apart: a teacher who can only look at the class never gets it. */
export const withExtra = (runs: ExamRun[], extras: SavedExtra[]) => { const of = new Map(extras.map((e) => [`${e.scope}_${e.learnerId}`, e])); return runs.map((r) => { const extra = of.get(`${r.scope}_${r.learnerId}`); return extra ? { ...r, extra } : r; }); };
/** Everyone's in a class, or in one test. Nothing for a teacher who can only look. */
export const loadExtras = async (classId: string, scope?: string) => { const all = collection(db, 'classes', classId, 'extraTime'); return (await getDocs(scope ? query(all, where('scope', '==', scope)) : all).catch(() => null))?.docs.map((d) => d.data() as SavedExtra) ?? []; };
/** Everyone's extra time in one test. For teachers. */
export function useExtraTimes(classId: string, scope: string | undefined) {
  const [list, setList] = useState<SavedExtra[]>([]);
  useEffect(() => {
    setList([]);
    if (!classId || !scope) return;
    return onSnapshot(query(collection(db, 'classes', classId, 'extraTime'), where('scope', '==', scope)), (s) => setList(s.docs.map((d) => d.data() as SavedExtra)), () => {});
  }, [classId, scope]);
  return list;
}
/** The learner's own, before they start or while they write. Undefined until it is known. */
export function useMyExtraTime(classId: string, scope: string | undefined, learnerId: string) {
  const [extra, setExtra] = useState<ExtraTime | null | undefined>(undefined);
  useEffect(() => {
    setExtra(learnerId ? undefined : null);
    if (!classId || !scope || !learnerId) return;
    return onSnapshot(doc(db, 'classes', classId, 'extraTime', `${scope}_${learnerId}`), (s) => setExtra((s.data() as ExtraTime | undefined) ?? null), () => setExtra(null));
  }, [classId, scope, learnerId]);
  return extra;
}

export const loadMyRun = async (classId: string, scope: string, uid: string) => (await getDoc(runRef(classId, scope, uid))).data() as ExamRun | undefined;
/** One learner's run with their extra time. For the teachers who can edit the class. */
export async function loadRunOf(classId: string, scope: string, uid: string) {
  const [run, extras] = await Promise.all([loadMyRun(classId, scope, uid), loadExtras(classId, scope)]);
  return run && withExtra([run], extras)[0];
}

/** The learner's own run, and the extra time they have in it. The run waits for the time, or a clock would start short. */
export function useMyRun(classId: string, scope: string | undefined, uid: string | undefined, learnerId: string) {
  const extra = useMyExtraTime(classId, scope, learnerId);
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
  const mine = useMemo(() => (run && extra ? { ...run, extra } : run), [run, extra]);
  return [run && extra === undefined ? undefined : mine, () => setAsked((n) => n + 1), extra ?? null] as const;
}
/** Everyone who has started an exam, as it is now. */
export async function loadRuns(classId: string, scope: string) {
  const [runs, extras] = await Promise.all([getDocs(query(collection(db, 'classes', classId, 'examRuns'), where('scope', '==', scope))), loadExtras(classId, scope)]);
  return withExtra(runs.docs.map((d) => d.data() as ExamRun), extras);
}
/** Everyone writing one now, in the whole class. */
export async function loadWriting(classId: string) {
  const runs = (await getDocs(query(collection(db, 'classes', classId, 'examRuns'), where('submittedMs', '==', null)))).docs.map((d) => d.data() as ExamRun);
  return runs.length ? withExtra(runs, await loadExtras(classId)) : runs;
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
  return Math.max(0, run.startMs + minutesFor(minutes, run.extra)! * 60000 - now);
}
export const fmt = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s % 60).padStart(2, '0');
};
