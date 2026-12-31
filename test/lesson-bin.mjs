// Recently deleted in a class, against a disposable Firestore: a deleted lesson is out of everybody's sight with all that
// was done in it, comes back exactly as it was, and is erased after 30 days, or at once with its learner or its class.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { KEEP_MS, clearKept, deletedLessonFor, keepDeletedLesson, purgeDeletedLessons } from '../functions/learning/lesson-bin.js';
import { clearVoices } from '../functions/learners/delete.js';
import { recordObservation } from '../functions/learning/observations.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore, Timestamp } = need('firebase-admin/firestore');
const projectId = 'demo-lesson-bin', app = initializeApp({ projectId }, 'lesson-bin'), db = getFirestore(app);
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const put = (path, data = {}) => db.doc(path).set(data), there = async (path) => (await db.doc(path).get()).exists;
const at = Timestamp.fromMillis(1_700_000_000_123), t0 = Date.now();
const all = async (ref, out = {}) => { for (const c of await ref.listCollections()) for (const d of await c.listDocuments()) { const s = await d.get(); if (s.exists) out[d.path] = s.data(); await all(d, out); } return out; };
const call = (uid, action, itemId, more = {}) => deletedLessonFor(db, { uid, token: {}, ...more.auth }, { classId: 'c', itemId, action }, { wait: async () => { await more.wait?.(); } });
const refused = (p, words) => assert.rejects(p, (e) => words.test(e.message), String(words));
const drop = async (id, now) => { const was = (await db.doc(`classes/c/items/${id}`).get()).data(); await db.doc(`classes/c/items/${id}`).delete(); return keepDeletedLesson(db, 'c', id, was, now); };
const lesson = async (id, more = {}) => {
  const c = 'classes/c/', i = { itemId: id };
  await put(`${c}items/${id}`, { title: 'Lesson ' + id, type: 'lesson', topicId: 'u1', order: 3, hidden: false, locked: false, createdAt: at, ...more });
  await put(`${c}items/${id}/tasks/${id}t`, { title: 'Task', hidden: false, locked: false }); await put(`${c}items/${id}/tasks/${id}t/private/key`, { q: 1 }); await put(`${c}items/${id}/private/plan`, { text: 'plan' });
  for (let n = 0; n < (id === 'big' ? 230 : 2); n++) await put(`${c}answers/${id}t_${n}`, { ...i, taskId: `${id}t`, learnerUid: n ? 'leo' : 'mia', responses: { a: 'x', list: [1, { b: 2 }] }, updatedAt: at });
  for (const [col, who] of [['mistakes', 'uid'], ['plays', 'uid'], ['caught', 'uid'], ['sayChecks', 'learnerUid'], ['feedbackChecks', 'uid'], ['surveyResponses', 'uid']]) await put(`${c}${col}/${id}_mia`, { ...i, [who]: 'mia', name: 'Mia' });
  await put(`${c}privateNotes/${id}n`, { ...i, uid: 'cem', text: 'mine' }); await put(`${c}activities/${id}a`, i); await put(`${c}activities/${id}a/views/x`, { n: 1 });
  await put(`${c}files/${id}v`, { ...i, use: 'say', owner: 'mia' }); await put(`${c}files/${id}v_p0`, { ...i, use: 'say', owner: 'mia', data: 'x'.repeat(700_000) }); await put(`${c}files/${id}f`, { ...i, owner: 'mia' });
  await put(`${c}deckProgress/i_${id}_x`, { deckKey: `i_${id}` }); await put(`${c}examRuns/t_${id}t_mia`, { scope: `t_${id}t`, uid: 'mia', name: 'Mia' }); await put(`${c}examMarks/i_${id}_x`, { scope: `i_${id}` });
  await put(`${c}attendance/${id}_x`, i);
};
try {
  await put('classes/c', { teacherId: 'ann', name: 'B1', status: 'active', coTeachers: { cem: { role: 'co' }, vic: { role: 'viewer' } } });
  for (const u of ['ann', 'cem', 'vic', 'dee']) await put(`users/${u}`, { role: 'teacher' });
  for (const u of ['mia', 'leo']) { await put(`users/${u}`, { role: 'learner', classId: 'c' }); await put(`accounts/${u}`, { suspended: false }); await put(`classes/c/members/${u}`, { learnerId: 'l-' + u }); }
  await put('classes/c/topics/u1', { name: 'Unit 1', hidden: false });
  await lesson('one'); await lesson('big'); await lesson('stays');
  const cls = db.doc('classes/c'), before = await all(cls);

  // Away, with everything that was done in it; the lesson beside it is untouched.
  assert.equal(await keepDeletedLesson(db, 'c', 'one', {}), false, 'never while the lesson is there');
  assert.equal(await drop('big'), true); assert.equal(await drop('one'), true);
  const seen = Object.keys(await all(cls)).filter((p) => !p.startsWith('classes/c/deletedItems/'));
  for (const p of Object.keys(before)) {
    const mine = /\/(one|big|[ti]_one|[ti]_big)/.test(p), stays = !mine || /\/tasks\/|\/private\/|\/attendance\/|(one|big)f$/.test(p);
    assert.equal(seen.includes(p), stays, p);
  }
  assert.equal((await db.collection('classes/c/answers').where('itemId', '==', 'big').get()).size, 0);

  // Who may see it: the class's teachers, and never what is under it.
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
  for (const u of ['ann', 'cem']) assert.equal((await getDocs(collection(as(u), 'classes/c/deletedItems'))).size, 2);
  for (const u of ['vic', 'dee', 'mia']) await assertFails(getDocs(collection(as(u), 'classes/c/deletedItems')));
  await assertFails(getDocs(collection(as('ann'), 'classes/c/deletedItems/one/kept')));
  for (const u of ['ann', 'mia']) { await assertFails(setDoc(doc(as(u), 'classes/c/deletedItems/new'), {})); await assertFails(updateDoc(doc(as(u), 'classes/c/deletedItems/one'), { deletedAt: 1 })); await assertFails(deleteDoc(doc(as(u), 'classes/c/deletedItems/one'))); }
  // A learner with the lesson still open from before.
  for (const p of ['tasks/onet', 'tasks/onet/private/key', 'private/plan']) await assertFails(getDoc(doc(as('mia'), 'classes/c/items/one/' + p)));
  await assertFails(setDoc(doc(as('mia'), 'classes/c/answers/onet_mia'), { itemId: 'one', taskId: 'onet', learnerUid: 'mia', learnerId: 'l-mia', responses: { a: 'y' } }));

  // Back, exactly as it was. Again does no harm.
  for (const u of ['vic', 'dee', 'mia']) await refused(call(u, 'restore', 'one'), /Only the class’s teachers/);
  await refused(call('ann', 'restore', 'one', { auth: { token: { proxyBy: 'x' } } }), /in this view/);
  await call('cem', 'restore', 'one'); await call('ann', 'restore', 'big'); await call('ann', 'restore', 'one');
  assert.deepEqual(await all(cls), before);

  // Undo pressed before it was put away waits for it.
  const was = (await db.doc('classes/c/items/one').get()).data(); await db.doc('classes/c/items/one').delete();
  let waited = 0; await call('ann', 'restore', 'one', { wait: async () => { if (++waited === 2) await keepDeletedLesson(db, 'c', 'one', was); } });
  assert.equal(waited, 2); assert.deepEqual(await all(cls), before);
  // Its topic went in the meantime: the lesson is in no topic, never out of sight.
  await drop('one'); await db.doc('classes/c/topics/u1').delete(); await call('ann', 'restore', 'one'); assert.equal((await db.doc('classes/c/items/one').get()).get('topicId'), null); await put('classes/c/topics/u1', { name: 'Unit 1', hidden: false });

  // Work that comes back isn't counted as new work.
  const seenAs = (updateMs) => recordObservation(db, { id: 'e' + updateMs, params: { classId: 'c', answerId: 'z' }, data: { before: { exists: false }, after: { exists: true, updateTime: Timestamp.fromMillis(updateMs), data: () => ({ learnerUid: 'mia', taskId: 'onet', itemId: 'one', responses: { a: 'x' }, updatedAt: at }) } } });
  await seenAs(Date.now()); assert.equal(await there('classes/c/learningEvidence/z'), false);
  await seenAs(at.toMillis()); assert.equal(await there('classes/c/learningEvidence/z'), true);

  // A learner who goes takes their voice with them, from here too; a colleague their own notes.
  await drop('one'); const kept = (p) => there(`classes/c/deletedItems/one/kept/${p.replaceAll('/', '|')}`);
  await clearVoices(db, 'c', 'mia'); await clearKept(db, 'c', 'cem', ['privateNotes']);
  for (const p of ['files/onev', 'files/onev_p0', 'sayChecks/one_mia', 'plays/one_mia', 'caught/one_mia', 'privateNotes/onen']) assert.equal(await kept(p), false, p);
  for (const p of ['answers/onet_0', 'mistakes/one_mia']) assert.equal(await kept(p), true, p);
  // For good, now.
  await refused(call('vic', 'erase', 'one'), /Only the class’s teachers/); await call('ann', 'erase', 'one');
  assert.deepEqual(Object.keys(await all(cls)).filter((p) => /\/(one|[ti]_one)/.test(p)).sort(), ['classes/c/attendance/one_x', 'classes/c/files/onef']);

  // 30 days: not a minute sooner, and never a lesson that is back.
  await drop('big', t0); assert.equal(await purgeDeletedLessons(db, t0 + KEEP_MS - 60_000), 0); assert.equal(await purgeDeletedLessons(db, t0 + KEEP_MS), 1);
  assert.deepEqual(Object.keys(await all(cls)).filter((p) => /\/(big|[ti]_big)/.test(p)).sort(), ['classes/c/attendance/big_x', 'classes/c/files/bigf']);
  assert.ok(await there('classes/c/items/stays/tasks/stayst'));

  // A document given to the class: out of its learners' reach, and back with what they could do.
  await put('sharedDocs/f', { owner: 'ann', docKey: 'k', kind: 'document', classes: { c: { role: 'edit' } } }); await put('classes/c/collabs/k', { fileDoc: 'f' }); await put('classes/c/items/d', { title: 'Doc', type: 'material', tool: 'doc', docKey: 'k', hidden: false });
  const role = async () => (await db.doc('sharedDocs/f').get()).get('classes.c')?.role ?? null;
  await drop('d'); assert.equal(await role(), null); assert.equal(await there('classes/c/collabs/k'), false);
  await call('ann', 'restore', 'd'); assert.equal(await role(), 'edit'); assert.equal(await there('classes/c/collabs/k'), true);

  // A class or an account that goes for good leaves nothing waiting; nor does a lesson taught with a code.
  for (const [n, state] of [{ status: 'deleted' }, { status: 'session' }, { status: 'active', erasing: true }].entries()) {
    await lesson('x' + n); await cls.update({ status: 'active', erasing: false, ...state }); await drop('x' + n);
    assert.equal(await there(`classes/c/deletedItems/x${n}`), false); assert.equal(await there(`classes/c/items/x${n}/tasks/x${n}t`), false); assert.equal(await there(`classes/c/answers/x${n}t_0`), false);
  }
  await cls.update({ status: 'active', erasing: false });

  // A lesson being taught stays, whatever page asks. One whose teaching window was closed long ago can go.
  const del = (uid) => deleteDoc(doc(as(uid), 'classes/c/items/stays'));
  await put('classes/c/live/state', { teaching: true, itemId: 'stays', updatedAt: Timestamp.now() }); await assertFails(del('ann')); await assertSucceeds(updateDoc(doc(as('ann'), 'classes/c/items/stays'), { title: 'New' }));
  await assertFails(del('mia')); await assertFails(del('vic'));
  await put('classes/c/live/state', { teaching: true, itemId: 'stays', updatedAt: Timestamp.fromMillis(Date.now() - 11 * 60_000) }); await assertSucceeds(del('ann')); await put('classes/c/items/stays', { title: 'Back' });
  await put('classes/c/live/state', { teaching: true, itemId: 'other', updatedAt: Timestamp.now() }); await assertSucceeds(del('cem')); await put('classes/c/items/stays', { title: 'Back' });
  await db.doc('classes/c/live/state').delete(); await assertSucceeds(del('ann'));
  console.log('PASS a deleted lesson waits 30 days out of sight, comes back as it was, and goes with its learner, class or account.');
} finally { await env.cleanup(); await deleteApp(app); }
