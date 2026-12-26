// A page opened before exam marks were kept apart still writes them on the learner's answer. They are put in their
// place as soon as they are written (exam-given.js).
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { placeGiven, placeNote } from './exam-given.js';

const on = document => ({ document, region: 'us-central1', maxInstances: 4, retry: true });
const print = d => JSON.stringify([d?.marks ?? {}, d?.corrections ?? {}]);

export async function examAnswerGiven(db, event) {
  const before = event.data?.before?.data(), after = event.data?.after?.data();
  if (!after || print(after) === '[{},{}]' || print(before) === print(after)) return false;
  return placeGiven(db, db.doc(`classes/${event.params.classId}`), event.data.after.ref);
}
export const examMarksApart = onDocumentUpdated(on('classes/{classId}/answers/{answerId}'), event => examAnswerGiven(getFirestore(), event));
export const examNotesApart = onDocumentCreated(on('classes/{classId}/annotations/{noteId}'), event =>
  event.data?.get('target') === 'answer' ? placeNote(getFirestore(), getFirestore().doc(`classes/${event.params.classId}`), event.data.ref) : null);
