import { onDocumentDeleted } from 'firebase-functions/v2/firestore';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

// A lesson a teacher deletes takes its tasks, their answer keys and the learners' answers with it, as its confirmation
// says. Deleting it can't be undone, so nothing here is wanted again. It runs only for the lesson that was just deleted:
// it never looks for what lessons deleted before left behind. Kept on purpose: attendance (the learner was there),
// recaps, the notebook's section, the class discussion and the files learners sent, which their portfolio shows.
// Pronunciation recordings are the exception: they are learners' voices, and go with the lesson.

/** What is kept beside the lesson and says which lesson it is about. */
const WITH_ITEM = ['answers', 'mistakes', 'surveyResponses', 'activities', 'feedbackChecks', 'sayChecks', 'examMarks', 'extraTime', 'penMarks', 'penGiven', 'privateNotes', 'plays', 'caught', 'replays'];

async function clear(db, query) {
  for (;;) {
    const rows = await query.limit(200).get();
    for (const row of rows.docs) await db.recursiveDelete(row.ref);
    if (rows.size < 200) return;
  }
}

const holds = (n, key) => !!n && ((n.type === 'collab' && n.attrs?.docKey === key) || (n.content ?? []).some(c => holds(c, key)));
const RANK = ['view', 'comment', 'suggest', 'edit'];
/** A document that stood on its own in the class (src/beside/give.ts) is taken away from its learners, unless something else in
 *  the class has it too. They get back what they could do with it before, and never more than they could with it here. */
export async function takeDocBack(db, classId, itemId, docKey) {
  if (typeof docKey !== 'string' || !docKey || docKey.includes('/')) return false;
  const root = db.doc(`classes/${classId}`), kept = await root.collection('collabs').doc(docKey).get();
  if (!kept.exists) return false;
  for (const item of (await root.collection('items').get()).docs) {
    if (item.id === itemId) continue;
    if (item.get('docKey') === docKey || (await item.ref.collection('tasks').get()).docs.some(t => holds(t.get('content'), docKey))) return false;
  }
  await kept.ref.delete();
  const id = kept.get('fileDoc'), file = typeof id === 'string' && id && !id.includes('/') ? await db.doc(`sharedDocs/${id}`).get() : null, now = file?.get('docKey') === docKey ? file.get(`classes.${classId}`) : null;
  if (!now) return true;
  const before = kept.get('before'), back = RANK.includes(before) && RANK.indexOf(before) <= RANK.indexOf(now.role) ? { ...now, role: before } : FieldValue.delete();
  await file.ref.update({ [`classes.${classId}`]: back });
  return true;
}

export async function clearDeletedLesson(db, classId, itemId, was = {}) {
  const root = db.doc(`classes/${classId}`), item = root.collection('items').doc(itemId);
  const [cls, now] = await Promise.all([root.get(), item.get()]);
  if (!cls.exists || now.exists) return false; // the class goes by itself (learners/class.js); a lesson that is there is never cleared
  const tasks = await item.collection('tasks').select().get();
  if (was?.tool === 'doc') await takeDocBack(db, classId, itemId, was.docKey);
  if (was?.tool === 'file' || was?.tool === 'folder') await root.collection('givenFiles').doc(itemId).delete();
  if (was?.ask?.id) {
    await root.collection('surveyResults').doc(String(was.ask.id)).delete();
    await clear(db, root.collection('surveyDone').where('surveyId', '==', was.ask.id));
  }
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
  clearDeletedLesson(getFirestore(), event.params.classId, event.params.itemId, event.data?.data()));
