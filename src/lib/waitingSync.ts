// Keeps each answer's "waiting" flag in step while a teacher has the class open, so the Classes
// list (which asks only for waiting answers) also counts work from before the flag existed.
import { useEffect, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { isAnswered, type AnswerKey, type Responses } from './questions';
import { unitDone } from './lessonWork';
import { keyRef, type AnswerDoc } from './tasks';
import { EXAM_MARKER, isMarked, savedUnit, waitingChange, waitingFlag, type NeedsItem } from './needs';
import { asHandedIn } from './versions';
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

// With No checking a learner presses nothing: their work is in when every question has an answer (as its status says) and
// they have stopped writing for a while, so that half a sentence isn't put in front of the teacher.
export const QUIET = 2 * 60_000;
const savedAt = (a: AnswerDoc) => (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
type Saved = 'in' | 'soon' | 'open' | null;
/** `in`: finished, to be marked. `soon`: finished just now. `open`: not finished. null: not work of this kind. */
export function savedState(a: AnswerDoc, item: NeedsItem | null | undefined, now = Date.now()): Saved {
  const unit = savedUnit(a, item);
  if (!unit) return null;
  return !unitDone(unit, [a]) ? 'open' : now - savedAt(a) < QUIET ? 'soon' : 'in';
}
const isFile = (r: unknown) => !!(r as { files?: unknown[] } | null | undefined)?.files?.length;
/** What there is to mark by hand in it: writing, and files and recordings sent. What is marked stays, whatever the learner does next. */
export function savedToMark(state: Saved, a: AnswerDoc, key: AnswerKey): string[] {
  const has = a.toMark ?? [], answers = a.responses ?? {};
  if (state !== 'in') return has.filter((id) => isMarked(a.marks?.[id]) || isAnswered(answers[id]));
  const files = Object.keys(answers).filter((id) => isFile(answers[id]) && (!key[id]?.ungraded || !!key[id]?.practise));
  return [...new Set([...has.filter((id) => isMarked(a.marks?.[id])), ...legacyToMark(key, answers), ...files])];
}

// The write that puts one answer's flag in step, or null when it already is.
async function waitingWrite(a: AnswerDoc, item: Item | undefined, keyOf: KeyOf): Promise<Patch | null> {
  if (!item) return null;
  if (olderChecked(a)) {
    const key = await keyOf(a.itemId, a.taskId);
    if (!key) return null;
    const toMark = legacyToMark(key, a.responses);
    return { toMark, waiting: waitingFlag({ toMark, marks: a.marks, corrections: a.corrections }) };
  }
  const saved = savedState(a, item);
  if (saved && (saved === 'in' || a.toMark?.length)) {
    const key = await keyOf(a.itemId, a.taskId);
    if (!key) return null;
    const toMark = savedToMark(saved, a, key), waiting = waitingFlag({ toMark, marks: a.marks, corrections: a.corrections });
    const same = [...toMark].sort().join() === [...(a.toMark ?? [])].sort().join();
    return same && waiting === !!a.waiting ? null : { toMark, waiting };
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
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!on || !classId || !answers.length || !items.length) return;
    let next = Infinity;
    if (keyOf.current?.classId !== classId) keyOf.current = { classId, read: keyReader(classId) };
    const read = keyOf.current.read;
    const byId = Object.fromEntries(items.map((i) => [i.id, i]));
    let left = BATCH;
    for (const a of answers) {
      if (left <= 0) break;
      const item = byId[a.itemId];
      const saved = savedState(a, item);
      if (saved === 'soon') next = Math.min(next, savedAt(a) + QUIET);
      // Work with no Check can be written in again, so it is looked at each time it is saved.
      const id = `${a.taskId}_${a.learnerUid}_${a.itemId}${saved ? `_${saved}_${savedAt(a)}` : ''}`;
      if (!item || tried.current.has(id)) continue;
      if (!olderChecked(a) && saved !== 'in' && !(saved && a.toMark?.length) && waitingChange(a, item) === null) continue;
      tried.current.add(id);
      left--;
      void waitingWrite(a, item, read).then((patch) => patch && updateDoc(answerDoc(classId, a), patch)).catch(() => {});
    }
    if (next === Infinity) return;
    const later = window.setTimeout(() => setTurn((n) => n + 1), Math.max(1000, next - Date.now() + 500));
    return () => window.clearTimeout(later);
  }, [classId, answers, items, on, turn]);
}

// Work finished with No checking while no teacher had the class open: found when a teacher looks at Home or Classes, from the
// answers saved since the last look on this device. Only classes with self-practice like that are asked about.
const LOOKED = 'll.savedLooked:';
const hasSaved = (items: Item[]) => items.some((i) => i.work?.units.some((u) => !!savedUnit({ taskId: u.t[0], checked: false }, i)));
export async function flagSaved(classId: string, items: Item[], since: number): Promise<number> {
  const byId = Object.fromEntries(items.map((i) => [i.id, i])), read = keyReader(classId);
  const snap = await getDocs(query(collection(db, 'classes', classId, 'answers'), where('updatedAt', '>', new Date(since))));
  const writes = await Promise.all(snap.docs.map(async (d) => {
    const a = asHandedIn(d.data() as AnswerDoc);
    if (!savedState(a, byId[a.itemId])) return 0;
    const patch = await waitingWrite(a, byId[a.itemId], read);
    return patch ? updateDoc(d.ref, patch).then(() => 1) : 0;
  }));
  return writes.reduce<number>((n, x) => n + x, 0);
}
/** `classIds`: the classes this teacher can mark in. */
export function useSavedWorkFlagged(classIds: string[], items: Record<string, Item[] | undefined>) {
  const looked = useRef(new Set<string>()), key = classIds.join(',');
  useEffect(() => {
    for (const id of classIds) {
      const list = items[id];
      if (!list || looked.current.has(id) || !hasSaved(list)) continue;
      looked.current.add(id);
      // Work finished in the last few minutes is looked at again next time.
      const from = Date.now() - 2 * QUIET;
      let since = 0;
      try { since = Number(localStorage.getItem(LOOKED + id)) || 0; } catch { /* everything is looked at, and nothing is written twice */ }
      void flagSaved(id, list, since).then(() => { try { localStorage.setItem(LOOKED + id, String(from)); } catch { /* the same next time */ } }, () => looked.current.delete(id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, items]);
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
