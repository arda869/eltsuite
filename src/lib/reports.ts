import { keepKnown, lastKnown } from './lastKnown';
import { markingAgain } from './markingAgain';
import { inWords } from '../../functions/emoji/teaching.js';
import { stillLate } from '../../functions/learning/late.js';
import { localDay } from './days';
import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { keepShared } from './assessment';
import type { Item } from './classes';
import type { AnswerDoc } from './tasks';
import { useWithExamMarks } from './examMarks';
import { useSurveyWork } from './survey';
import { withSurveyWork } from './surveyWork';
import { toolOf } from './itemKind';
import { forOthers, workDone } from './lessonWork';
import { answerNeeds, savedUnit } from './needs';
import { asHandedIn } from './versions';

/** An answer as teachers have it. `kept`: a teacher marked it though nothing was handed in (No checking), and that mark counts.
 *  Only teachers' screens say so: a learner's own pages stay as they were. */
const forTeacher = (d: AnswerDoc): AnswerDoc => {
  const a = asHandedIn(d);
  return !a.checked && Object.keys(a.marks ?? {}).length ? { ...a, kept: true } : a;
};

/** The same, for answers read once. */
export const asAnswers = (list: AnswerDoc[]) => list.map(forTeacher);

// Progress reports: answers across every lesson, self-practice and older exam, plus attendance.

export type Attendance = { id: string; itemId: string; learnerId: string; uid: string; name?: string; day: string; firstAt: number; lastAt: number; minutes: number; corrected?: number | null; note?: string };

export function useClassAnswers(classId: string, on = true) {
  const [list, setList] = useState<AnswerDoc[]>([]);
  useEffect(() => {
    if (!classId || !on) return;
    return onSnapshot(collection(db, 'classes', classId, 'answers'), (s) => setList(s.docs.map((d) => forTeacher(d.data() as AnswerDoc))), () => {});
  }, [classId, on]);
  const surveys = useSurveyWork(classId, on), marked = useWithExamMarks(classId, list, on);
  return useMemo(() => withSurveyWork(marked, surveys), [marked, surveys]);
}
/** The answers to one lesson, with the scores of an exam. For teachers. */
export function useItemAnswers(classId: string, itemId: string, exam: boolean) {
  const [list, setList] = useState<AnswerDoc[]>([]);
  useEffect(() => {
    if (!classId || !itemId) return;
    return onSnapshot(query(collection(db, 'classes', classId, 'answers'), where('itemId', '==', itemId)), (s) => setList(s.docs.map((d) => forTeacher(d.data() as AnswerDoc))), () => {});
  }, [classId, itemId]);
  return useWithExamMarks(classId, list, exam);
}
/** `teacher`: with the scores of exams whose results aren't released, which a learner can't read. */
export function useMyAnswers(classId: string, uid?: string, teacher = false) {
  return useMyAnswersState(classId, uid, teacher).list;
}
/** `itemId`: only the answers to one lesson. */
export function useMyAnswersState(classId: string, uid?: string, teacher = false, itemId = '', /** Back on this page, what it last knew shows at once. Never where a lesson or an exam ends: that waits for what was handed in. */ keep = false) {
  const known = `my answers ${classId} ${uid} ${teacher} ${itemId}`, had = () => (keep && classId && uid ? lastKnown<AnswerDoc[]>(known) : undefined);
  const [list, setList] = useState<AnswerDoc[]>(() => had() ?? []);
  const [loaded, setLoaded] = useState(() => !!had());
  const [error, setError] = useState(false);
  useEffect(() => {
    setList(had() ?? []);
    setLoaded(!!had());
    setError(false);
    if (!classId || !uid) return;
    return onSnapshot(query(collection(db, 'classes', classId, 'answers'), where('learnerUid', '==', uid), ...(itemId ? [where('itemId', '==', itemId)] : [])), (s) => {
      const now = s.docs.map((d) => (teacher ? forTeacher(d.data() as AnswerDoc) : d.data() as AnswerDoc));
      if (keep) keepKnown(known, now);
      setList(now);
      setLoaded(true);
    }, () => {
      keepKnown(known, undefined);
      setError(true);
      setLoaded(true);
    });
  }, [classId, uid, teacher, itemId]); // eslint-disable-line react-hooks/exhaustive-deps
  const surveys = useSurveyWork(classId, !!uid, uid), marked = useWithExamMarks(classId, list, teacher && !!uid, uid);
  return { list: useMemo(() => withSurveyWork(marked, surveys), [marked, surveys]), loaded, error };
}
const NOBODY: Attendance[] = [];
export const useAttendance = (classId: string, on = true) => useAttendanceState(classId, on) ?? NOBODY;
/** The same, null until it is in (nobody, when it can't be read). */
export function useAttendanceState(classId: string, on = true) {
  const [list, setList] = useState<Attendance[] | null>(null);
  useEffect(() => {
    setList(null);
    if (!classId || !on) return;
    return onSnapshot(collection(db, 'classes', classId, 'attendance'), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Attendance, 'id'>) }))), () => setList((was) => was ?? []));
  }, [classId, on]);
  return list;
}
/** What learners wrote together in this lesson becomes each one's own, if the end of the lesson didn't do it. Without a
 *  lesson: every lesson that ended before that was done at the end. Once for each opening. */
export function useKeptShared(classId: string, on: boolean, itemId?: string) {
  useEffect(() => { if (on && classId) void keepShared(classId, itemId).catch(() => {}); }, [on, classId, itemId]);
}
export const correctAttendance = (classId: string, a: Attendance, minutes: number | null, note = '') => setDoc(doc(db, 'classes', classId, 'attendance', a.id), { corrected: minutes, note }, { merge: true });
export const addAttendance = (classId: string, itemId: string, learner: { id: string; uid: string; name: string }, minutes: number) =>
  setDoc(doc(db, 'classes', classId, 'attendance', `${itemId}_${learner.uid}`), { itemId, learnerId: learner.id, uid: learner.uid, name: learner.name, day: localDay(), firstAt: Date.now(), lastAt: Date.now(), minutes: 0, corrected: minutes, note: 'added by the teacher' }, { merge: true });
// Back to not recorded. Only for a record the teacher added: minutes counted in the lesson are never thrown away.
export const removeAttendance = (classId: string, id: string) => deleteDoc(doc(db, 'classes', classId, 'attendance', id));
export const restoreAttendance = (classId: string, { id, ...a }: Attendance) => setDoc(doc(db, 'classes', classId, 'attendance', id), a);

export type Status = 'not-started' | 'in-progress' | 'submitted' | 'marked';
export const STATUS_LABEL: Record<Status, string> = { 'not-started': 'Not started', 'in-progress': 'In progress', submitted: 'Handed in', marked: 'Marked' };

/** A result in words, for teachers. An exam with writing or files still to mark isn't “Marked” and has no total yet. */
/** A minigame on its own is played, never handed in. */
const PLAYED: Record<Status, string> = { 'not-started': 'Not played yet', 'in-progress': 'Started', submitted: 'Played', marked: 'Played' };
export const statusText = (r: Pick<ItemResult, 'status' | 'toMark' | 'again' | 'other'>, item?: Pick<Item, 'type' | 'tool'>) => (r.other ? 'For other learners' : item && toolOf(item) === 'minigame' ? PLAYED[r.status] : r.again ? 'Opened again' : r.toMark ? `Marking not finished · ${r.toMark} to mark` : STATUS_LABEL[r.status]);
/** The same for the learner. Before the results are shared they only know it is handed in. */
export const learnerStatusText = (i: Pick<Item, 'type' | 'examReleased'>, r: Pick<ItemResult, 'status' | 'toMark' | 'again' | 'held'>) =>
  r.again ? 'Open again' : i.type !== 'exam' || !isIn(r.status) ? STATUS_LABEL[r.status] : !i.examReleased || r.held ? STATUS_LABEL.submitted : r.toMark ? 'Part of it is still being marked' : 'Results ready';

/** What checked answers got, with the teacher's marks, out of what. `blank`: a long answer left empty in a handed-in exam
 *  counts as nothing out of its marks, unless the teacher marked it. `byHand`: some of it was marked by the teacher. */
export function pointsOf(checked: AnswerDoc[]) {
  const given = checked.flatMap((a) => Object.entries(a.marks ?? {}).filter(([id]) => !a.ungradedIds?.includes(id)).map(([, mark]) => mark));
  const score = checked.reduce((s, a) => s + (a.score ?? 0), 0) + given.reduce((m, x) => m + (x.score ?? 0), 0);
  const total = checked.reduce((s, a) => s + (a.total ?? 0), 0) + given.reduce((m, x) => m + (x.score === null ? 0 : x.max ?? Math.max(5, x.score ?? 0)), 0);
  const blank = checked.reduce((s, a) => s + Object.entries(a.blank ?? {}).reduce((m, [id, max]) => m + (a.marks?.[id]?.score == null ? max : 0), 0), 0);
  return { score, total, blank, byHand: given.some((m) => m.score != null) || blank > 0 };
}

// One learner's result on one item.
export const isIn = (s: Status) => s === 'submitted' || s === 'marked';
/** `toMark`: in a handed-in exam, how many pieces of writing or files wait for the teacher. Until none do, there is no total. */
export type ItemResult = { /** It was set for other learners: nobody waits for this one. */ other?: boolean; /** The score is an old one: the work is being marked again. */ marking?: boolean; /** A teacher opened the exam again. */ again: boolean; /** Handed in again since the results, which aren't released for this learner. */ held: boolean; toMark: number; status: Status; score: number; total: number; /** What counts in averages: the first try where it is known, else the only score there is. */ pct: number | null; /** The first try, when the latest one is different. */ first?: { score: number; total: number }; late: boolean; tasksDone: number; tasksTotal: number; submittedAt?: number };
export function itemResult(item: Item, answers: AnswerDoc[], learnerId?: string): ItemResult {
  const mine = answers.filter((a) => a.itemId === item.id);
  // What this learner has to do, when the lesson says: a text to read or a classmate's task is never waited for.
  const work = item.type === 'exam' ? null : workDone(item, mine, learnerId ?? mine[0]?.learnerId);
  const handIn = item.type === 'exam' ? mine.find((a) => a.taskId === '__exam__') : undefined, examSubmittedAt = handIn?.examSubmittedMs, again = !!handIn?.examOpenAgain;
  const checked = mine.filter((a) => (a.checked || (a.kept && savedUnit(a, item))) && a.taskId !== '__exam__');
  // What a lesson took in at its end. Teachers have it as handed in; on the learner's own pages it is sent, with no score.
  const sent = mine.filter((a) => a.takenIn && !a.checked);
  const { score, total, blank } = pointsOf(checked);
  const started = mine.some((a) => a.checked || a.survey || a.spoken || Object.keys(a.responses ?? {}).length > 0);
  const ended = item.type === 'practice' ? mine.filter((a) => a.checked || a.attempts).length : checked.length + sent.length;
  // Work sent in before its questions were taken out of the task still counts: never “1 of 0 tasks”.
  const tasksTotal = work ? work.of || Math.max(ended, 1) : item.taskCount ?? Math.max(mine.filter((a) => a.taskId !== '__exam__').length, 1);
  const allIn = work?.of ? work.done >= work.of : ended > 0 && ended >= tasksTotal;
  const toMark = examSubmittedAt ? checked.filter((a) => answerNeeds(a, item).mark).length : 0;
  const marked = !toMark && allIn && checked.some((a) => Object.entries(a.marks ?? {}).filter(([id]) => !a.ungradedIds?.includes(id)).map(([, mark]) => mark).some((m) => m.score !== null) || Object.values(a.marks ?? {}).some((m) => m.given && (m.fields || m.at)));
  const status: Status = again ? 'in-progress' : examSubmittedAt ? (marked ? 'marked' : 'submitted') : !started ? 'not-started' : allIn ? (marked ? 'marked' : 'submitted') : 'in-progress';
  const other = status === 'not-started' && forOthers(item, learnerId);
  const outOf = total + blank;
  const pct = outOf > 0 && !toMark && !again ? percent({ score, total: outOf }) : null;
  // Work done again counts as it was the first time. One task whose first try isn't known, and the lesson's isn't.
  const known = item.type !== 'exam' && pct !== null && checked.some((a) => a.first) && checked.every((a) => a.first || !((a.attempts ?? 1) > 1));
  const was = known ? pointsOf(checked.map((a) => (a.first ? { ...a, score: a.first.score, total: a.first.total } : a))) : null, wasOf = was ? was.total + was.blank : 0;
  const first = was && wasOf > 0 && (was.score !== score || wasOf !== outOf) ? { score: was.score, total: wasOf } : undefined;
  return { ...(other ? { other } : {}), ...(pct !== null && markingAgain(item) ? { marking: true } : {}), again, held: !!handIn?.examHeld, toMark, status, score, total: outOf, pct: first ? percent(first) : pct, ...(first ? { first } : {}), late: mine.some((a) => stillLate(a, item.due)), tasksDone: work?.of ? work.done : ended, tasksTotal, submittedAt: examSubmittedAt || Math.max(0, ...[...checked, ...sent].map((a) => a.submittedAt ?? 0)) || undefined };
}

const percent = (r: { score: number; total: number }) => Math.round((r.score / r.total) * 100);
/** The latest try, in percent: what the learner has now. */
export const nowPct = (r: Pick<ItemResult, 'pct' | 'first' | 'score' | 'total'>) => (r.first ? percent(r) : r.pct);
/** “First 2 of 8, now 8 of 8”, or nothing when there is one score to tell. */
export const triesSay = (r: Pick<ItemResult, 'first' | 'score' | 'total'>) => (r.first ? `First ${r.first.score} of ${r.first.total}, now ${r.score} of ${r.total}` : '');
/** The score, in a table and a download. */
export const scoreSays = (r: Pick<ItemResult, 'pct' | 'first' | 'score' | 'total'>) => (r.pct === null ? '' : triesSay(r) || `${r.score} / ${r.total}`);
/** Said once, by results where a learner's first and latest tries differ. */
export const FIRST_COUNTS = 'Averages count the first try.';

/** The class's average on one item: the mean of its learners' own results, whatever the number of their tasks. */
export function itemAverage(results: Pick<ItemResult, 'pct'>[]): number | null {
  const given = results.flatMap((r) => (r.pct === null ? [] : [r.pct]));
  return given.length ? Math.round(given.reduce((s, v) => s + v, 0) / given.length) : null;
}

/** Whether an average of these has an old score in it. */
export const isMarking = (results: Pick<ItemResult, 'marking'>[]) => results.some((r) => r.marking);

/** A learner's average: the mean of their results, and how many pieces of work it is from. */
export function averageOf(results: Pick<ItemResult, 'pct' | 'marking'>[]): { pct: number | null; n: number; marking: boolean } {
  return { pct: itemAverage(results), n: results.filter((r) => r.pct !== null).length, marking: isMarking(results) };
}
export const fromPieces = (n: number) => `from ${n} ${n === 1 ? 'piece' : 'pieces'} of work`;
/** Fewer results than this say too little about a learner to call for help. */
export const ENOUGH = 3;

// How far the class has got with one item: learners who have handed it in (or finished it)
// and learners who have started, out of the learners it is for.
export function itemProgress(item: Item, byLearner: Map<string, AnswerDoc[]>, learnerIds: string[]) {
  let done = 0, started = 0, of = 0;
  for (const id of learnerIds) {
    const { status: s, other } = itemResult(item, byLearner.get(id) ?? [], id);
    if (!other) of++;
    if (s === 'submitted' || s === 'marked') done++;
    else if (s === 'in-progress') started++;
  }
  return { done, started, of };
}

export const minutesOf = (a: Attendance) => (a.corrected ?? a.minutes) || 0;
/** One learner's lessons and minutes, taught live or written down by the teacher (register.ts), the same in every report: whole minutes, lesson by lesson. A lesson deleted
 *  since still counts, as the learner was there. */
export function timeInClass(attendance: Attendance[], uid: string) {
  const list = attendance.filter((a) => a.uid === uid), sum = (l: Attendance[]) => l.reduce((s, a) => s + Math.round(minutesOf(a)), 0);
  return { list, lessons: list.length, minutes: sum(list), in: (itemId: string) => list.find((a) => a.itemId === itemId), outside: (ids: string[]) => sum(list.filter((a) => !ids.includes(a.itemId))) };
}

const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export function csv(rows: (string | number)[][]) {
  return rows.map((r) => r.map(cell).join(',')).join('\n');
}
export function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([inWords('﻿' + text)], { type: 'text/csv' }));
  a.download = name.replace(/[^\w\- ]+/g, '').trim() + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
