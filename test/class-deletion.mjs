// Deleting a class for good, against the real rules and a disposable Firestore: everything in the class
// goes, including what its learners keep private, and nothing outside it does.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { collection, getDocs } from 'firebase/firestore';
import { deleteClassForGood } from '../functions/learners/class.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore } = need('firebase-admin/firestore');
const projectId = 'demo-class-deletion';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId }, 'class-deletion');
const db = getFirestore(app);
try {
  const put = (path, data) => db.doc(path).set(data);
  await put('classes/gone', { teacherId: 'teacher', status: 'active', classCode: 'GONE1', coTeachers: { helper: { role: 'co' } } });
  await put('classCodes/GONE1', { classId: 'gone', teacherId: 'teacher' });
  await put('classes/gone/learners/L1', { authUid: 'learner1' });
  await put('classes/gone/learners/L2', { authUid: 'trainee' });
  await put('users/learner1', { role: 'learner', classId: 'gone', learnerId: 'L1' });
  await put('users/trainee', { role: 'teacher' });
  for (const path of ['surveyDone/s1_learner1', 'myNotes/n1', 'gameAttempts/g1', 'learningEvidence/e1', 'live/recording', 'collabs/c1', 'items/i1', 'items/i1/tasks/t1', 'items/i1/tasks/t1/private/key', 'activities/a1/rooms/r1/deep/d1', 'threads/t1/posts/p1', 'media/m1/chunks/0'])
    await put(`classes/gone/${path}`, { uid: 'learner1', learnerUid: 'learner1' });
  await put('classes/kept', { teacherId: 'teacher', status: 'active', classCode: 'KEPT1' });
  await put('classes/kept/myNotes/n1', { uid: 'learner9' });
  await put('classCodes/KEPT1', { classId: 'kept', teacherId: 'teacher' });

  // Why the browser can't do this: these stay private to each learner.
  const teacher = env.authenticatedContext('teacher').firestore();
  for (const sub of ['surveyDone', 'myNotes']) await assertFails(getDocs(collection(teacher, 'classes', 'gone', sub)));

  const removedAccounts = [], removedLive = [];
  let broken = true;
  const identities = { deleteUser: async (uid) => { if (removedAccounts.includes(uid)) throw Object.assign(Error('gone'), { code: 'auth/user-not-found' }); removedAccounts.push(uid); } };
  const realtime = { ref: (path) => ({ remove: async () => { if (broken) throw Error('service unavailable'); removedLive.push(path); } }) };
  const run = (auth, classId = 'gone') => deleteClassForGood(db, identities, realtime, auth, { classId });

  await assert.rejects(run(null), { code: 'unauthenticated' });
  await assert.rejects(run({ uid: 'stranger', token: {} }), { code: 'permission-denied' });
  await assert.rejects(run({ uid: 'helper', token: {} }), { code: 'permission-denied' });
  await assert.rejects(run({ uid: 'teacher', token: { proxyBy: 'x' } }), { code: 'permission-denied' });
  await assert.rejects(run({ uid: 'teacher', token: {} }, 'a/b'), { code: 'invalid-argument' });
  await assert.rejects(run({ uid: 'teacher', token: {} }), { code: 'failed-precondition' });
  assert.deepEqual(removedAccounts, []);

  await db.doc('classes/gone').update({ status: 'deleted' });
  await assert.rejects(run({ uid: 'teacher', token: {} }), /service unavailable/);
  assert.ok((await db.doc('classes/gone').get()).exists, 'a class that did not finish can be tried again');
  broken = false;
  assert.deepEqual(await run({ uid: 'teacher', token: {} }), { deleted: true });

  const left = [];
  const walk = async (ref) => { for (const c of await ref.listCollections()) for (const d of await c.listDocuments()) { left.push(d.path); await walk(d); } };
  await walk(db.doc('classes/gone'));
  assert.deepEqual(left, []);
  assert.ok(!(await db.doc('classes/gone').get()).exists);
  assert.ok(!(await db.doc('classCodes/GONE1').get()).exists);
  assert.ok(!(await db.doc('users/learner1').get()).exists);
  assert.deepEqual(removedAccounts, ['learner1']);
  assert.deepEqual(removedLive, ['sessions/gone', 'copies/gone', 'classOwners/gone', 'classTeachers/gone', 'notebookAccess/gone', 'notebookFlags/gone', 'notebookPages/gone', 'notebookPoint/gone']);
  assert.ok((await db.doc('users/trainee').get()).exists, 'a teacher on a course keeps their account');
  for (const path of ['classes/kept', 'classes/kept/myNotes/n1', 'classCodes/KEPT1']) assert.ok((await db.doc(path).get()).exists, path);
  assert.deepEqual(await run({ uid: 'teacher', token: {} }), { deleted: true });
  console.log('Class deletion: everything in the class goes, nothing else.');
} finally { await deleteApp(app); await env.cleanup(); }
