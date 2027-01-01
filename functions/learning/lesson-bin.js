import { FieldValue } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { eraseDeletedTask } from './task-bin.js';
import { clearDeletedLesson, eachPart, takeDocBack } from './lesson-deleted.js';

// A lesson a teacher deletes, or anything else beside the lessons of a class, waits in the class's Recently deleted for 30
// days. Deleting it really deletes classes/{c}/items/{id}, so every page, search, report and rule sees that it's gone, in
// pages opened before this too. The server then puts away what a restore needs:
//   deletedItems/{id}          what it was, when it was deleted, and what its learners could do with a document of it
//   deletedItems/{id}/kept/…   everything learners and teachers did with it (answers, marks, notes …), each with its place
// Its tasks stay under the lesson that isn't there, where the rules let no learner in. Teachers of the class read the
// first; nobody but the server reads the second. scripts/file-bin-cleanup.mjs erases both when the time is up.

export const KEEP_MS = 30 * 864e5;
const binOf = (db, classId) => db.collection(`classes/${classId}/deletedItems`);
const validId = v => typeof v === 'string' && v.length > 0 && v.length < 200 && !v.includes('/');
const no = (text, code = 'failed-precondition') => { throw new HttpsError(code, text); };
/** Whose it is, so that it goes with them. */
const personOf = d => [d.uid, d.learnerUid, d.owner].find(v => typeof v === 'string') ?? '';
/** The class is going for good, or is a lesson taught with a code: what is deleted in it goes at once. */
const goesAtOnce = cls => ['deleted', 'session'].includes(cls.get('status')) || cls.get('erasing') === true;

/** The records in as few writes as the size of what is in them allows. */
async function inBatches(db, rows, write) {
  let batch = null, n = 0, size = 0;
  for (const row of rows) {
    const weighs = JSON.stringify(row.data ?? '').length;
    if (batch && (n >= 200 || size + weighs > 4e6)) { await batch.commit(); batch = null; }
    if (!batch) { batch = db.batch(); n = 0; size = 0; }
    write(batch, row); n += 1; size += weighs;
  }
  if (batch) await batch.commit();
}
/** A record and everything under it. */
async function withParts(doc, person = '') {
  const data = doc.data(), uid = personOf(data) || person, rows = [{ ref: doc.ref, data, uid }];
  for (const part of await doc.ref.listCollections()) for (const d of (await part.get()).docs) rows.push(...await withParts(d, uid));
  return rows;
}

export async function keepDeletedLesson(db, classId, itemId, was = {}, now = Date.now()) {
  const root = db.doc(`classes/${classId}`), item = root.collection('items').doc(itemId), bin = binOf(db, classId).doc(itemId);
  const go = await db.runTransaction(async tx => {
    const [cls, here, kept] = [await tx.get(root), await tx.get(item), await tx.get(bin)];
    if (!cls.exists || here.exists) return 'no';
    if (goesAtOnce(cls)) return 'clear';
    if (!kept.exists || kept.get('restored') === true) tx.set(bin, { item: was, title: String(was?.title ?? ''), deletedAt: now, ready: false });
    return 'keep';
  });
  if (go === 'no') return false;
  if (go === 'clear') return clearDeletedLesson(db, classId, itemId, was);
  const from = root.path.length + 1;
  const putAway = rows => inBatches(db, rows, (batch, r) => { const path = r.ref.path.slice(from); batch.set(bin.collection('kept').doc(path.replaceAll('/', '|')), { path, uid: r.uid, data: r.data }); batch.delete(r.ref); });
  if (was?.tool === 'doc') await takeDocBack(db, classId, itemId, was.docKey, async (collab, file, had) => {
    if (had && !(await bin.get()).get('doc')) await bin.update({ doc: { id: file.id, key: was.docKey, had } });
    const path = collab.ref.path.slice(from);
    await bin.collection('kept').doc(path.replaceAll('/', '|')).set({ path, uid: '', data: collab.data() });
  });
  await eachPart(db, classId, itemId, was, async query => {
    for (;;) {
      const rows = await query.limit(100).get();
      await putAway((await Promise.all(rows.docs.map(d => withParts(d)))).flat());
      if (rows.size < 100) return;
    }
  });
  // The class went for good in the meantime: nothing of it stays behind.
  const after = await root.get();
  if (!after.exists || goesAtOnce(after)) { await eraseDeletedLesson(db, classId, itemId); return false; }
  await bin.update({ ready: true });
  return true;
}

/** For good: what was put away, its tasks and its files. A lesson that is back in the class is left alone. */
export async function eraseDeletedLesson(db, classId, itemId) {
  const bin = binOf(db, classId).doc(itemId), item = db.doc(`classes/${classId}/items/${itemId}`), kept = await bin.get();
  if (!(await item.get()).exists) {
    await clearDeletedLesson(db, classId, itemId, kept.get('item') ?? {});
    for (const part of await item.listCollections()) await db.recursiveDelete(part);
  }
  await db.recursiveDelete(bin);
}

/** The scheduled job: everything whose 30 days are up. */
export async function purgeDeletedLessons(db, now = Date.now(), failures = []) {
  let removed = 0;
  for (const d of (await db.collectionGroup('deletedItems').where('deletedAt', '<=', now - KEEP_MS).select('deletedAt').get()).docs) {
    try {
      const mine = await db.runTransaction(async tx => {
        const s = await tx.get(d.ref);
        if (!s.exists || !(s.get('deletedAt') <= now - KEEP_MS) || Number(s.get('restoringAt') ?? 0) > now - 600_000) return false;
        tx.update(d.ref, { purgingAt: now }); return true;
      });
      if (!mine) continue;
      await eraseDeletedLesson(db, d.ref.parent.parent.id, d.id);
      removed++;
    } catch (e) { console.error(`Deleted lesson cleanup failed for ${d.ref.path}: ${e.message}`); failures.push(e); }
  }
  return removed;
}

/** What a person did in lessons that are deleted now, when it goes from the class itself. of: the kinds; all without it. */
export async function clearKept(db, classId, uid, of) {
  for (const bin of (await binOf(db, classId).select().get()).docs)
    for (const d of (await bin.ref.collection('kept').where('uid', '==', uid).get()).docs)
      if (!of || of.includes(d.get('path').split('/')[0])) await d.ref.delete();
}

/** The teacher's Restore and Undo, and Delete for good. */
export async function deletedLessonFor(db, auth, data, { now = Date.now, wait = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  if (!auth) no('Sign in first.', 'unauthenticated');
  if (auth.token?.proxyBy) no('You can’t change lessons in this view.', 'permission-denied');
  const { classId, itemId, action } = data ?? {};
  if (!validId(classId) || !validId(itemId) || !['restore', 'erase', 'eraseTask'].includes(action)) no('Choose a lesson.', 'invalid-argument');
  const root = db.doc(`classes/${classId}`), item = root.collection('items').doc(itemId), bin = binOf(db, classId).doc(itemId);
  const mayTeach = cls => cls.exists && (cls.get('teacherId') === auth.uid || cls.get('coTeachers')?.[auth.uid]?.role === 'co');
  if (!mayTeach(await root.get())) no('Only the class’s teachers can do this.', 'permission-denied');
  if ((await db.doc(`accounts/${auth.uid}`).get()).get('suspended') === true) no('This account is suspended.', 'permission-denied');
  if (action === 'eraseTask') { await eraseDeletedTask(db, root.collection('deletedTasks').doc(itemId)); return { erased: true }; }
  // Undo comes seconds after the lesson went: what goes with it may still be on its way.
  for (let k = 0; ; k++) {
    const kept = await bin.get();
    if ((kept.exists && kept.get('ready') === true) || (await item.get()).exists) break;
    if (k === 20) no('We’re still putting this lesson away. Try again in a minute.');
    await wait(1000);
  }
  const mine = await db.runTransaction(async tx => {
    const s = await tx.get(bin);
    if (!s.exists || s.get('restored') === true) return null;
    if (s.get('purgingAt')) no('This lesson is being deleted for good, so we can’t restore it.');
    tx.update(bin, action === 'erase' ? { purgingAt: now() } : { restoringAt: now() });
    return s.data();
  });
  if (action === 'erase') { if (mine) await eraseDeletedLesson(db, classId, itemId); return { erased: true }; }
  if (!mine) return { restored: true };
  // What was done with it first, and the lesson last, so nobody opens it half full. Something newer in its place stays.
  const kept = (await bin.collection('kept').get()).docs.map(d => d.data()), back = [];
  for (let k = 0; k < kept.length; k += 100) { const some = kept.slice(k, k + 100), there = await db.getAll(...some.map(r => db.doc(`${root.path}/${r.path}`))); some.forEach((r, i) => { if (!there[i].exists) back.push({ ref: there[i].ref, data: r.data }); }); }
  await inBatches(db, back, (batch, r) => batch.set(r.ref, r.data));
  if (mine.doc) await db.runTransaction(async tx => {
    const [file, cls] = [await tx.get(db.doc(`sharedDocs/${mine.doc.id}`)), await tx.get(root)];
    const owner = file.exists && file.get('docKey') === mine.doc.key && !file.get('deletedAt') ? file.get('owner') : null;
    if (owner && (owner === cls.get('teacherId') || cls.get('coTeachers')?.[owner]?.role === 'co')) tx.update(file.ref, { [`classes.${classId}`]: mine.doc.had });
  });
  await db.runTransaction(async tx => {
    const { topicId, ...rest } = mine.item, cls = await tx.get(root), here = await tx.get(item);
    const topic = validId(topicId) ? await tx.get(root.collection('topics').doc(topicId)) : null;
    if (!mayTeach(cls) || goesAtOnce(cls)) no('Restore the class first, then the lesson.');
    // Its topic was deleted since: it goes back with the lessons that are in no topic.
    if (!here.exists) tx.set(item, topic?.exists === false ? { ...rest, topicId: null } : mine.item);
    tx.update(bin, { restored: true, restoringAt: FieldValue.delete() });
  });
  await db.recursiveDelete(bin);
  return { restored: true };
}
