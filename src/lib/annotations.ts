import { useEffect, useMemo, useState } from 'react';
import { addDoc, arrayUnion, collection, deleteDoc, doc, getDoc, onSnapshot, query, serverTimestamp, updateDoc, where, writeBatch, type Timestamp } from 'firebase/firestore';
import { db } from './firebase';
import { examAt } from './tasks';
import { deleteComment, useDeleted } from '../comments/deleting';

// Annotations are anchored to the text, not to the screen: a block (data-bk) and character
// offsets inside it, plus the quoted text. For a learner's long answer: the question and
// character offsets in the answer.
export type AnnColor = 'yellow' | 'green' | 'pink';
export type Reply = { by: string; name: string; text: string; at: number; teacher?: boolean };
export type Annotation = {
  id: string;
  taskId: string;
  target: 'task' | 'answer';
  bk?: string; // task text: block key
  qid?: string; // answer: question id
  learnerUid?: string; // answer: whose answer (private to them and the teacher)
  heldFor?: string; // the same, on an exam whose results aren't released: only teachers can read it (exam-given.js)
  start: number;
  end: number;
  quote: string;
  kind: 'highlight' | 'underline' | 'comment' | 'code';
  color?: AnnColor;
  code?: string; // correction code, e.g. T, WW, Sp
  visibility: 'class' | 'private' | 'held';
  replies: Reply[];
  /** It came with the feedback a teacher checked and sent, so sending again replaces it. */
  check?: true;
  at?: Timestamp;
};

const col = (classId: string) => collection(db, 'classes', classId, 'annotations');

/** `itemId`: the lesson a learner's answer is in. On an exam the note waits for the results, as the marks do. */
export async function addAnnotation(classId: string, { learnerUid, ...note }: Omit<Annotation, 'id' | 'at' | 'replies' | 'heldFor'> & { replies?: Reply[] }, itemId?: string) {
  const held = !!learnerUid && !!itemId && note.target === 'answer' && (await examAt(classId, itemId, note.taskId, learnerUid).catch(() => ({ held: false }))).held;
  const a = { ...note, ...(held ? { heldFor: learnerUid, visibility: 'held' as const } : learnerUid ? { learnerUid } : {}) };
  return addDoc(col(classId), { replies: [], ...a, at: serverTimestamp() });
}
/** Notes sent together with the marks, all of them or none (giveNotes.ts). One that is in already stays as it is, with its replies. */
export async function putAnnotations(classId: string, all: { id: string; held: boolean; note: Omit<Annotation, 'id' | 'at' | 'heldFor'> }[]) {
  const there = await Promise.all(all.map((x) => getDoc(doc(col(classId), x.id)))), batch = writeBatch(db);
  all.forEach(({ id, held, note: { learnerUid, ...note } }, i) => { if (!there[i].exists()) batch.set(doc(col(classId), id), { ...note, ...(held ? { heldFor: learnerUid, visibility: 'held' as const } : { learnerUid }), at: serverTimestamp() }); });
  return batch.commit();
}
export const updateAnnotation = (classId: string, id: string, patch: Partial<Pick<Annotation, 'color' | 'visibility' | 'kind'>>) => updateDoc(doc(col(classId), id), patch);
/** Without a word: marks that are put in again as others (ReadWriting.tsx). A teacher deleting one: removeMark. */
export const removeAnnotation = (classId: string, id: string) => deleteDoc(doc(col(classId), id));
/** A teacher deletes a mark or a comment, the same one in each paper of a group: it goes at once, with Undo. */
export const removeMark = (classId: string, a: Pick<Annotation, 'id' | 'kind'>, twins: string[] = [a.id]) => deleteComment({ kind: 'class', classId }, twins.map((id) => ({ id })), a.kind === 'comment' ? 'comment' : a.kind === 'code' ? 'mark' : a.kind);
export const replyTo = (classId: string, id: string, r: Reply) => updateDoc(doc(col(classId), id), { replies: arrayUnion(r) });

// Teacher: every annotation on a task. Learner: the class ones and their own private ones.
export function useAnnotations(classId: string, taskId: string, as: { teacher: boolean; uid?: string }) {
  const [list, setList] = useState<Annotation[]>([]), gone = useDeleted();
  useEffect(() => {
    setList([]);
    if (!classId || !taskId) return;
    const map = (s: { docs: { id: string; data: () => unknown }[] }) => s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Annotation, 'id'>) }));
    if (as.teacher) return onSnapshot(query(col(classId), where('taskId', '==', taskId)), (s) => setList(map(s).map((a) => (a.heldFor ? { ...a, learnerUid: a.heldFor } : a))), () => {});
    // Learners need two queries so the security rules can check each one.
    let a: Annotation[] = [];
    let b: Annotation[] = [];
    const u1 = onSnapshot(query(col(classId), where('taskId', '==', taskId), where('visibility', '==', 'class')), (s) => ((a = map(s)), setList([...a, ...b])), () => {});
    const u2 = as.uid ? onSnapshot(query(col(classId), where('taskId', '==', taskId), where('learnerUid', '==', as.uid)), (s) => ((b = map(s).filter((x) => x.visibility === 'private')), setList([...a, ...b])), () => {}) : () => {};
    return () => (u1(), u2());
  }, [classId, taskId, as.teacher, as.uid]);
  return useMemo(() => (list.some((a) => gone.has(a.id)) ? list.filter((a) => !gone.has(a.id)) : list), [list, gone]);
}

// Correction codes. Teachers can change them per class; learners can open the key.
export type Code = { code: string; meaning: string };
export const DEFAULT_CODES: Code[] = [
  { code: 'T', meaning: 'Tense' },
  { code: 'Gr', meaning: 'Grammar' },
  { code: 'WW', meaning: 'Wrong word' },
  { code: 'Sp', meaning: 'Spelling' },
  { code: 'WO', meaning: 'Word order' },
  { code: 'Prep', meaning: 'Preposition' },
  { code: '^', meaning: 'Missing word' },
  { code: 'Art', meaning: 'Article (a, an, the)' },
  { code: 'P', meaning: 'Punctuation' },
  { code: 'Agr', meaning: 'Agreement (he goes, they go)' },
  { code: '✓', meaning: 'Good use of language' },
];
