// Where a lesson's plan is kept: one record under the lesson that only its teachers can read (firestore.rules),
// beside nothing else: classes/{class}/items/{lesson}/private/plan, or sharedDocs/{file}/private/plan for a
// lesson in My Files. The Procedure of each stage is not here: it is the task's teacher's notes.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc, type DocumentData } from 'firebase/firestore';
import { db } from './firebase';
import { FILE_LESSON, lessonBase, notesRef, saveNotes } from './tasks';
import { EMPTY_PLAN, planForCopy, planWritten, readPlan, type CopyTo, type LessonPlan, type StageExtra } from './lessonPlan';

export const planRef = (classId: string, itemId: string) => doc(db, ...lessonBase(classId, itemId), 'private', 'plan');
/** A lesson in My Files, as the class and lesson ids everything here takes (lib/tasks.ts). */
export const fileLesson = (fileId: string): [string, string] => [FILE_LESSON + fileId, fileId];
/** A lesson's plan as it is saved, or null when nothing has been written in one. */
export const loadPlan = async (classId: string, itemId: string): Promise<DocumentData | null> => {
  const s = await getDoc(planRef(classId, itemId)).catch(() => null);
  return s?.exists() && planWritten(readPlan(s.data())) ? s.data() : null;
};
/** Puts a lesson's plan with a copy of it (`ids`: each old task's or section's id → its copy's). Nothing to copy: nothing is written. */
export async function placePlan(plan: DocumentData | null | undefined, classId: string, itemId: string, ids: Record<string, string>, to: CopyTo) {
  if (!plan) return;
  const next = planForCopy(readPlan(plan), ids, to);
  if (planWritten(next)) await setDoc(planRef(classId, itemId), { ...next, updatedAt: serverTimestamp() });
}
/** One task copied: its aim, minutes and interaction go with it, as its notes do. */
export async function copyStage(from: [string, string, string], to: [string, string, string]) {
  const stage = readPlan(await loadPlan(from[0], from[1])).stages[from[2]];
  if (stage) await setDoc(planRef(to[0], to[1]), { stages: { [to[2]]: stage }, updatedAt: serverTimestamp() }, { merge: true });
}
/** The minutes an imported task was made for, in the Time column of the lesson's plan, where a teacher can change them. */
export async function keepStageMinutes(fileId: string | undefined, classId: string, itemId: string, minutes: Record<string, number>) {
  const stages = Object.fromEntries(Object.entries(minutes).filter(([id, n]) => id && Number.isInteger(n) && n > 0).map(([id, n]) => [id, { minutes: n }]));
  if (Object.keys(stages).length) await setDoc(planRef(...(fileId ? fileLesson(fileId) : ([classId, itemId] as [string, string]))), { stages, updatedAt: serverTimestamp() }, { merge: true }).catch(() => undefined);
}

const SAVE_AFTER = 600;
type Saving = 'saved' | 'saving' | 'error';
/** A change to the plan: whole fields, or one stage's or one fact's own fields. Teachers who work together only
 *  overwrite each other in the same field. */
export type PlanPatch = Partial<Omit<LessonPlan, 'stages' | 'facts'>> & { stages?: Record<string, StageExtra>; facts?: Partial<LessonPlan['facts']> };
const joined = (a: PlanPatch, b: PlanPatch): PlanPatch => ({
  ...a, ...b,
  ...(a.stages || b.stages ? { stages: { ...a.stages, ...Object.fromEntries(Object.entries(b.stages ?? {}).map(([id, s]) => [id, { ...a.stages?.[id], ...s }])) } } : {}),
  ...(a.facts || b.facts ? { facts: { ...a.facts, ...b.facts } } : {}),
});

export function useLessonPlan(classId: string, itemId: string, on: boolean) {
  const [saved, setSaved] = useState<DocumentData | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [saving, setSaving] = useState<Saving>('saved');
  // Written here and not yet seen back from the database.
  const [mine, setMine] = useState<PlanPatch>({});
  const waiting = useRef<PlanPatch>({});
  const timer = useRef<number>();
  const at = useRef<[string, string]>([classId, itemId]);
  at.current = [classId, itemId];
  useEffect(() => {
    if (!on) return;
    setState('loading');
    return onSnapshot(planRef(classId, itemId), (s) => { setSaved(s.exists() ? s.data() : {}); setState('ready'); }, () => setState('failed'));
  }, [classId, itemId, on]);
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const patch = waiting.current;
    if (!Object.keys(patch).length) return true;
    waiting.current = {};
    try {
      await setDoc(planRef(...at.current), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
      if (!Object.keys(waiting.current).length) { setMine({}); setSaving('saved'); }
      return true;
    } catch {
      waiting.current = joined(patch, waiting.current);
      setSaving('error');
      return false;
    }
  }, []);
  const change = useCallback((patch: PlanPatch) => {
    waiting.current = joined(waiting.current, patch);
    setMine((m) => joined(m, patch));
    setSaving('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_AFTER);
  }, [flush]);
  // Leaving the plan, or closing the page: what was just typed is saved.
  useEffect(() => {
    const now = () => void flush();
    window.addEventListener('pagehide', now);
    return () => { window.removeEventListener('pagehide', now); now(); };
  }, [flush]);
  const plan = useMemo(() => {
    const base = saved ?? {};
    return readPlan({ ...base, ...mine, stages: joined({ stages: base.stages ?? {} }, { stages: mine.stages ?? {} }).stages, facts: { ...(base.facts ?? {}), ...mine.facts } });
  }, [saved, mine]);
  return { plan: state === 'loading' ? EMPTY_PLAN : plan, state, saving, change, flush };
}

export type Note = { text: string; doc: JSONContent | null };
/** Every stage's Procedure: the tasks' own teacher's notes, live, so a change here is there and the other way round. */
export function useTaskNotes(classId: string, itemId: string, taskIds: string[], on: boolean) {
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [failed, setFailed] = useState(false);
  const waiting = useRef<Record<string, Note>>({});
  const timer = useRef<number>();
  const key = taskIds.join(',');
  useEffect(() => {
    if (!on || !key) return;
    const offs = key.split(',').map((id) => onSnapshot(notesRef(classId, itemId, id), (s) => {
      if (waiting.current[id]) return; // still being typed here
      setNotes((all) => ({ ...all, [id]: { text: String(s.data()?.text ?? ''), doc: (s.data()?.doc as JSONContent | undefined) ?? null } }));
    }, () => setNotes((all) => ({ ...all, [id]: all[id] ?? { text: '', doc: null } }))));
    return () => offs.forEach((off) => off());
  }, [classId, itemId, key, on]);
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const batch = waiting.current;
    waiting.current = {};
    const lost = (await Promise.all(Object.entries(batch).map(([id, n]) => saveNotes(classId, itemId, id, n.text, n.doc).then(() => null, () => id)))).filter((id): id is string => !!id);
    for (const id of lost) waiting.current[id] ??= batch[id];
    setFailed(lost.length > 0);
    return !lost.length;
  }, [classId, itemId]);
  const change = useCallback((id: string, d: JSONContent, text: string) => {
    waiting.current[id] = { text, doc: d };
    setNotes((all) => ({ ...all, [id]: { text, doc: d } }));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_AFTER);
  }, [flush]);
  useEffect(() => {
    const now = () => void flush();
    window.addEventListener('pagehide', now);
    return () => { window.removeEventListener('pagehide', now); now(); };
  }, [flush]);
  return { notes, failed, change, flush };
}
