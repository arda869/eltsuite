// A learner's new recording, after their teacher asked for one. Nothing here uses AI.
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onCall } from '../costs/callable.js';
import { lessonTakes } from '../learning/assessment.js';

export const valid = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(x);
export const no = message => new HttpsError('permission-denied', message);
export const filesOf = (answer, id) => { const f = answer.get('responses')?.[id]?.files; return Array.isArray(f) ? f : []; };
export const MOST_TRIES = 20;

/** A learner’s new recording, after their teacher asked for one. It joins the answer it belongs to. */
export async function addTryForLearner(db, auth, data, now = Date.now()) {
  const uid = auth?.uid;
  if (!uid || auth.token?.proxyBy) throw new HttpsError('unauthenticated', 'Sign in with your own account.');
  const { classId, taskId, nodeId, fileId } = data ?? {};
  if (![classId, taskId, nodeId, fileId].every(valid)) throw new HttpsError('invalid-argument', 'Choose a recording.');
  const cls = db.doc(`classes/${classId}`), member = await cls.collection('members').doc(uid).get();
  if (!member.exists) throw no('This practice belongs to another class.');
  const ref = cls.collection('answers').doc(`${taskId}_${uid}`);
  return db.runTransaction(async tx => {
    const [answer, file] = await Promise.all([tx.get(ref), tx.get(cls.collection('files').doc(fileId))]);
    if (!answer.exists || answer.get('learnerUid') !== uid || answer.get('learnerId') !== member.get('learnerId')) throw no('This practice belongs to someone else.');
    if (!file.exists || file.get('owner') !== uid || !String(file.get('type')).startsWith('audio/')) throw no('This recording belongs to someone else.');
    const itemRef = cls.collection('items').doc(String(answer.get('itemId')));
    const [item, task] = await Promise.all([itemRef.get(), itemRef.collection('tasks').doc(taskId).get()]);
    if (!await lessonTakes(cls, item, task, now)) throw new HttpsError('failed-precondition', 'This lesson is closed for now. Your teacher can open it again.');
    const correction = answer.get('corrections')?.[nodeId], files = filesOf(answer, nodeId);
    if (files.some(f => f.id === fileId)) return { saved: true };
    if (correction?.status !== 'open' || files.length >= MOST_TRIES) throw new HttpsError('failed-precondition', 'Your teacher hasn’t asked for a new recording.');
    const sent = { id: fileId, name: String(file.get('name') ?? ''), type: file.get('type'), size: file.get('size'), parts: file.get('parts'), at: now };
    tx.update(ref, { [`responses.${nodeId}`]: { files: [...files, sent] }, [`corrections.${nodeId}`]: { ...correction, status: 'resubmitted', at: now }, waiting: true, updatedAt: FieldValue.serverTimestamp() });
    return { saved: true, file: sent };
  });
}

export const pronunciationTry = onCall({ region: 'us-central1', maxInstances: 10 }, request => addTryForLearner(getFirestore(), request.auth, request.data));
