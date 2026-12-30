import { collection, deleteDoc, doc, getDocs, limit, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from './firebase';

// A teacher's quick notes to themselves, written while teaching: classes/{classId}/privateNotes/{id}. Only the teacher
// who wrote one can read it (firestore.rules): not learners, colleagues, organisation admins or super admins.
export type PrivateNote = { id: string; uid: string; itemId: string; text: string; at: number };
export const NOTE_MAX = 500;

const col = (classId: string) => collection(db, 'classes', classId, 'privateNotes');
export const saveNote = (classId: string, itemId: string, uid: string, text: string) => setDoc(doc(col(classId)), { uid, itemId, text: text.trim().slice(0, NOTE_MAX), at: serverTimestamp() });
export const deleteNote = (classId: string, id: string) => deleteDoc(doc(col(classId), id));
/** Whether this teacher has notes from a lesson. Null when we can't tell, without a connection. */
export const hasNotes = (classId: string, itemId: string, uid: string): Promise<boolean | null> => Promise.race([
  getDocs(query(col(classId), where('uid', '==', uid), where('itemId', '==', itemId), limit(1))).then((s) => (s.empty && s.metadata?.fromCache ? null : !s.empty), () => null),
  new Promise<null>((r) => window.setTimeout(() => r(null), 2500)),
]);
/** This teacher's own notes from a lesson, newest first. */
export const watchNotes = (classId: string, itemId: string, uid: string, then: (notes: PrivateNote[]) => void, failed: () => void) =>
  onSnapshot(query(col(classId), where('uid', '==', uid), where('itemId', '==', itemId)), (s) => then(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: 'estimate' });
    return { id: d.id, uid, itemId, text: String(x.text ?? ''), at: x.at?.toMillis?.() ?? Date.now() };
  }).sort((a, b) => b.at - a.at)), failed);
