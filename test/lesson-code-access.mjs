// The one QR code of a printed lesson (functions/media/lesson-code.js): who can make one, what it opens for
// someone without an account, and that it never shows more than a code for each recording did.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { clearClassCodes, isCode, issueLessonCode, newCode, openLessonCode } from '../functions/media/lesson-code.js';
import { archiveChanged, closeAllOf, openMediaPage } from '../functions/media/public-media.js';
import { purgeFileBin } from '../scripts/file-bin-cleanup.mjs';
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
  await admin.doc(`users/${teacherId}`).set({ role: 'teacher', displayName: 'Sam Reed' });
  await admin.doc(`accounts/${coId}`).set({ org: 'school' });
  await admin.doc(`users/${coId}`).set({ role: 'teacher', displayName: 'Kim Lee' });
  await admin.doc('orgs/school').set({ name: 'Harbour School', adminEmails: ['private@example.com'] });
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
  // Two parts of one recording are Listening 1 and Listening 2, and each plays only its part. A part the teacher changed plays as it is now.
  const one = { a: 0, b: 1 }, two = { a: 1, b: 2 }, halves = (...parts) => parts.map((part) => { const m = media('rec1', 'karaoke'); return { ...m, attrs: { ...m.attrs, part } }; });
  await admin.doc(`${tasks}/t5`).set(task({}, ...halves(one, two)));
  const parts = await issueLessonCode(admin, auth(teacherId), ask({ items: [{ ...item('rec1', 't5'), part: one }, { ...item('rec1', 't5'), part: two }] })), opened = async () => (await openLessonCode(admin, { code: parts.code })).items.map((x) => [x.label, x.part]);
  assert.deepEqual(await opened(), [['Listening 1', one], ['Listening 2', two]]);
  await admin.doc(`${tasks}/t5`).set(task({}, ...halves(one, { a: 1.2, b: 1.9 }))); assert.deepEqual((await opened())[0], ['Listening 1', one]);
  await admin.doc(`${tasks}/t5`).set(task({}, media('rec1', 'karaoke'))); assert.deepEqual(await opened(), [['Listening 1', undefined], ['Listening 2', undefined]]);
  await admin.doc(`${tasks}/t5`).delete(); await admin.doc(`lessonCodes/${parts.code}`).delete();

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
  assert.deepEqual(Object.keys(page).sort(), ['accent', 'classId', 'credit', 'itemId', 'items', 'title']);
  assert.deepEqual(page.credit, { name: 'Sam Reed', org: '' }, 'it says whose work it is, as the worksheet does');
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

  // In a test the page opens no script, with or without its code; after it is a lesson again, it does.
  await admin.doc(`classes/${classId}/items/${itemId}`).update({ type: 'exam', exam: { minutes: null, test: true } });
  for (const x of (await open()).items.slice(0, 4)) { assert.equal(x.mode, 'none', x.label); if (x.grant) assert.deepEqual((await script(x)).script, [], x.label); }
  await admin.doc(`classes/${classId}/items/${itemId}`).update({ type: 'lesson', exam: null });
  assert.deepEqual((await script(page.items[0])).script, words('rec1'));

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
  assert.deepEqual((await open()).items[2], { label: 'Listening 2', video: false, state: 'gone' }, 'a recording taken out of the lesson ends on paper too');
  await fails('permission-denied', script(page.items[2]));
  await admin.doc(`${tasks}/t9`).set(task({}, media('rec2', 'button')));
  const moved = (await open()).items[2];
  assert.deepEqual([moved.state, moved.taskId, moved.mode], ['ready', 't9', 'button'], 'moved to another task of the lesson, it still plays');
  assert.deepEqual((await script(moved)).script, words('rec2'));
  await admin.doc(`${tasks}/t9`).update({ locked: true });
  assert.equal((await open()).items[2].state, 'locked');
  await admin.doc(`${tasks}/t9`).update({ locked: false });

  // The original goes in the bin: the code closes for people without an account, and opens again if it comes back.
  const guest = env.unauthenticatedContext().firestore(), at = (p) => getDoc(doc(guest, p));
  await admin.doc(`classes/${classId}/media/rec2_p0`).set({ part: 0, data: 'AAAA', size: 3, public: true });
  await admin.doc('classes/theirs').set({ teacherId: otherId, status: 'active' });
  await admin.doc('classes/theirs/media/safe').set({ kind: 'audio', parts: 0, public: true });
  const row = { name: 'rec2', home: { classId: `user:${teacherId}`, mediaId: 'orig' }, copies: { [classId]: 'rec2', theirs: 'safe', 'user:other-teacher': 'x' } }, bin = { ...row, deletedAt: Date.now() };
  await getDoc(doc(guest, `classes/${classId}/media/rec2_p0`));
  assert.deepEqual((await openMediaPage(admin, { classId, mediaId: 'rec2' })).credit, { name: 'Sam Reed', org: '' });
  await archiveChanged(admin, teacherId, row, bin);
  assert.equal((await open()).items[2].state, 'gone', 'in the bin, it no longer plays from paper');
  await fails('not-found', openMediaPage(admin, { classId, mediaId: 'rec2' }));
  await assertFails(at(`classes/${classId}/media/rec2`)); await assertFails(at(`classes/${classId}/media/rec2_p0`));
  assert.equal((await admin.doc('classes/theirs/media/safe').get()).get('public'), true, 'a class the teacher doesn’t teach is never touched');
  await archiveChanged(admin, teacherId, bin, { ...bin, name: 'renamed in the bin' });
  await archiveChanged(admin, teacherId, bin, row);
  assert.equal((await open()).items[2].state, 'ready', 'taken out of the bin, it plays again');
  await at(`classes/${classId}/media/rec2_p0`);
  await admin.doc(`classes/${classId}/media/quiet`).update({ public: false });
  await archiveChanged(admin, teacherId, { copies: { [classId]: 'quiet' }, deletedAt: 1 }, { copies: { [classId]: 'quiet' } });
  assert.equal((await admin.doc(`classes/${classId}/media/quiet`).get()).get('public'), false, 'only what the bin closed is opened again');
  await admin.doc(`classes/${classId}/media/quiet`).update({ public: true });
  // Emptying the bin deletes only from the teacher's own files and classes.
  await admin.doc(`users/${teacherId}/archive/r`).set({ name: 'x', copies: { theirs: 'safe', [classId]: 'extra' }, deletedAt: 1 });
  await admin.doc(`classes/${classId}/media/extra`).set({ kind: 'audio', parts: 0, public: true });
  await purgeFileBin(admin, { ref: () => ({ remove: async () => {} }) });
  assert.equal((await admin.doc('classes/theirs/media/safe').get()).exists, true);
  assert.equal((await admin.doc(`classes/${classId}/media/extra`).get()).exists, false);

  // A minigame in the lesson: the same code opens it, at the link of its own.
  const game = (id, extra) => ({ type: 'miniGame', attrs: { id, mini: { game: 'bridge', title: 'Private words', items: [{ w: 'secret', c: 'Private clue' }], ...extra } } });
  await admin.doc(`${tasks}/g1`).set(task({}, game('game1'))); await admin.doc(`${tasks}/g2`).set(task({ hidden: true }, game('game2')));
  const play = (gameId, taskId) => ({ gameId, taskId, video: false, title: 'Travel words' }), withGame = ask({ items: [item('quiet', 't3'), play('game1', 'g1')] });
  await fails('invalid-argument', issueLessonCode(admin, auth(teacherId), ask({ items: [{ ...play('game1', 'g1'), mediaId: 'quiet' }] })));
  await fails('permission-denied', issueLessonCode(admin, auth(learnerId), ask({ items: [play('game2', 'g2')] })));
  assert.equal((await admin.collection('miniShares').get()).size, 0, 'a refused request makes no link');
  const byLearner = await issueLessonCode(admin, auth(learnerId), withGame), shares = async () => (await admin.collection('miniShares').get()).docs;
  assert.equal((await shares())[0].get('owner'), teacherId, 'a game a learner prints sends its scores to the class’s teacher');
  const [, g] = (await open(byLearner.code)).items;
  assert.deepEqual(g, { label: 'Game 1', video: false, game: true, state: 'ready', title: 'Travel words', link: (await shares())[0].get('code') });
  assert.ok(!/secret|Private/.test(JSON.stringify(await open(byLearner.code))), 'no words of the game');
  await issueLessonCode(admin, auth(coId), withGame);
  assert.equal((await shares()).length, 1); assert.equal((await shares())[0].get('code'), g.link, 'printing again keeps the link');
  await admin.doc(`${tasks}/g1`).update({ locked: true }); assert.equal((await open(byLearner.code)).items[1].state, 'locked'); await admin.doc(`${tasks}/g1`).update({ locked: false });
  // A teacher turned the link off: a learner's print doesn't turn it on again, a teacher's does.
  await (await shares())[0].ref.update({ code: null });
  assert.deepEqual((await open(byLearner.code)).items[1], { label: 'Game 1', video: false, game: true, state: 'gone' });
  await issueLessonCode(admin, auth(learnerId), withGame); assert.equal((await shares())[0].get('code'), null);
  await issueLessonCode(admin, auth(teacherId), withGame); assert.equal((await open(byLearner.code)).items[1].state, 'ready');
  await admin.doc(`${tasks}/g1`).set(task({}, media('quiet', 'none'))); assert.equal((await open(byLearner.code)).items[1].state, 'gone', 'a game taken out of the lesson ends on paper too');

  // A teacher deletes their account: what they printed closes at once.
  const co = (await issueLessonCode(admin, auth(coId), ask({ items: [item('rec1', 't1')] }))).code;
  assert.deepEqual((await open(co)).credit, { name: 'Kim Lee', org: 'Harbour School' });
  await admin.doc(`accounts/${coId}`).set({ suspended: true, deletionRequested: true });
  await fails('not-found', open(co)); assert.ok(await open(), 'the class teacher’s own code stays');
  await admin.doc(`classes/${classId}`).update({ coTeachers: {} });
  assert.equal((await issueLessonCode(admin, auth(teacherId), ask({ items: [item('rec1', 't1')] }))).code, co);
  assert.equal((await open(co)).credit.name, 'Sam Reed', 'printed again by the class’s teacher, it is theirs');
  await admin.doc(`classes/${classId}`).update({ coTeachers: { [coId]: { role: 'co' } } });
  await admin.doc(`users/${coId}/archive/mine`).set({ copies: { [classId]: 'rec1' } });
  await closeAllOf(admin, coId);
  assert.equal((await open()).items[0].state, 'gone', 'a leaving co-teacher’s recordings close to people without an account');
  await admin.doc(`classes/${classId}/media/rec1`).update({ public: true });
  await admin.doc(`accounts/${teacherId}`).set({ deletionRequested: true }); await fails('not-found', open());
  await admin.doc(`accounts/${teacherId}`).set({ deleted: true }); await fails('not-found', open()); await fails('not-found', openMediaPage(admin, { classId, mediaId: 'rec1' }));
  await admin.doc(`accounts/${teacherId}`).delete();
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

  // A learner's print is their teacher's work, and a deleted lesson closes its page.
  assert.equal((await open(own.code)).credit.name, 'Sam Reed');
  await admin.doc(`classes/${classId}/items/${itemId}`).delete(); await fails('not-found', open());
  await admin.doc(`classes/${classId}/items/${itemId}`).set({ type: 'lesson', title: 'Lesson' });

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
  for (const d of await shares()) await d.ref.delete(); // the next test in this database counts them
  console.log('PASS: one code for a printed lesson is made by its teachers and its learners only, can’t be read or listed, and checks every item each time it is opened.');
} finally {
  await deleteApp(app);
  await env.cleanup();
}
