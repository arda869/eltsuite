import { doc } from 'firebase/firestore';
import { db } from './firebase';

/** The restricted task body is readable only by the selected learner audience. */
export const bodyRef = (classId: string, itemId: string, taskId: string) =>
  classId.startsWith('file:') ? doc(db, 'sharedDocs', classId.slice(5), 'tasks', taskId, 'private', 'body') : doc(db, 'classes', classId, 'items', itemId, 'tasks', taskId, 'private', 'body');
