import { markingAgain } from './markingAgain';
import { said } from './said';
import { stillLate } from '../../functions/learning/late.js';
import { dayDiff, daysAgo } from './days';
import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import { answerNeeds } from './needs';
import type { AnswerDoc } from './tasks';
import type { Item } from './classes';
import type { Attendance } from './reports';

// What learners have been doing: one learner's full timeline, and the latest across classes.

export type Activity = {
  at: number;
  kind: 'submit' | 'check' | 'work' | 'live' | 'post' | 'reply' | 'file';
  title: string; // what happened, in a few words
  where?: string; // the lesson and task
  pct?: number | null;
  late?: boolean;
  itemId?: string;
  taskId?: string;
  classId?: string;
  learnerId?: string;
  name?: string;
};

const ms = (v: unknown) => (typeof v === 'number' ? v : (v as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0);

// Task titles, read once and kept.
const taskTitles = new Map<string, Promise<string>>();
export function taskTitle(classId: string, itemId: string, taskId: string) {
  const k = `${classId}/${itemId}/${taskId}`;
  if (!taskTitles.has(k))
    taskTitles.set(
      k,
      getDoc(doc(db, 'classes', classId, 'items', itemId, 'tasks', taskId))
        .then((s) => String(s.data()?.title || 'a task'))
        .catch(() => 'a task'),
    );
  return taskTitles.get(k)!;
}

export async function fromAnswer(a: AnswerDoc, classId: string, items: Item[]): Promise<Activity> {
  const item = items.find((i) => i.id === a.itemId);
  const task = await taskTitle(classId, a.itemId, a.taskId);
  // An exam with writing still to mark has no result yet.
  const pct = a.checked && !markingAgain(item) && a.total && !(item?.type === 'exam' && answerNeeds(a, item).mark) ? Math.round(((a.score ?? 0) / a.total) * 100) : null;
  const where = item ? `${item.title} · ${task}` : task;
  const base = { where, itemId: a.itemId, taskId: a.taskId, classId, learnerId: a.learnerId, late: item ? stillLate(a, item.due) : !!a.late };
  if (a.takenIn && !a.checked) return { ...base, at: a.takenIn, kind: 'submit', title: 'Answered in the lesson', pct: null };
  if (a.submittedAt) return { ...base, at: Math.max(a.submittedAt, ms(a.updatedAt)), kind: 'submit', title: 'Handed in', pct };
  if (a.checked) return { ...base, at: ms(a.updatedAt), kind: 'check', title: pct === null ? 'Checked their answers' : `Checked: ${a.score ?? 0} of ${a.total}`, pct };
  return { ...base, at: ms(a.updatedAt), kind: 'work', title: 'Worked on' };
}

// Everything one learner has done in a class, newest first. A part that can't be read is named in
// `missing`; the rest still shows. `again` reads everything once more.
export function useLearnerTimeline(classId: string, uid: string, learnerId: string, items: Item[]) {
  const [list, setList] = useState<Activity[] | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [turn, setTurn] = useState(0);
  const itemKey = items.map((i) => `${i.id}${i.title}${i.due ?? ''}`).join();
  useEffect(() => {
    if (!classId || !uid) return;
    let dead = false;
    setList(null);
    setMissing([]);
    (async () => {
      const read: [string, () => Promise<Activity[]>][] = [
        ['work', async () => Promise.all((await getDocs(query(collection(db, 'classes', classId, 'answers'), where('learnerUid', '==', uid)))).docs.map((d) => fromAnswer(d.data() as AnswerDoc, classId, items)))],
        ['live lessons', async () => (await getDocs(query(collection(db, 'classes', classId, 'attendance'), where('uid', '==', uid)))).docs.map((d) => {
          const a = d.data() as Attendance;
          const mins = Math.round((a.corrected ?? a.minutes) || 0);
          return { at: a.firstAt, kind: 'live' as const, title: `In ${a.minutes ? 'the live lesson' : 'the lesson'}, ${mins} min`, where: items.find((i) => i.id === a.itemId)?.title ?? 'a lesson', itemId: a.itemId };
        })],
        ['files', async () => (await getDocs(query(collection(db, 'classes', classId, 'files'), where('owner', '==', uid)))).docs.map((d) => d.data() as { name?: string; taskId?: string; createdAt?: unknown }).filter((f) => f.name) // without a name it is a part of a file
          .map((f) => ({ at: ms(f.createdAt), kind: 'file' as const, title: 'Added a file', where: f.name, taskId: f.taskId }))],
        ['discussion posts', async () => (await httpsCallable<{ classId: string; learnerId: string; learnerUid: string }, { entries: Activity[] }>(getFunctions(app, 'us-central1'), 'learnerDiscussionTimeline')({ classId, learnerId, learnerUid: uid })).data.entries],
      ];
      const got = await Promise.allSettled(read.map(([, f]) => f()));
      if (dead) return;
      const out: Activity[] = [], lost: string[] = [];
      got.forEach((r, i) => {
        if (r.status === 'fulfilled') return void out.push(...r.value);
        console.error(`Couldn’t load a learner’s ${read[i][0]}`, r.reason);
        lost.push(read[i][0]);
      });
      setMissing(lost);
      setList(out.filter((x) => x.at).sort((a, b) => b.at - a.at));
    })();
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, uid, learnerId, itemKey, turn]);
  return { list, missing, again: () => setTurn((n) => n + 1) };
}

// The latest work across classes, for the home screen.
export function useRecentWork(classIds: string[], items: Record<string, Item[]>) {
  const [byClass, setByClass] = useState<Record<string, Activity[]>>({});
  const [names, setNames] = useState<Record<string, Record<string, string>>>({});
  const key = classIds.join(',');
  const itemKey = classIds.map((c) => (items[c] ?? []).length).join();
  useEffect(() => {
    const offs = classIds.map((c) =>
      onSnapshot(
        query(collection(db, 'classes', c, 'answers'), orderBy('updatedAt', 'desc'), limit(12)),
        async (s) => {
          const acts = await Promise.all(s.docs.map((d) => fromAnswer(d.data() as AnswerDoc, c, items[c] ?? [])));
          setByClass((m) => ({ ...m, [c]: acts }));
        },
        () => {},
      ),
    );
    for (const c of classIds)
      getDocs(collection(db, 'classes', c, 'learners'))
        .then((s) => setNames((m) => ({ ...m, [c]: Object.fromEntries(s.docs.map((d) => [d.id, String(d.data().displayName ?? '')])) })))
        .catch(() => {});
    return () => offs.forEach((f) => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, itemKey]);
  return Object.entries(byClass)
    .flatMap(([c, list]) => list.map((a) => ({ ...a, name: names[c]?.[a.learnerId ?? ''] || 'A learner' })))
    .filter((a) => a.at)
    .sort((a, b) => b.at - a.at);
}

export function ago(at: number) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return dayDiff(at, Date.now()) < 7 ? daysAgo(at) : said(at, { day: 'numeric', month: 'short' });
}
