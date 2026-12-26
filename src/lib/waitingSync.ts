// Keeps each answer's "waiting" flag in step while a teacher has the class open, so the Classes
// list (which asks only for waiting answers) also counts work from before the flag existed.
import { useEffect, useRef } from 'react';
import { collection, doc, getDoc, getDocs, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isAnswered, type AnswerKey, type Responses } from './questions';
import { keyRef, type AnswerDoc } from './tasks';
import { EXAM_MARKER, waitingChange, waitingFlag } from './needs';
import type { Item } from './classes';

const answerDoc = (classId: string, a: AnswerDoc) =>
  doc(db, 'classes', classId, 'answers', a.taskId === EXAM_MARKER ? `__exam_${a.itemId}_${a.learnerUid}` : `${a.taskId}_${a.learnerUid}`);

// Long answers to read in an answer checked before they were recorded: from the answer key.
export function legacyToMark(key: AnswerKey, responses: Responses = {}): string[] {
  return Object.keys(key).filter((id) => key[id]?.kind === 'writing' && (!key[id]?.ungraded || !!key[id]?.practise) && isAnswered(responses[id]));
}

type KeyOf = (itemId: string, taskId: string) => Promise<AnswerKey | null>;
type Patch = { toMark?: string[]; waiting: boolean };

// An answer checked before the long answers to read were recorded on it.
const olderChecked = (a: AnswerDoc) => a.checked && a.toMark === undefined && a.taskId !== EXAM_MARKER;

// The write that puts one answer's flag in step, or null when it already is.
async function waitingWrite(a: AnswerDoc, item: Item | undefined, keyOf: KeyOf): Promise<Patch | null> {
  if (!item) return null;
  if (olderChecked(a)) {
    const key = await keyOf(a.itemId, a.taskId);
    if (!key) return null;
    const toMark = legacyToMark(key, a.responses);
    return { toMark, waiting: waitingFlag({ toMark, marks: a.marks, corrections: a.corrections }) };
  }
  const change = waitingChange(a, item);
  return change === null ? null : { waiting: change };
}

// Each task's key is read once.
function keyReader(classId: string): KeyOf {
  const keys = new Map<string, Promise<AnswerKey | null>>();
  return (itemId, taskId) => {
    const k = `${itemId}/${taskId}`;
    if (!keys.has(k)) keys.set(k, getDoc(keyRef(classId, itemId, taskId)).then((s) => (s.data() ?? {}) as AnswerKey, () => null));
    return keys.get(k)!;
  };
}

// At most this many writes each time the answers change; the rest follow on the next change.
const BATCH = 40;

export function useWaitingInStep(classId: string, answers: AnswerDoc[], items: Item[], on: boolean) {
  const tried = useRef(new Set<string>());
  const keyOf = useRef<{ classId: string; read: KeyOf } | null>(null);
  useEffect(() => {
    if (!on || !classId || !answers.length || !items.length) return;
    if (keyOf.current?.classId !== classId) keyOf.current = { classId, read: keyReader(classId) };
    const read = keyOf.current.read;
    const byId = Object.fromEntries(items.map((i) => [i.id, i]));
    let left = BATCH;
    for (const a of answers) {
      if (left <= 0) break;
      const item = byId[a.itemId];
      const id = `${a.taskId}_${a.learnerUid}_${a.itemId}`;
      if (!item || tried.current.has(id)) continue;
      if (!olderChecked(a) && waitingChange(a, item) === null) continue;
      tried.current.add(id);
      left--;
      void waitingWrite(a, item, read).then((patch) => patch && updateDoc(answerDoc(classId, a), patch)).catch(() => {});
    }
  }, [classId, answers, items, on]);
}

// The Classes list asks only for answers flagged as waiting. Work from before the flag was kept
// is flagged the first time a teacher's Classes list shows its class (once in each browser), so
// its count is right before anyone opens the class. Only answers that wait are written here;
// opening the class settles the rest.
const SETTLED = 'll.waitingSettled:';
export async function flagOlderWaiting(classId: string, items: Item[]): Promise<number> {
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const read = keyReader(classId);
  const snap = await getDocs(collection(db, 'classes', classId, 'answers'));
  const patches = await Promise.all(
    snap.docs.map(async (d) => {
      const a = d.data() as AnswerDoc;
      // Answers checked, marked or sent back since the flag began already carry it.
      if (a.waiting !== undefined) return null;
      const patch = await waitingWrite(a, byId[a.itemId], read);
      return patch?.waiting ? { ref: d.ref, patch } : null;
    }),
  );
  const writes = patches.filter((p): p is NonNullable<typeof p> => !!p);
  await Promise.all(writes.map(({ ref, patch }) => updateDoc(ref, patch)));
  return writes.length;
}

export function useOlderWaitingFlagged(classIds: string[], items: Record<string, Item[] | undefined>) {
  const started = useRef(new Set<string>());
  const key = classIds.join(',');
  useEffect(() => {
    for (const id of classIds) {
      const list = items[id];
      if (!list || started.current.has(id)) continue;
      try {
        if (localStorage.getItem(SETTLED + id)) continue;
      } catch {
        continue;
      }
      started.current.add(id);
      void flagOlderWaiting(id, list).then(
        () => {
          try {
            localStorage.setItem(SETTLED + id, '1');
          } catch {
            /* it runs again next time, and writes nothing new */
          }
        },
        () => started.current.delete(id),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, items]);
}
