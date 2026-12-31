import { getFunctions, httpsCallable } from 'firebase/functions';
import { showUndo } from '../components/UndoToast';
import { deleteItem, type Item } from './classes';
import { app } from './firebase';

// A class's Recently deleted (classes/{c}/deletedItems). The server puts a deleted lesson there with everything done in it,
// takes it out again, and deletes it for good after 30 days (functions/learning/lesson-bin.js).
export type DeletedItem = { id: string; item: Omit<Item, 'id'>; title: string; deletedAt: number; restored?: boolean };

const go = (action: 'restore' | 'erase', classId: string, itemId: string) =>
  httpsCallable(getFunctions(app, 'us-central1'), 'deletedLesson', { timeout: 300_000 })({ action, classId, itemId });
export const restoreItem = (classId: string, itemId: string) => go('restore', classId, itemId).then(() => {});
export const eraseItem = (classId: string, itemId: string) => go('erase', classId, itemId).then(() => {});
/** Deletes it, and offers it back. */
export const deleteWithUndo = (classId: string, item: Pick<Item, 'id' | 'title'>) =>
  deleteItem(classId, item.id).then(() => showUndo(`“${item.title}” is deleted.`, () => restoreItem(classId, item.id)));
