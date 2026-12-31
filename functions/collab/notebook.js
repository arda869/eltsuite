import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { coveringNow, coversNow } from '../learning/cover-rules.js';

// The class notebook (src/notebook). What is on a page is in the Realtime Database, whose rules can't read
// Firestore, so who is in the class is copied there: notebookAccess/{classId}/who/{uid}, 'teacher', 'viewer' (a
// colleague who may only look) or 'learner'. A cover teacher has a number: the last moment of their days. Only this file
// writes it.
const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(id);

/** Copies who is in the class. `since`: when what is being copied was true, so an older copy never replaces a newer one. */
export async function syncNotebookAccess(db, realtime, classId, since = Date.now()) {
  if (!validId(classId)) return null;
  const ref = db.doc(`classes/${classId}`), snap = await ref.get(), node = realtime.ref(`notebookAccess/${classId}`);
  if (!snap.exists) { await node.remove(); return null; }
  const c = snap.data(), who = {};
  // The hidden class of a lesson file taught live has no notebook.
  if (c.status !== 'session' && !c.session) {
    for (const member of (await ref.collection('members').get()).docs) if (validId(member.id)) who[member.id] = 'learner';
    for (const [uid, t] of Object.entries(c.coTeachers ?? {})) if (validId(uid) && ['co', 'viewer'].includes(t?.role)) who[uid] = t.role === 'co' ? 'teacher' : 'viewer';
    for (const [uid, t] of coveringNow(c)) if (validId(uid)) who[uid] = t.until;
    if (validId(c.teacherId)) who[c.teacherId] = 'teacher';
  }
  await node.transaction(now => ((now?.version ?? 0) > since ? undefined : { who, archived: c.status !== 'active', version: since }));
  return who;
}

/** Opening a notebook for the first time: most classes were made before notebooks were. */
export async function openNotebook(db, realtime, auth, data) {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const classId = data?.classId, since = Date.now();
  if (!validId(classId)) throw new HttpsError('invalid-argument', 'Choose a class.');
  const c = (await db.doc(`classes/${classId}`).get()).data();
  const member = c && (c.teacherId === auth.uid || ['co', 'viewer'].includes(c.coTeachers?.[auth.uid]?.role) || coversNow(c, auth.uid) || (await db.doc(`classes/${classId}/members/${auth.uid}`).get()).exists);
  if (!member) throw new HttpsError('permission-denied', 'You’re not in this class.');
  const who = await syncNotebookAccess(db, realtime, classId, since);
  const role = who?.[auth.uid] ?? null;
  return { role: typeof role === 'number' ? 'teacher' : role };
}
export const openClassNotebook = onCall({ region: 'us-central1', maxInstances: 10 }, req => openNotebook(getFirestore(), getDatabase(undefined, RTDB), req.auth, req.data));

/** A lesson's section is called what the lesson is called, and learners see it when they see the lesson. */
export async function followLesson(db, realtime, classId, itemId) {
  const ref = db.doc(`classes/${classId}`), section = await ref.collection('nbSections').doc(`l-${itemId}`).get();
  if (!section.exists || section.get('deletedAt')) return { skipped: true };
  const item = await ref.collection('items').doc(itemId).get();
  // The lesson has gone: its section stays, under the name it had, until a teacher deletes it.
  if (!item.exists) return { kept: true };
  const topic = item.get('topicId') ? await ref.collection('topics').doc(item.get('topicId')).get() : null;
  const shown = !section.get('hidden') && !item.get('hidden') && !topic?.get('hidden'), title = String(item.get('title') || 'Untitled lesson').slice(0, 200);
  if (section.get('title') === title && section.get('shown') === shown) return { same: true };
  if (!shown) await realtime.ref(`notebookFlags/${classId}/s/l-${itemId}/h`).set(true);
  await section.ref.update({ title, shown });
  if (section.get('shown') !== shown) {
    const pages = (await ref.collection('nbPages').where('sid', '==', `l-${itemId}`).get()).docs.filter(p => !p.get('deletedAt'));
    for (let i = 0; i < pages.length; i += 400) {
      const batch = db.batch();
      for (const p of pages.slice(i, i + 400)) batch.update(p.ref, { shown: shown && !p.get('hidden') });
      await batch.commit();
    }
  }
  if (shown) await realtime.ref(`notebookFlags/${classId}/s/l-${itemId}/h`).remove();
  return { shown };
}
export const notebookLessonChanged = onDocumentWritten({ document: 'classes/{classId}/items/{itemId}', region: 'us-central1', maxInstances: 10, retry: true }, async event => {
  const before = event.data?.before.data(), after = event.data?.after.data();
  if (!before || !after || (before.title === after.title && !!before.hidden === !!after.hidden && (before.topicId ?? '') === (after.topicId ?? ''))) return;
  await followLesson(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, event.params.itemId);
});
/** A topic hidden from learners, or shown again: so are its lessons, and their sections. */
export async function followTopic(db, realtime, classId, topicId) {
  const items = await db.collection(`classes/${classId}/items`).where('topicId', '==', topicId).get();
  for (const item of items.docs) await followLesson(db, realtime, classId, item.id);
  return items.size;
}
export const notebookTopicChanged = onDocumentWritten({ document: 'classes/{classId}/topics/{topicId}', region: 'us-central1', maxInstances: 10, retry: true }, async event => {
  const before = event.data?.before.data(), after = event.data?.after.data();
  if (!before || !after || !!before.hidden === !!after.hidden) return;
  await followTopic(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, event.params.topicId);
});
