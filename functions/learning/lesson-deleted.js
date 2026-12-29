import { onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';

// A lesson a teacher deletes takes its tasks, their answer keys and the learners' answers with it, as its confirmation
// says. Deleting it can't be undone, so nothing here is wanted again. It runs only for the lesson that was just deleted:
// it never looks for what lessons deleted before left behind. Kept on purpose: attendance (the learner was there),
// recaps, the notebook's section, the class discussion and the files learners sent, which their portfolio shows.
// Pronunciation recordings are the exception: they are learners' voices, and go with the lesson.

/** What is kept beside the lesson and says which lesson it is about. */
const WITH_ITEM = ['answers', 'mistakes', 'surveyResponses', 'activities', 'feedbackChecks', 'sayChecks', 'examMarks', 'penMarks', 'penGiven', 'privateNotes', 'plays', 'caught', 'replays'];

async function clear(db, query) {
  for (;;) {
    const rows = await query.limit(200).get();
    for (const row of rows.docs) await db.recursiveDelete(row.ref);
    if (rows.size < 200) return;
  }
}

export async function clearDeletedLesson(db, classId, itemId) {
  const root = db.doc(`classes/${classId}`), item = root.collection('items').doc(itemId);
  const [cls, now] = await Promise.all([root.get(), item.get()]);
  if (!cls.exists || now.exists) return false; // the class goes by itself (learners/class.js); a lesson that is there is never cleared
  const tasks = await item.collection('tasks').select().get();
  for (const name of WITH_ITEM) await clear(db, root.collection(name).where('itemId', '==', itemId));
  // Learners' voices don't outlast the lesson they recorded them for.
  await clear(db, root.collection('files').where('itemId', '==', itemId).where('use', '==', 'say'));
  await clear(db, root.collection('deckProgress').where('deckKey', '==', `i_${itemId}`));
  for (const scope of [`i_${itemId}`, ...tasks.docs.map(t => `t_${t.id}`)])
    for (const name of ['examRuns', 'examMarks']) await clear(db, root.collection(name).where('scope', '==', scope));
  // The tasks go last: tried again after a failure, it still finds them.
  for (const part of await item.listCollections()) await db.recursiveDelete(part);
  return true;
}

export const lessonDeleted = onDocumentDeleted({ document: 'classes/{classId}/items/{itemId}', region: 'us-central1', maxInstances: 5, timeoutSeconds: 540, retry: true }, event =>
  clearDeletedLesson(getFirestore(), event.params.classId, event.params.itemId));
