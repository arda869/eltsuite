import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../lib/firebase';
import { examAt, saveMark, setCorrection, type AnswerDoc } from '../lib/tasks';
import { checkRef, type FeedbackCheck } from '../feedback/checks';
import { backText, type SayBack, type SentTry, type Suggested } from './model';

// Between the teacher and what learners sent: suggestions, the feedback the teacher sends, and what a learner sent before.

const call = <T,>(data: Record<string, unknown>) => httpsCallable<Record<string, unknown>, T>(getFunctions(app, 'us-central1'), 'pronunciationSuggest', { timeout: 130_000 })(data).then((r) => r.data);
export type Ready = { on: boolean; ready: boolean };
export const askReady = () => call<Ready>({ action: 'status' });
let asked: Promise<Ready> | null = null;
/** Whether suggestions can be made; null until we know. */
export function useSuggestions(): Ready | null {
  const [now, setNow] = useState<Ready | null>(null);
  useEffect(() => { let on = true; asked ??= askReady().catch(() => { asked = null; return { on: false, ready: false }; }); void asked.then((r) => on && setNow(r)); return () => { on = false; }; }, []);
  return now;
}
export type Where = { classId: string; taskId: string; learnerUid: string; nodeId: string };
export const suggest = (w: Where, fileId: string) => call<Suggested>({ ...w, fileId });

/** The suggestions for one learner, by recording. Only the class's teachers can read them. */
export function useSuggested({ classId, taskId, learnerUid, nodeId }: Where): Record<string, Suggested> {
  const [tries, setTries] = useState<Record<string, Suggested>>({}), id = `${taskId}_${learnerUid}_${nodeId}`;
  useEffect(() => { setTries({}); return onSnapshot(doc(db, 'classes', classId, 'sayChecks', id), (s) => setTries((s.data()?.tries ?? {}) as Record<string, Suggested>), () => {}); }, [classId, id]);
  return tries;
}
/** How each recording sounded in IPA, as the teacher wrote it. Kept beside the suggestions, where no learner can read it. */
export function useWritten({ classId, taskId, learnerUid, nodeId }: Where): Record<string, string> {
  const [all, setAll] = useState<Record<string, string>>({}), id = `${taskId}_${learnerUid}_${nodeId}`;
  useEffect(() => { setAll({}); return onSnapshot(doc(db, 'classes', classId, 'sayChecks', id), (s) => setAll((s.data()?.written ?? {}) as Record<string, string>), () => {}); }, [classId, id]);
  return all;
}
export const keepWritten = (w: Where, fileId: string, written: string) => call<{ written: string }>({ action: 'heard', ...w, fileId, written });
/** Everyone's suggestions for one practice, to say in the list which ones need a listen. */
export function useTaskChecks(classId: string, taskId: string, nodeId: string): Record<string, Record<string, Suggested>> {
  const [all, setAll] = useState<Record<string, Record<string, Suggested>>>({});
  useEffect(() => onSnapshot(query(collection(db, 'classes', classId, 'sayChecks'), where('taskId', '==', taskId)), (s) => setAll(Object.fromEntries(s.docs.filter((d) => d.data().nodeId === nodeId).map((d) => [String(d.data().learnerUid), d.data().tries ?? {}]))), () => {}), [classId, taskId, nodeId]);
  return all;
}

/** Sends the teacher's feedback. It joins what was sent before, so both tries keep theirs. */
export async function sendBack(w: Where, itemId: string, before: SayBack[], back: SayBack, waiting: boolean, /** Where the suggestion waited. */ held?: string) {
  const words = back.words ?? [], score = words.length ? words.filter((x) => x.ok).length : null;
  await saveMark(w.classId, w.taskId, w.learnerUid, w.nodeId, { score, ...(words.length ? { max: words.length } : {}), comment: backText(back), given: true, say: [...before.filter((b) => b.file !== back.file), back] }, undefined, itemId);
  if (back.again || waiting) await setCorrection(w.classId, w.taskId, w.learnerUid, w.nodeId, { status: back.again ? 'open' : 'approved', at: Date.now() });
  if (held) await updateDoc(checkRef(w.classId, held), { state: 'given', givenAt: Date.now() });
}
/** The suggestion for this recording, with what the teacher changed in it. */
export type SayHeld<E> = FeedbackCheck<{ file: string }, E>;
export function useHeld<E>({ classId, taskId, learnerUid, nodeId }: Where, fileId: string): SayHeld<E> | null {
  const [held, setHeld] = useState<SayHeld<E> | null>(null), id = `say_${taskId}_${learnerUid}_${nodeId}`;
  useEffect(() => { setHeld(null); return onSnapshot(checkRef(classId, id), (s) => setHeld(s.exists() ? ({ ...(s.data() as SayHeld<E>), id: s.id }) : null), () => {}); }, [classId, id]);
  return held?.draft?.file === fileId ? held : null;
}
export const inExam = (w: Where, itemId: string) => examAt(w.classId, itemId, w.taskId, w.learnerUid).then((x) => x.exam).catch(() => false);

/** What a learner sent, and got back, in every pronunciation practice of this class. */
export type Before = { file: SentTry; at: number; right?: number; of?: number; /** Which words were counted. Only the same words are compared over time. */ words?: string };
export function useBefore(classId: string, learnerUid: string): Before[] {
  const [all, setAll] = useState<Before[]>([]);
  useEffect(() => { setAll([]); return onSnapshot(query(collection(db, 'classes', classId, 'answers'), where('learnerUid', '==', learnerUid)), (s) => setAll(s.docs.flatMap((d) => {
    const a = d.data() as AnswerDoc;
    return Object.entries(a.responses ?? {}).flatMap(([id, r]) => { const files = (r as unknown as { files?: SentTry[] } | null)?.files ?? []; return typeof files[0]?.secs === 'number' ? files.map((f) => ({ id, f })) : []; }).map(({ id, f }) => {
      const words = a.marks?.[id]?.say?.find((b) => b.file === f.id)?.words;
      return { file: f, at: f.at ?? 0, ...(words?.length ? { right: words.filter((w) => w.ok).length, of: words.length, words: words.map((w) => w.word).join(' ') } : {}) };
    });
  }).sort((x, y) => x.at - y.at)), () => {}); }, [classId, learnerUid]);
  return all;
}
