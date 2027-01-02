import { useEffect, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../../lib/firebase';
import { COPY } from '../../lib/needs';
import { copyGivenBack, type AnswerDoc } from '../../lib/tasks';
import { partsOf, toBase64, type PageSize } from '../pdfData';

// A PDF given to a class. The learners' copy is a task in the class with this PDF in it (functions/learning/
// give-pdf-core.js makes it, without the answers), so answers, dates and reports work as in any lesson.
// The lines of a pen are kept apart: a learner's with their answers, the teacher's in penMarks until they are given back.

/** Where this PDF was given: kept with the file, where only teachers read it. */
export type Given = { id: string; classId: string; itemId: string; taskId: string; by: string; name: string; title: string; due: number | null; at: number };
export function useGiven(fileId: string, on = true): Given[] | null {
  const [list, setList] = useState<Given[] | null>(null);
  useEffect(() => {
    if (!on) return;
    return onSnapshot(collection(db, 'sharedDocs', fileId, 'private'), (s) => setList(s.docs.filter((d) => d.id.startsWith('given-')).map((d) => ({ ...(d.data() as Omit<Given, 'id'>), id: d.id })).sort((a, b) => b.at - a.at)), () => setList([]));
  }, [fileId, on]);
  return list;
}

export type LearnersCopy = { bytes: Uint8Array; sizes: PageSize[]; /** Where learners write, with the answers. */ boxes: JSONContent[]; /** What only teachers see, and where it stood. */ hidden: { page: number; x: number; y: number; w: number; h: number; text: string }[] };
// The open PDF makes its learners' copy, wherever it is asked for (the Share window stands outside it).
const makers = new Map<string, () => Promise<LearnersCopy>>();
export const canGive = (fileId: string) => makers.has(fileId);
export function useCopyMaker(fileId: string, make: (() => Promise<LearnersCopy>) | null) {
  useEffect(() => {
    if (!make) return;
    makers.set(fileId, make);
    return () => { if (makers.get(fileId) === make) makers.delete(fileId); };
  }, [fileId, make]);
}

export async function giveToClass(fileId: string, classId: string, ask: { title: string; say: string; due: number | null; /** In a lesson of the class, as a task; '' is a new lesson. */ lesson?: string; /** Under this topic of the class. */ topicId?: string | null; /** To read only: nobody writes on it or hands it in. */ read?: boolean }): Promise<{ itemId: string; taskId: string }> {
  const make = makers.get(fileId);
  if (!make) throw new Error('not open');
  const { bytes, sizes, boxes, hidden } = await make(), copy = Math.random().toString(36).slice(2, 12) + Date.now().toString(36), parts = partsOf(bytes);
  const at = (k: number) => doc(db, 'sharedDocs', fileId, 'private', `give-${copy}-${k}`);
  try {
    for (const [k, p] of parts.entries()) await setDoc(at(k), { data: toBase64(p) });
    return (await httpsCallable<Record<string, unknown>, { itemId: string; taskId: string }>(getFunctions(app, 'us-central1'), 'givePdfToClass', { timeout: 130_000 })({ classId, fileId, copy, parts: parts.length, pages: sizes.map((s) => ({ w: s.w, h: s.h })), boxes: JSON.parse(JSON.stringify(boxes)), hidden, ...ask })).data;
  } catch (e) {
    // Nothing was given: the copy that waited goes too.
    void Promise.all(parts.map((_, k) => deleteDoc(at(k)))).catch(() => {});
    throw e;
  }
}
/** The learner's copy as a task in a lesson, or in a new one: made and looked through in the same way. */
export const putInLesson = (fileId: string, classId: string, lesson: string, title: string) => giveToClass(fileId, classId, { title, say: '', due: null, lesson });
/** What the server said, when it had words of its own for why not. */
export const ownWords = (e: unknown) => (/(failed-precondition|permission-denied|invalid-argument)$/.test((e as { code?: string })?.code ?? '') && / /.test((e as Error).message) ? (e as Error).message : '');
/** Why it wasn't given. */
export const whyNotGiven = (e: unknown) => ownWords(e) || 'We couldn’t give the PDF to the class. Check your connection and try again. Your PDF is safe.';

/** Everybody's answers to one given PDF, for the class's teachers. */
export function useGivenAnswers(g: Given | null): AnswerDoc[] | null {
  const [got, setGot] = useState<{ id: string; list: AnswerDoc[] } | null>(null), id = g?.id ?? '', classId = g?.classId ?? '', taskId = g?.taskId ?? '';
  useEffect(() => (id ? onSnapshot(query(collection(db, 'classes', classId, 'answers'), where('taskId', '==', taskId)), (s) => setGot({ id, list: s.docs.map((d) => d.data() as AnswerDoc) }), () => setGot({ id, list: [] })) : undefined), [id, classId, taskId]);
  return got?.id === id ? got.list : null;
}

// ------------------------------------------------------------------ lines on the pages
/** `k`: a pen, a highlighter, a tick or a cross. `pts`: x, y, x, y… in shares of the page. `t`: how thick, 1 is the usual pen. */
export type Line = { p: number; k: 'pen' | 'mark' | 'tick' | 'cross'; c: string; t: number; pts: number[] };
export const readLines = (v: unknown): Line[] => { try { const l = JSON.parse(String(v ?? '[]')); return Array.isArray(l) ? l.filter((x) => x && Array.isArray(x.pts)) : []; } catch { return []; } };
/** Where a learner's own lines are among their answers. */
export const PEN = COPY;
export const penOf = (responses: Record<string, unknown> | undefined) => readLines((responses?.[PEN] as { pen?: string } | undefined)?.pen);

const penAt = (kind: 'penMarks' | 'penGiven', classId: string, taskId: string, uid: string) => doc(db, 'classes', classId, kind, `${taskId}_${uid}`);
/** The teacher's lines on one copy: as they are now for the teacher, as they were given back for the learner. Null while they load. */
export function usePenMarks(kind: 'penMarks' | 'penGiven', classId: string, taskId: string, uid: string): { lines: Line[]; there: boolean } | null {
  const [got, setGot] = useState<{ k: string; lines: Line[]; there: boolean } | null>(null), k = [kind, classId, taskId, uid].join('/');
  useEffect(() => (classId && taskId && uid ? onSnapshot(penAt(kind, classId, taskId, uid), (s) => setGot({ k, lines: readLines(s.data()?.lines), there: s.exists() }), () => setGot({ k, lines: [], there: false })) : undefined), [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return got?.k === k ? got : null;
}
export type Whose = { classId: string; itemId: string; taskId: string; learnerUid: string; learnerId: string };
const record = ({ learnerUid, learnerId, itemId, taskId }: Whose, lines: Line[], by: string) => ({ learnerUid, learnerId, itemId, taskId, lines: JSON.stringify(lines), by });
export const keepMarks = (w: Whose, lines: Line[], by: string) => setDoc(penAt('penMarks', w.classId, w.taskId, w.learnerUid), { ...record(w, lines, by), updatedAt: serverTimestamp() });
/** Gives the copy back: the learner sees the lines from now on. */
export async function giveBack(w: Whose, lines: Line[], by: string) {
  const b = writeBatch(db);
  b.set(penAt('penMarks', w.classId, w.taskId, w.learnerUid), { ...record(w, lines, by), updatedAt: serverTimestamp() });
  b.set(penAt('penGiven', w.classId, w.taskId, w.learnerUid), { ...record(w, lines, by), at: Date.now() });
  await b.commit();
  await copyGivenBack(w.classId, w.taskId, w.learnerUid, w.itemId);
}
