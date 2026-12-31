// Who somebody is in Messages, and which organisation looks after them.
import { HttpsError } from 'firebase-functions/v2/https';
import { isKey } from './pairs.js';
import { hasTeacher } from '../orgs/no-teacher.js';
import { coveringNow } from '../learning/cover-rules.js';

export const OWNER = 'ardanurioglu@gmail.com';
export const lower = (v) => String(v ?? '').trim().toLowerCase();

export async function isSuper(db, token) {
  const email = lower(token?.email);
  if (!email || email.includes('/') || token?.proxyBy) return false;
  return email === OWNER || (token.email_verified === true && (await db.doc(`superAdmins/${email}`).get()).exists);
}
/** The person asking: their key in chats, their role, their class and their organisation. */
export async function whoIs(db, auth) {
  if (!auth?.uid || auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own account.');
  const profile = await db.doc(`users/${auth.uid}`).get(), learner = profile.get('role') === 'learner';
  const key = learner ? profile.get('learnerId') : auth.uid;
  if (!isKey(key) || !['learner', 'teacher'].includes(profile.get('role'))) throw new HttpsError('permission-denied', 'Sign in with your own account.');
  const classId = learner && isKey(profile.get('classId')) ? profile.get('classId') : null;
  return { uid: auth.uid, key, role: learner ? 'learner' : 'teacher', name: String(profile.get('displayName') ?? ''), classId, org: await orgOf(db, { key, role: learner ? 'learner' : 'teacher', classId }) };
}
/** The class a learner signs in to, by their learner id. */
export async function classOfLearner(db, key) {
  const found = await db.collection('users').where('learnerId', '==', key).limit(1).get(), id = found.docs[0]?.get('classId');
  return isKey(id) ? id : null;
}
export async function orgOf(db, { key, role, classId }) {
  const org = role === 'learner' ? (isKey(classId) ? (await db.doc(`classes/${classId}`).get()).get('org') : null) : (await db.doc(`accounts/${key}`).get()).get('org');
  return isKey(org) ? org : null;
}
export const teachersOf = (c) => [...(hasTeacher(c) ? [c.teacherId] : []), ...Object.keys(c?.coTeachers ?? {}), ...coveringNow(c).map(([k]) => k)];
