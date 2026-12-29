import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import { classShut } from '../messages/classChat/shut';
import type { ClassDoc } from './classes';

export const DELETE_AFTER_DAYS = 30;

// Moves a class to "Recently deleted". It can be restored for 30 days.
export async function softDeleteClass(c: ClassDoc) {
  await updateDoc(doc(db, 'classes', c.id), { status: 'deleted', deletedAt: serverTimestamp() });
  classShut(c.id, 'deleted', c.name);
}
export async function restoreClass(c: ClassDoc) {
  await updateDoc(doc(db, 'classes', c.id), { status: 'active', deletedAt: null });
  classShut(c.id, '');
}

// Removes a class for good: learner accounts, answers, lessons, everything. The server does it
// (functions/learners/class.js), because learners' private notes and receipts are closed to teachers.
export async function purgeClass(c: ClassDoc) {
  await httpsCallable<{ classId: string }, { deleted: boolean }>(getFunctions(app, 'us-central1'), 'deleteClass', { timeout: 540_000 })({ classId: c.id });
}
