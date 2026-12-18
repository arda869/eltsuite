// Keeps each answer's "waiting" flag in step while a teacher has the class open, so the Classes
// list (which asks only for waiting answers) also counts work from before the flag existed.
import { useEffect, useRef } from 'react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isAnswered, type AnswerKey, type Responses } from './questions';
import { keyRef, type AnswerDoc } from './tasks';
import { EXAM_MARKER, waitingChange, waitingFlag } from './needs';
import type { Item } from './classes';

const answerDoc = (classId: string, a: AnswerDoc) =>
  doc(db, 'classes', classId, 'answers', a.taskId === EXAM_MARKER ? `__exam_${a.itemId}_${a.learnerUid}` : `${a.taskId}_${a.learnerUid}`);

// Long answers to read in an answer checked before they were recorded: from the answer key.
export function legacyToMark(key: AnswerKey, responses: Responses = {}): string[] {
  return Object.keys(key).filter((id) => key[id]?.kind === 'writing' && !key[id]?.ungraded && isAnswered(responses[id]));
}

// At most this many writes each time the answers change; the rest follow on the next change.
const BATCH = 40;

export function useWaitingInStep(classId: string, answers: AnswerDoc[], items: Item[], on: boolean) {
  const tried = useRef(new Set<string>());
  const keys = useRef(new Map<string, Promise<AnswerKey | null>>());
  useEffect(() => {
    if (!on || !classId || !answers.length || !items.length) return;
    const byId = Object.fromEntries(items.map((i) => [i.id, i]));
    let left = BATCH;
    for (const a of answers) {
      if (left <= 0) break;
      const item = byId[a.itemId];
      const id = `${a.taskId}_${a.learnerUid}_${a.itemId}`;
      if (!item || tried.current.has(id)) continue;
      if (a.checked && a.toMark === undefined && a.taskId !== EXAM_MARKER) {
        tried.current.add(id);
        left--;
        const k = `${a.itemId}/${a.taskId}`;
        if (!keys.current.has(k)) keys.current.set(k, getDoc(keyRef(classId, a.itemId, a.taskId)).then((s) => (s.data() ?? {}) as AnswerKey, () => null));
        void keys.current.get(k)!.then((key) => {
          if (!key) return;
          const toMark = legacyToMark(key, a.responses);
          return updateDoc(answerDoc(classId, a), { toMark, waiting: waitingFlag({ toMark, marks: a.marks, corrections: a.corrections }) });
        }).catch(() => {});
        continue;
      }
      const change = waitingChange(a, item);
      if (change === null) continue;
      tried.current.add(id);
      left--;
      void updateDoc(answerDoc(classId, a), { waiting: change }).catch(() => {});
    }
  }, [classId, answers, items, on]);
}
