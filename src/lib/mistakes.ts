import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { localDay } from './days';
import { db } from './firebase';
import { isCorrect, scoreQuestion, type AnswerKey, type QRef, type Responses } from './questions';
import { keyWithSame, shownAnswers, shownContent, shownKey } from './keptPlaces';
import { PACK_LABELS } from './pack';
import { textFor } from './questionText';

// A question's type in words, as the editor names it.
const NAMES: Record<string, string> = { ...PACK_LABELS, gap: 'Gap fill', mcq: 'Multiple choice', multi: 'Multiple choice', drop: 'Drag and drop', order: 'Word order', match: 'Matching', calendar: 'Calendar', clock: 'Clock' };
export const mistakeName = (type: string) => NAMES[type] ?? type;

// Mistake bank: every question a learner gets wrong in self-practice goes to their
// personal review deck with the right answer. It leaves the deck after being answered
// correctly on two separate days. The teacher sees each learner's most frequent areas.

export type Mistake = {
  id: string; // `${taskId}_${qid}_${uid}`
  learnerUid: string;
  learnerId: string;
  itemId: string;
  taskId: string;
  qid: string;
  type: string;
  prompt: string; // the question as text
  answer: string; // the right answer as text
  wrong: string; // what the learner wrote
  area?: string; // a tag: the lesson's topic or the task title
  wrongCount: number;
  rightDays: string[]; // days answered correctly in review
  nextAt: number; // when to review next
  done?: boolean;
  at?: unknown;
};

const col = (classId: string) => collection(db, 'classes', classId, 'mistakes');

export async function recordMistakes(classId: string, me: { learnerUid: string; learnerId: string }, itemId: string, taskId: string, saved: JSONContent | null, qs: QRef[], savedKey: AnswerKey, savedResponses: Responses, area = '') {
  const content = shownContent(saved), key = shownKey(keyWithSame(saved, savedKey)), responses = shownAnswers(saved, savedResponses);
  for (const q of qs) {
    const e = key[q.id];
    if (!e || e.kind === 'writing' || q.type === 'reflect' || scoreQuestion(e, responses[q.id]).max === 0) continue;
    if (isCorrect(e, responses[q.id])) continue;
    const id = `${taskId}_${q.id}_${me.learnerUid}`;
    const t = textFor(content, q.id, key, responses[q.id]);
    await setDoc(doc(col(classId), id), { ...me, itemId, taskId, qid: q.id, type: e.kind === 'pack' ? e.t : e.kind, ...t, area, wrongCount: 1, rightDays: [], nextAt: Date.now(), done: false, at: serverTimestamp() }, { merge: true }).catch(() => {});
  }
}

/** The mistakes that can be practised now. One answered right comes back another day. */
export const mistakesDue = (list: Mistake[], now = Date.now()) => list.filter((m) => !m.done && m.nextAt <= now);

export function useMistakes(classId: string, uid?: string, all = false) {
  const [list, setList] = useState<Mistake[]>([]);
  useEffect(() => {
    setList([]);
    if (!classId || (!uid && !all)) return;
    const qy = all ? col(classId) : query(col(classId), where('learnerUid', '==', uid));
    return onSnapshot(qy, (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Mistake, 'id'>) }))), () => {});
  }, [classId, uid, all]);
  return list;
}

// Review: right today → next review in 1 day, then 3 days; two right days and it is done.
export async function reviewMistake(classId: string, m: Mistake, right: boolean) {
  const today = localDay();
  if (!right) return setDoc(doc(col(classId), m.id), { wrongCount: (m.wrongCount ?? 1) + 1, nextAt: Date.now() + 10 * 60 * 1000 }, { merge: true });
  const days = m.rightDays.includes(today) ? m.rightDays : [...m.rightDays, today];
  const done = days.length >= 2;
  return setDoc(doc(col(classId), m.id), { rightDays: days, done, nextAt: Date.now() + (days.length >= 1 ? 3 : 1) * 24 * 60 * 60 * 1000 }, { merge: true });
}
export const removeMistake = (classId: string, id: string) => deleteDoc(doc(col(classId), id));
