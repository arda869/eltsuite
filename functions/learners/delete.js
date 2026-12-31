import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { clearBlocks } from '../safety/block.js';
import { clearOwnChats } from '../messaging/later-clear.js';
import { clearSafety } from '../safety/reports.js';
import { clearChecks } from '../learning/feedback-checks.js';
import { clearKept } from '../learning/lesson-bin.js';
import { clearPersonsAnswers } from '../surveys/core.js';
import { getAuth } from 'firebase-admin/auth';

/** Their recordings from Pronunciation, and what was suggested about them; what they marked in recordings, and how often they played them; extra time they had in tests. A voice doesn't outlast the learner's place in the class. */
export async function clearVoices(db, classId, uid, learnerId = '') {
  const root = `classes/${classId}/`;
  for (const q of [db.collection(root + 'files').where('owner', '==', uid).where('use', '==', 'say'), db.collection(root + 'sayChecks').where('learnerUid', '==', uid), ...['caught', 'plays'].map((x) => db.collection(root + x).where('uid', '==', uid)), ...(learnerId ? [db.collection(root + 'extraTime').where('learnerId', '==', learnerId)] : [])])
    for (const d of (await q.get()).docs) await d.ref.delete();
  await clearKept(db, classId, uid, ['files', 'sayChecks', 'caught', 'plays', 'feedbackChecks']); // in lessons that are in Recently deleted
}

/** The same in the classes they were moved out of (change.js), when their account goes. */
export async function clearLeftClasses(db, profile, uid) {
  for (const id of profile?.get('movedFrom') ?? []) if (typeof id === 'string' && id && !id.includes('/')) { await clearChecks(db, id, uid); await clearVoices(db, id, uid, profile.get('learnerId')); }
}

export async function deleteLearnerIdentityForClass(db, identities, auth, data) {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw new HttpsError('permission-denied', 'Leave the learner preview first.');
  const classId = data?.classId;
  const learnerId = data?.learnerId;
  if (typeof classId !== 'string' || !classId || classId.includes('/') || typeof learnerId !== 'string' || !learnerId || learnerId.includes('/'))
    throw new HttpsError('invalid-argument', 'Choose a learner in a class.');
  const classDoc = await db.doc(`classes/${classId}`).get();
  if (!classDoc.exists) throw new HttpsError('not-found', 'We couldn’t find this class. It may have been deleted.');
  const c = classDoc.data();
  if (c.teacherId !== auth.uid && c.coTeachers?.[auth.uid]?.role !== 'co')
    throw new HttpsError('permission-denied', 'Only a class teacher can remove learners.');
  if ((await db.doc(`accounts/${auth.uid}`).get()).get('suspended') === true) throw new HttpsError('permission-denied', 'This account is suspended.');
  const learner = await db.doc(`classes/${classId}/learners/${learnerId}`).get();
  if (!learner.exists) return { deleted: true };
  const uid = learner.get('authUid');
  if (typeof uid !== 'string' || !uid || uid.includes('/')) throw new HttpsError('failed-precondition', 'This learner has no valid sign-in account.');
  const profile = await db.doc(`users/${uid}`).get();
  if (profile.exists && (profile.get('role') !== 'learner' || profile.get('classId') !== classId || profile.get('learnerId') !== learnerId))
    throw new HttpsError('failed-precondition', 'This sign-in account belongs to someone else.');
  try { await identities.deleteUser(uid); }
  catch (error) { if (error?.code !== 'auth/user-not-found') throw error; }
  await clearChecks(db, classId, uid);
  await db.doc(`classes/${classId}/support/${learnerId}`).delete();
  await clearVoices(db, classId, uid, learnerId);
  await clearLeftClasses(db, profile, uid);
  await clearBlocks(db, learnerId);
  await clearOwnChats(db, learnerId);
  await clearSafety(db, learnerId);
  await clearPersonsAnswers(db, uid);
  for (const root of ['spokenWordUse', 'aiAgreements']) await db.doc(`${root}/${uid}`).delete();
  return { deleted: true };
}

export const deleteLearnerIdentity = onCall({ region: 'us-central1', maxInstances: 5 }, req =>
  deleteLearnerIdentityForClass(getFirestore(), getAuth(), req.auth, req.data));
