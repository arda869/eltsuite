import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';
import { clearLeftClasses } from './delete.js';
import { clearClassSurveys, clearPersonsAnswers } from '../surveys/core.js';
import { eraseClassChats } from '../messaging/class-shut.js';

// Removes a class for good. It runs here, not in the browser, because some of what a class holds is
// private to its learners (their notes, their survey receipts) or written only by the server, so the
// rules rightly keep a teacher from reading or deleting it one record at a time.
// The class record goes last: until then it stays in Recently deleted and can be tried again.
export async function deleteClassForGood(db, identities, realtime, auth, data) {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw new HttpsError('permission-denied', 'Leave the learner preview first.');
  const classId = data?.classId;
  if (typeof classId !== 'string' || !classId || classId.includes('/')) throw new HttpsError('invalid-argument', 'Choose a class.');
  const ref = db.doc(`classes/${classId}`);
  const found = await ref.get();
  if (!found.exists) return { deleted: true };
  const c = found.data();
  if (c.teacherId !== auth.uid) throw new HttpsError('permission-denied', 'Only the class’s own teacher can delete it.');
  if ((await db.doc(`accounts/${auth.uid}`).get()).get('suspended') === true) throw new HttpsError('permission-denied', 'This account is suspended.');
  if (c.status !== 'deleted') throw new HttpsError('failed-precondition', 'Move the class to Recently deleted first.');

  // Its chats first, while everybody in them is still known: messages, voice notes, pictures and files go with the class.
  await eraseClassChats(db, classId, FieldValue.delete());
  for (const learner of (await ref.collection('learners').get()).docs) {
    const uid = learner.get('authUid');
    if (typeof uid !== 'string' || !uid || uid.includes('/') || uid === auth.uid) continue;
    const profile = await db.doc(`users/${uid}`).get();
    // Never a teacher taking a training course, or a learner who is in another class.
    if (profile.get('role') !== 'learner' || profile.get('classId') !== classId) continue;
    try { await identities.deleteUser(uid); }
    catch (error) { if (error?.code !== 'auth/user-not-found') throw error; }
    await clearLeftClasses(db, profile, uid);
    await clearPersonsAnswers(db, uid);
    await db.recursiveDelete(profile.ref);
  }
  for (const root of ['sessions', 'copies', 'classOwners', 'classTeachers', 'notebookAccess', 'notebookFlags', 'notebookPages', 'notebookPoint']) await realtime.ref(`${root}/${classId}`).remove();
  for (const part of await ref.listCollections()) await db.recursiveDelete(part);
  if (typeof c.classCode === 'string' && c.classCode && !c.classCode.includes('/')) {
    const code = await db.doc(`classCodes/${c.classCode}`).get();
    if (code.exists && code.get('classId') === classId) await code.ref.delete();
  }
  // Who was invited to its lessons, and who came to the video with a link.
  for (const kind of ['sessionInvites', 'visitorPasses']) for (const d of (await db.collection(kind).where('classId', '==', classId).get()).docs) await d.ref.delete();
  await clearClassSurveys(db, classId);
  await ref.delete();
  return { deleted: true };
}

export const deleteClass = onCall({ region: 'us-central1', maxInstances: 5, timeoutSeconds: 540, memory: '512MiB' }, req =>
  deleteClassForGood(getFirestore(), getAuth(), getDatabase(), req.auth, req.data));
