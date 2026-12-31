// What breaks for teachers and learners, as deployed functions. keep.js keeps it, clean.js says what may be kept, and the
// email goes with the invitations' (functions/notifications/invitations.js).
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { getFirestore } from 'firebase-admin/firestore';
import { isSuper } from '../safety/people.js';
import { faultOf } from './clean.js';
import { changeFault, idOf, keepFault } from './keep.js';

// So many from one person or one connection in an hour, counted in memory only: a page that breaks over and over sends no more.
const A_WHILE = 3600e3, MOST = 40, seen = new Map();
export function mayTell(key, now = Date.now(), list = seen) {
  if (list.size > 5000) list.clear();
  const s = list.get(key);
  if (!s || now - s.at > A_WHILE) { list.set(key, { at: now, n: 1 }); return true; }
  s.n += 1;
  return s.n <= MOST;
}
// Sign-in pages break too, so it takes a report from somebody who isn't signed in.
export const reportError = onCall({ region: 'us-central1', maxInstances: 2, concurrency: 40, invoker: 'public' }, async (req) => {
  const f = faultOf(req.data), uid = req.auth?.uid ?? '';
  if (!f || !mayTell(uid || req.rawRequest?.ip || 'unknown')) return { kept: false };
  const kept = await keepFault(getFirestore(), f, uid);
  return { kept, ...(kept ? { ref: idOf(f) } : {}) }; // for Report a problem
});
export const answerError = onCall({ region: 'us-central1', maxInstances: 2 }, async (req) => {
  const db = getFirestore();
  if (!req.auth || !(await isSuper(db, req.auth.token))) throw new HttpsError('permission-denied', 'Only super admins can change this.');
  if (!(await changeFault(db, req.data))) throw new HttpsError('not-found', 'We couldn’t find that error. It may have been deleted.');
  return { done: true };
});
