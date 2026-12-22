// The one QR code of a printed lesson (functions/media/lesson-code.js): who can make one, what it opens for
// someone without an account, and that it never shows more than a code for each recording did.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { clearClassCodes, isCode, issueLessonCode, newCode, openLessonCode } from '../functions/media/lesson-code.js';
import { accessMediaScript } from '../functions/media/script-access.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.GCLOUD_PROJECT || 'demo-lesson-code';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = deps('firebase-admin/app');
const { getFirestore } = deps('firebase-admin/firestore');
const app = initializeApp({ projectId }, 'lesson-code');
const admin = getFirestore(app);
const auth = uid => ({ uid, token: {} });
const fails = (code, promise) => assert.rejects(promise, e => e?.code === code);

const classId = 'code-class', itemId = 'lesson', teacherId = 'code-teacher', coId = 'code-co', otherId = 'other-teacher', learnerId = 'code-learner';
const words = id => [{ t: 0, e: 2, text: `The words of ${id}.` }];
const media = (id, mode) => ({ type: 'media', attrs: { media: id, scriptMode: mode } });
const task = (extra, ...nodes) => ({ kind: 'task', title: 'Private task title', instructions: 'Private instruction', hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Private lesson content' }] }, ...nodes] }, ...extra });
const tasks = `classes/${classId}/items/${itemId}/tasks`;
const item = (mediaId, taskId, video = false, title = `Title ${mediaId}`) => ({ mediaId, taskId, video, title });
const items = [item('rec1', 't1'), item('film', 't2', true), item('rec2', 't2'), item('quiet', 't3'), item('shut', 't4')];
const ask = (extra = {}) => ({ classId, itemId, title: 'Present perfect', accent: 'd98f63', items, ...extra });

try {
  await admin.doc(`users/${teacherId}`).set({ role: 'teacher' });
  await admin.doc(`users/${otherId}`).set({ role: 'teacher' });
  await admin.doc(`users/${learnerId}`).set({ role: 'learner', classId });
  await admin.doc(`classes/${classId}`).set({ teacherId, status: 'active', name: 'B1 Evening', coTeachers: { [coId]: { role: 'co' } } });
  await admin.doc(`classes/${classId}/members/${learnerId}`).set({ learnerId: 'L1' });
  await admin.doc(`classes/${classId}/learners/L1`).set({ name: 'Mia Private' });
  await admin.doc(`classes/${classId}/items/${itemId}`).set({ hidden: false, locked: false, type: 'lesson', title: 'Lesson' });
  await admin.doc(`${tasks}/t1`).set(task({}, media('rec1', 'karaoke')));
  await admin.doc(`${tasks}/t2`).set(task({}, media('film', 'button'), media('rec2', 'after')));
  await admin.doc(`${tasks}/t3`).set(task({}, media('quiet', 'none')));
  await admin.doc(`${tasks}/t4`).set(task({ locked: true }, media('shut', 'karaoke')));
  for (const id of ['rec1', 'film', 'rec2', 'quiet', 'shut']) {
    await admin.doc(`classes/${classId}/media/${id}`).set({ kind: 'audio', title: id, size: 0, public: true, duration: 2, parts: 1 });
    await admin.doc(`classes/${classId}/mediaScripts/${id}`).set({ script: words(id) });
  }

  // Who can make one.
  await fails('permission-denied', issueLessonCode(admin, null, ask()));
  await fails('permission-denied', issueLessonCode(admin, auth(otherId), ask()));
  await fails('permission-denied', issueLessonCode(admin, { uid: teacherId, token: { proxyBy: 'administrator' } }, ask()));
  await admin.doc(`accounts/${teacherId}`).set({ suspended: true });
  await fails('permission-denied', issueLessonCode(admin, auth(teacherId), ask()));
  await admin.doc(`accounts/${teacherId}`).delete();
  for (const bad of [{ items: [] }, { items: null }, { items: [item('rec1', 't1'), item('rec1', 't1')] }, { classId: '../x' }, { items: [{ ...items[0], title: 4 }] }, { items: Array.from({ length: 81 }, (_, n) => item('m' + n, 't1')) }])
    await fails('invalid-argument', issueLessonCode(admin, auth(teacherId), ask(bad)));
  assert.equal((await admin.collection('lessonCodes').get()).size, 0, 'a refused request leaves nothing behind');

  const { code } = await issueLessonCode(admin, auth(teacherId), ask());
  assert.ok(isCode(code));
  assert.equal((await issueLessonCode(admin, auth(teacherId), ask())).code, code, 'the same list printed again keeps its code');
  assert.equal((await issueLessonCode(admin, auth(coId), ask())).code, code, 'a co-teacher’s print has the same code');
  assert.notEqual((await issueLessonCode(admin, auth(teacherId), ask({ items: items.slice(1) }))).code, code, 'another list is another code');
  assert.equal(new Set(Array.from({ length: 500 }, newCode)).size, 500);

  // Nobody reads, lists or writes the records in the browser: the address can only be opened, never found.
  for (const db of [env.authenticatedContext(teacherId, { email: 't@example.com' }), env.authenticatedContext(otherId, { email: 'o@example.com' }), env.authenticatedContext(learnerId, { email: 'l@learners.lesson-lit.firebaseapp.com' }), env.unauthenticatedContext()].map(c => c.firestore())) {
    await assertFails(getDoc(doc(db, 'lessonCodes', code)));
    await assertFails(getDocs(collection(db, 'lessonCodes')));
    await assertFails(getDocs(query(collection(db, 'lessonCodes'), where('classId', '==', classId))));
    await assertFails(setDoc(doc(db, 'lessonCodes', 'aaaaaaaaaaaa'), { classId }));
    await assertFails(deleteDoc(doc(db, 'lessonCodes', code)));
  }

  // What it opens, signed out.
  const open = async (c = code) => openLessonCode(admin, { code: c });
  const page = await open();
  assert.equal(page.title, 'Present perfect');
  assert.deepEqual(page.items.map(x => [x.label, x.state]), [['Listening 1', 'ready'], ['Video 1', 'ready'], ['Listening 2', 'ready'], ['Listening 3', 'ready'], ['Listening 4', 'locked']]);
  assert.deepEqual(Object.keys(page).sort(), ['accent', 'classId', 'itemId', 'items', 'title']);
  assert.deepEqual(page.items[4], { label: 'Listening 4', video: false, state: 'locked' }, 'a locked task shows no title and nothing to play');
  assert.ok(!/Private|Mia|B1 Evening|The words of/.test(JSON.stringify(page)), 'no lesson content, names, class or scripts');
  // Every item goes through the same checks as a code of its own.
  const script = x => accessMediaScript(admin, null, { classId, itemId, taskId: x.taskId, mediaId: x.mediaId, ...(x.grant ? { grant: x.grant } : {}) });
  assert.deepEqual((await script(page.items[0])).script, words('rec1'));
  assert.deepEqual((await script(page.items[2])).script, [], 'After listening waits for the end');
  assert.equal(page.items[3].mode, 'none');
  assert.equal(page.items[3].grant, undefined, 'a hidden script gets no grant');
  await fails('permission-denied', script(page.items[3]));
  await fails('permission-denied', accessMediaScript(admin, null, { classId, itemId, taskId: 't2', mediaId: 'film', grant: page.items[0].grant }));

  // The list stays as printed; each item is checked each time.
  await admin.doc(`${tasks}/t1`).update({ content: { type: 'doc', content: [media('rec1', 'none')] } });
  assert.equal((await open()).items[0].mode, 'none');
  assert.deepEqual((await script(page.items[0])).script, [], 'a script set to hidden after printing stays closed');
  await admin.doc(`classes/${classId}/media/film`).delete();
  assert.deepEqual((await open()).items[1], { label: 'Video 1', video: true, state: 'gone' });
  await admin.doc(`classes/${classId}/media/rec2`).update({ public: false });
  assert.equal((await open()).items[2].state, 'gone', 'media that isn’t open to everyone isn’t given');
  await admin.doc(`classes/${classId}/media/rec2`).update({ public: true });
  assert.equal((await open()).items[2].label, 'Listening 2', 'Listening 2 is still Listening 2');
  await admin.doc(`${tasks}/t2`).delete();
  assert.equal((await open()).items[2].state, 'ready', 'a recording outlives its task on paper, as before');
  await fails('permission-denied', script(page.items[2]));
  await admin.doc(`${tasks}/t4`).update({ locked: false });
  assert.equal((await open()).items[4].title, 'Title shut', 'it opens when the teacher unlocks the task');
  await admin.doc(`classes/${classId}/items/${itemId}`).update({ locked: true });
  assert.ok((await open()).items.every(x => x.state !== 'ready'), 'a locked lesson plays nothing');
  await admin.doc(`classes/${classId}/items/${itemId}`).update({ locked: false });

  // A learner printing their own copy: only what they have, and no grant for the script.
  const mine = ask({ items: [item('quiet', 't3'), item('shut', 't4')] });
  const own = await issueLessonCode(admin, auth(learnerId), mine);
  assert.ok((await open(own.code)).items.every(x => x.state === 'ready' && !x.grant));
  await fails('permission-denied', issueLessonCode(admin, auth(learnerId), ask({ items: [item('film', 't3')] })));
  await admin.doc(`${tasks}/t4`).update({ locked: true });
  await fails('permission-denied', issueLessonCode(admin, auth(learnerId), mine));
  await admin.doc(`${tasks}/t4`).update({ locked: false, restricted: true, allowed: ['L2'], content: null });
  await admin.doc(`${tasks}/t4/private/body`).set({ content: { type: 'doc', content: [media('shut', 'karaoke')] } });
  await fails('permission-denied', issueLessonCode(admin, auth(learnerId), mine));

  // Addresses that don't exist, a class in the bin, and a class deleted for good.
  for (const c of ['aaaaaaaaaaaa', 'short', '../classes/x', '', null, { $gt: '' }]) await fails('not-found', openLessonCode(admin, { code: c }));
  await fails('not-found', openLessonCode(admin, null));
  await admin.doc(`classes/${classId}`).update({ status: 'deleted' });
  await fails('not-found', open());
  await fails('permission-denied', issueLessonCode(admin, auth(teacherId), ask()));
  await admin.doc('lessonCodes/keepkeepkeep').set({ classId: 'another-class' });
  await clearClassCodes(admin, classId);
  assert.deepEqual((await admin.collection('lessonCodes').get()).docs.map(d => d.id), ['keepkeepkeep'], 'a deleted class takes its codes, and only its own');
  assert.equal((await admin.collection('mediaQrGrants').where('classId', '==', classId).get()).size, 0);
  console.log('PASS: one code for a printed lesson is made by its teachers and its learners only, can’t be read or listed, and checks every item each time it is opened.');
} finally {
  await deleteApp(app);
  await env.cleanup();
}
