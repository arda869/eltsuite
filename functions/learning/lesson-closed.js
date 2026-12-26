import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabaseWithUrl } from 'firebase-admin/database';

// The copies learners share in a lesson are in the Realtime Database, whose rules can't see that the lesson is hidden
// or locked. This says so there: copies/{class}/{task}/shut is there while the lesson is closed, and
// database.rules.json takes no answers into a copy that has it. It reads the lesson as it is now, so two changes
// close together, or one told twice, end the same way.

const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
const isShut = (d) => !!d && (!!d.hidden || !!d.locked);
const isKey = (v) => typeof v === 'string' && v.length > 0 && v.length < 150 && !/[/.#$[\]]/.test(v);

export async function markClosedLesson(db, realtime, classId, itemId) {
  const root = db.doc(`classes/${classId}`), itemRef = root.collection('items').doc(itemId);
  const [cls, item] = await Promise.all([root.get(), itemRef.get()]);
  if (!cls.exists || !item.exists) return 0; // deleted: its copies go with it
  const families = [...new Set((await itemRef.collection('tasks').select('family').get()).docs.map((t) => t.get('family') || t.id))].filter(isKey);
  if (!families.length) return 0;
  const shut = isShut(item.data()) ? true : null;
  await realtime.ref(`copies/${classId}`).update(Object.fromEntries(families.map((f) => [`${f}/shut`, shut])));
  return families.length;
}

export const lessonOpenedOrClosed = onDocumentWritten({ document: 'classes/{classId}/items/{itemId}', region: 'us-central1', maxInstances: 5, retry: true }, async (event) => {
  const was = event.data?.before.data(), now = event.data?.after.data();
  if (!was || !now || isShut(was) === isShut(now)) return;
  await markClosedLesson(getFirestore(), getDatabaseWithUrl(RTDB), event.params.classId, event.params.itemId);
});
