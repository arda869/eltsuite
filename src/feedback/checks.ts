import { allKnown, keepKnown } from '../lib/lastKnown';
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Mistake, MistakeRow } from '../../functions/ai/class-mistakes.js';

// Feedback AI wrote, waiting for a teacher: classes/{id}/feedbackChecks. Only the class's teachers can read it, and
// learners get nothing until it is sent. Writing, conversations and pronunciation all wait here (functions/learning/feedback-checks.js).

export type FeedbackCheck<Draft = unknown, Edit = unknown> = {
  id: string; kind: 'talk' | 'write' | 'say'; /** Everything of one task shares it. */ taskKey: string; /** Where it is checked. */ link?: string; title: string; uid: string; name: string; itemId?: string;
  at: number; givenAt?: number; state: 'waiting' | 'given'; opened?: boolean; draft: Draft; /** What the teacher changed. */ edit?: Edit | null; mistakes: Mistake[];
} & Record<string, unknown>;

const all = (classId: string) => collection(db, 'classes', classId, 'feedbackChecks');
export const checkRef = (classId: string, id: string) => doc(all(classId), id);

/** Everything waiting or sent for one task, the newest of each learner's only. Null while it loads. */
export function useChecks<D, E>(classId: string, taskKey: string): { checks: FeedbackCheck<D, E>[] | null; failed: boolean } {
  const [got, setGot] = useState<{ key: string; checks: FeedbackCheck<D, E>[] } | null>(null), [failed, setFailed] = useState(false), key = classId + taskKey;
  useEffect(() => {
    setFailed(false);
    if (!classId || !taskKey) return;
    return onSnapshot(query(all(classId), where('taskKey', '==', taskKey)), (s) => setGot({ key, checks: s.docs.map((d) => ({ ...(d.data() as FeedbackCheck<D, E>), id: d.id })).sort((a, b) => a.at - b.at) }), () => setFailed(true));
  }, [classId, taskKey, key]);
  return { checks: got?.key === key ? got.checks : null, failed };
}

/** What waits for this teacher in each class, one line for each task. */
export type Waiting = { key: string; itemId?: string; title: string; link: string; n: number };
export function useWaitingChecks(classIds: string[]): Record<string, Waiting[]> {
  const [by, setBy] = useState<Record<string, FeedbackCheck[]>>(() => allKnown('checks', classIds)), ids = classIds.join(' ');
  useEffect(() => {
    setBy(allKnown('checks', classIds));
    const stops = ids.split(' ').filter(Boolean).map((id) => onSnapshot(query(all(id), where('state', '==', 'waiting')), (s) => setBy((m) => ({ ...m, [id]: keepKnown(`checks ${id}`, s.docs.map((d) => ({ ...(d.data() as FeedbackCheck), id: d.id }))) })), () => {}));
    return () => stops.forEach((f) => f());
  }, [ids]);
  return useMemo(() => Object.fromEntries(Object.entries(by).map(([id, rows]) => [id, waitingOf(rows)])), [by]);
}
/** One line for each task. A draft of writing or pronunciation isn't counted: the work itself already waits to be marked. */
export function waitingOf(rows: Pick<FeedbackCheck, 'kind' | 'taskKey' | 'title' | 'link' | 'itemId'>[]): Waiting[] {
  const out = new Map<string, Waiting>();
  for (const r of rows) if (r.kind === 'talk' && r.link) out.set(r.taskKey, { key: r.taskKey, ...(r.itemId ? { itemId: r.itemId } : {}), title: r.title, link: r.link, n: (out.get(r.taskKey)?.n ?? 0) + 1 });
  return [...out.values()].sort((a, b) => b.n - a.n);
}
export const waitingWords = (n: number) => `${n} to check`;

/** Keeps the teacher's changes beside the draft, so another day or another teacher finds them. */
export const keepEdit = (classId: string, id: string, edit: unknown) => updateDoc(checkRef(classId, id), { edit, opened: true });
export const markOpened = (classId: string, id: string) => updateDoc(checkRef(classId, id), { opened: true }).catch(() => {});

export const mistakeRows = (checks: FeedbackCheck[]): MistakeRow[] => checks.map((c) => ({ uid: c.uid, name: c.name, mistakes: c.mistakes ?? [] }));
