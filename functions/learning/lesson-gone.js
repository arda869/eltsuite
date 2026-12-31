import { onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { onCall } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { deletedLessonFor, keepDeletedLesson } from './lesson-bin.js';

// A class's Recently deleted, as deployed functions (lesson-bin.js).
export const lessonDeleted = onDocumentDeleted({ document: 'classes/{classId}/items/{itemId}', region: 'us-central1', maxInstances: 5, timeoutSeconds: 540, memory: '512MiB', retry: true }, event =>
  keepDeletedLesson(getFirestore(), event.params.classId, event.params.itemId, event.data?.data()));
export const deletedLesson = onCall({ region: 'us-central1', maxInstances: 5, timeoutSeconds: 300, memory: '512MiB' }, req =>
  deletedLessonFor(getFirestore(), req.auth, req.data));
