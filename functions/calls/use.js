import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { isGenerationAdmin } from '../ai/allowance.js';
import { monthRange, videoUseOf, videoUseReport } from './use-core.js';

/** Super Admin → Use of video. */
export async function videoUseFor(db, auth, data, now = Date.now()) {
  if (!(await isGenerationAdmin(db, auth))) throw new HttpsError('permission-denied', 'Only super admins can see the use of video.');
  if (!monthRange(data?.month)) throw new HttpsError('invalid-argument', 'Choose a month.');
  return videoUseReport(db, data.month, now);
}
/** One teacher's own week of video, for their Settings; a super admin can ask for any teacher's. */
export async function teacherVideoUseFor(db, auth, data, now = Date.now()) {
  if (!auth?.uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const uid = data?.uid ?? auth.uid;
  if (typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid)) throw new HttpsError('invalid-argument', 'Choose a teacher.');
  if (uid !== auth.uid && !(await isGenerationAdmin(db, auth))) throw new HttpsError('permission-denied', 'You can only see your own use.');
  if ((await db.doc(`users/${uid}`).get()).get('role') !== 'teacher') throw new HttpsError('permission-denied', 'Only teachers have a use of video.');
  return videoUseOf(db, uid, now);
}
export const teacherVideoUse = onCall({ region: 'us-central1', maxInstances: 5, timeoutSeconds: 30 }, (req) => teacherVideoUseFor(getFirestore(), req.auth, req.data));
export const adminVideoUse = onCall({ region: 'us-central1', maxInstances: 2, timeoutSeconds: 60, memory: '512MiB' }, (req) => videoUseFor(getFirestore(), req.auth, req.data));
