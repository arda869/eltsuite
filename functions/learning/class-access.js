import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { refreshClassDocumentAccess } from '../collab/access.js';
import { syncNotebookAccess } from '../collab/notebook.js';
import { coveringNow } from './cover-rules.js';

const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
const validId = id => typeof id === 'string' && id.length > 0 && id.length < 150 && !id.includes('/');

export async function syncClassAccess(db, realtime, classId, requester) {
  if (!validId(classId)) throw new HttpsError('invalid-argument', 'Choose a class.');
  const snap = await db.doc(`classes/${classId}`).get();
  if (!snap.exists) throw new HttpsError('not-found', 'We couldn’t find this class. It may have been deleted.');
  const c = snap.data();
  const teachers = Object.fromEntries(Object.entries(c.coTeachers ?? {})
    .filter(([, entry]) => entry?.role === 'co').map(([uid]) => [uid, true]));
  // A cover teacher has the last moment of their days here, and database.rules.json looks at the clock.
  for (const [uid, t] of coveringNow(c)) teachers[uid] = t.until;
  if (requester && requester !== c.teacherId && !teachers[requester])
    throw new HttpsError('permission-denied', 'Only this class’s teachers can control the live lesson.');
  if (requester && (await db.doc(`accounts/${requester}`).get()).get('suspended') === true) throw new HttpsError('permission-denied', 'This account is suspended.');
  await realtime.ref().update({ [`classOwners/${classId}`]: c.teacherId, [`classTeachers/${classId}`]: teachers });
  return { owner: c.teacherId, coTeachers: Object.keys(teachers).length };
}

export const claimLiveClass = onCall({ region: 'us-central1', maxInstances: 10 }, req => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (req.auth.token?.proxyBy) throw new HttpsError('permission-denied', 'Live teaching isn’t available in this view.');
  return syncClassAccess(getFirestore(), getDatabase(undefined, RTDB), req.data?.classId, req.auth.uid);
});

const who = c => JSON.stringify([c?.teacherId, c?.coTeachers ?? {}, c?.coverTeachers ?? {}]);
export const classTeachingAccessChanged = onDocumentWritten({ document: 'classes/{classId}', region: 'us-central1', maxInstances: 10, retry: true }, async event => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  const at = Date.parse(event.time ?? '') || Date.now();
  // The notebook also closes when the class is archived (functions/collab/notebook.js).
  if (after && (!before || before.status !== after.status || who(before) !== who(after)))
    await syncNotebookAccess(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, at);
  if (before && after && who(before) === who(after)) return;
  if (!event.data?.after.exists) {
    await getDatabase(undefined, RTDB).ref().update({ [`classOwners/${event.params.classId}`]: null, [`classTeachers/${event.params.classId}`]: null, [`copies/${event.params.classId}`]: null,
      [`notebookAccess/${event.params.classId}`]: null, [`notebookFlags/${event.params.classId}`]: null, [`notebookPages/${event.params.classId}`]: null, [`notebookPoint/${event.params.classId}`]: null });
    await refreshClassDocumentAccess(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, Date.parse(event.time ?? '') || Date.now());
    return;
  }
  await syncClassAccess(getFirestore(), getDatabase(undefined, RTDB), event.params.classId);
  await refreshClassDocumentAccess(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, Date.parse(event.time ?? '') || Date.now());
});
