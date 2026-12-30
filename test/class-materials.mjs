// What stands beside the lessons in a class, against a disposable Firestore: a file and a folder that follow My Files, the
// numbers of a quick question, and a document taken back when it leaves the class.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { classFilesCall } from '../functions/learning/class-files-core.js';
import { countAsk } from '../functions/learning/ask.js';
import { clearDeletedLesson } from '../functions/learning/lesson-deleted.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore } = need('firebase-admin/firestore');
const projectId = 'demo-class-materials', app = initializeApp({ projectId }, 'class-materials'), db = getFirestore(app);
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const put = (path, data) => db.doc(path).set(data);
const call = (uid, data) => classFilesCall({ db, uid, token: {}, data: { classId: 'c', ...data } });
const refused = (p, words) => assert.rejects(p, (e) => words.test(e.message), String(words));
const names = async (uid, itemId) => (await call(uid, { action: 'list', itemId, kind: 'folder' })).things.map((t) => t.name);
try {
  await put('classes/c', { teacherId: 'ann', name: 'B1', status: 'active', coTeachers: { cem: { role: 'co' }, vic: { role: 'viewer' } } });
  await put('classes/d', { teacherId: 'ann', name: 'B2', status: 'active' });
  for (const u of ['ann', 'cem', 'vic', 'dee']) await put(`users/${u}`, { role: 'teacher' });
  for (const u of ['mia', 'leo', 'out']) { await put(`users/${u}`, { role: 'learner', classId: 'c' }); await put(`accounts/${u}`, { suspended: false }); }
  for (const u of ['mia', 'leo']) await put(`classes/c/members/${u}`, { learnerId: 'l-' + u });
  const file = (id, title, path, more = {}) => Promise.all([put(`sharedDocs/${id}`, { owner: 'ann', kind: 'file', title, path, file: { name: title + '.txt', type: 'text/plain', parts: 2, bytes: 6 }, ...more }), put(`sharedDocs/${id}/blob/p0`, { data: 'YWJj' }), put(`sharedDocs/${id}/blob/p1`, { data: 'ZGVm' })]);
  await file('one', 'One', 'Unit 1'); await file('two', 'Two', 'Unit 1/More'); await file('beside', 'Beside', 'Unit 10'); await file('over', 'Over', ''); await file('gone', 'Gone', 'Unit 1', { deletedAt: 5 });
  await put('sharedDocs/lesson', { owner: 'ann', kind: 'lesson', title: 'Lesson with answers', path: 'Unit 1' });
  await file('school', 'School', 'Unit 1', { folder: 'org-folder' }); await file('cems', 'Cem’s', 'Unit 1', { owner: 'cem' });

  // Only the teacher whose file it is can give it, and only to a class they teach.
  for (const u of ['mia', 'vic', 'dee', undefined]) await assert.rejects(call(u, { action: 'give', what: { folder: 'Unit 1' } }), String(u));
  await refused(call('cem', { action: 'give', what: { id: 'd-one' } }), /a file of your own/); await refused(call('ann', { action: 'give', what: { id: 'd-school' } }), /a file of your own/); await refused(call('ann', { action: 'give', what: { folder: 'Nowhere' } }), /isn’t in My Files/);
  const { itemId } = await call('ann', { action: 'give', what: { folder: 'Unit 1' } }), one = (await call('ann', { action: 'give', what: { id: 'd-over' }, title: 'A file' })).itemId;
  assert.equal((await db.doc(`classes/c/items/${itemId}`).get()).get('type'), 'material');
  // A school that keeps files inside itself.
  await put('accounts/ann', { org: 'o1' }); await put('orgs/o1', { outside: 'org' });
  await refused(call('ann', { action: 'give', what: { id: 'd-over' } }), /keeps its files inside/); await put('orgs/o1', { outside: 'ask' });

  // The folder and what is under it, never its neighbours, its parents, lessons or other people's files.
  assert.deepEqual(await names('mia', itemId), ['One', 'Two']);
  const read = (uid, item, thing, part = 0) => call(uid, { action: 'read', itemId: item, thing, part });
  assert.deepEqual([(await read('mia', itemId, 'd-one')).data, (await read('mia', itemId, 'd-one', 1)).data], ['YWJj', 'ZGVm']);
  for (const id of ['d-beside', 'd-over', 'd-lesson', 'd-school', 'd-cems', 'd-gone', 'x', '']) await refused(read('mia', itemId, id), /isn’t here any more/);
  await refused(read('mia', one, 'd-one'), /isn’t here any more/); assert.equal((await read('mia', one, 'd-over')).parts, 2);
  await refused(call('out', { action: 'list', itemId }), /can’t open/); await refused(call('dee', { action: 'list', itemId }), /can’t open/);
  // No browser reads or writes the record of whose it is.
  for (const u of ['mia', 'ann']) { const as = env.authenticatedContext(u).firestore(); await assertFails(getDoc(doc(as, `classes/c/givenFiles/${itemId}`))); await assertFails(setDoc(doc(as, `classes/c/givenFiles/${itemId}`), { owner: 'ann', kind: 'folder', folder: 'Unit 10' })); }

  // It follows My Files: a file put in, one taken out, the folder renamed, then emptied.
  await file('three', 'Three', 'Unit 1'); assert.deepEqual(await names('mia', itemId), ['One', 'Three', 'Two']);
  await db.doc('sharedDocs/one').update({ path: '' }); assert.deepEqual(await names('mia', itemId), ['Three', 'Two']); await refused(read('mia', itemId, 'd-one'), /isn’t here/);
  await call('ann', { action: 'moved', from: 'Unit 1', to: 'Module 1' });
  await db.doc('sharedDocs/three').update({ path: 'Module 1' }); assert.deepEqual(await names('mia', itemId), ['Three']);
  await db.doc('sharedDocs/three').update({ deletedAt: 9 }); assert.deepEqual(await names('mia', itemId), []); await refused(read('mia', itemId, 'd-three'), /isn’t here/);
  await db.doc('sharedDocs/three').update({ deletedAt: null });
  // Hidden, locked, a topic that is closed.
  const item = db.doc(`classes/c/items/${itemId}`);
  for (const patch of [{ hidden: true }, { locked: true }]) { await item.update(patch); await refused(call('mia', { action: 'list', itemId }), /closed for now/); assert.deepEqual(await names('ann', itemId), ['Three']); await item.update({ hidden: false, locked: false }); }
  await put('classes/c/topics/t', { locked: true }); await item.update({ topicId: 't' }); await refused(read('mia', itemId, 'd-three'), /closed for now/); await item.update({ topicId: null });
  // A copy in another class: by the owner only.
  await put('classes/d/items/copy', { type: 'material', tool: 'folder' }); await db.doc('classes/d').update({ coTeachers: { cem: { role: 'co' } } });
  const copy = (uid) => classFilesCall({ db, uid, token: {}, data: { action: 'copy', fromClass: 'c', fromItem: itemId, classId: 'd', itemId: 'copy' } });
  assert.deepEqual(await copy('cem'), { copied: false }); assert.deepEqual(await copy('ann'), { copied: true });
  // The teacher whose files they are leaves the class: nothing of theirs is open there any more.
  await db.doc('classes/c').update({ teacherId: 'cem' }); assert.deepEqual(await names('mia', itemId), []); await refused(read('mia', itemId, 'd-three'), /isn’t here/); await db.doc('classes/c').update({ teacherId: 'ann' });
  await item.delete(); await clearDeletedLesson(db, 'c', itemId, { type: 'material', tool: 'folder' }); assert.equal((await db.doc(`classes/c/givenFiles/${itemId}`).get()).exists, false);
  await db.doc('classes/c/members/mia').delete(); await refused(call('mia', { action: 'list', itemId: one }), /can’t open/); await put('classes/c/members/mia', { learnerId: 'l-mia' });

  // A quick question: answered and changed until it is closed, and its numbers only for those who have answered.
  const item0 = async (more, status) => { await db.doc('classes/c/items/q').update({ ask: { ...ask, ...more } }); await db.doc('classes/c').update({ status }); };
  const ask = { id: 's1', q: 'Which topic next?', options: ['Food', 'Travel'], show: 'after', closed: false };
  await put('classes/c/items/q', { type: 'material', tool: 'ask', title: ask.q, hidden: false, locked: false, topicId: null, ask });
  const as = (uid) => env.authenticatedContext(uid).firestore(), at = (uid, path) => doc(as(uid), `classes/c/${path}`);
  const answer = (uid, v) => setDoc(at(uid, `surveyResponses/s1_${uid}`), { surveyId: 's1', itemId: 'q', taskId: '', answers: { q: v }, uid, learnerId: 'l-' + uid, name: uid, more: false, at: serverTimestamp() });
  await assertSucceeds(answer('mia', 0)); await assertFails(setDoc(at('mia', 'surveyResponses/s1_leo'), { surveyId: 's1', itemId: 'q', answers: { q: 1 }, uid: 'leo' }));
  const counted = async () => { await countAsk(db, 'c', { surveyId: 's1', itemId: 'q' }); return (await db.doc('classes/c/surveyResults/s1').get()).data(); };
  assert.deepEqual((await counted()).summary, { q: { counts: [1, 0], n: 1 } });
  await assertFails(getDoc(at('leo', 'surveyResults/s1'))); await assertFails(getDoc(at('leo', 'surveyResponses/s1_mia')));
  await assertSucceeds(setDoc(at('mia', 'surveyDone/s1_mia'), { surveyId: 's1', uid: 'mia', learnerId: 'l-mia' })); await assertSucceeds(getDoc(at('mia', 'surveyResults/s1')));
  await assertSucceeds(answer('mia', 1)); assert.deepEqual((await counted()).summary.q.counts, [0, 1]); await assertFails(setDoc(at('mia', 'surveyResults/s1'), { shared: true }));
  // Two at once are both counted.
  await assertSucceeds(answer('leo', 1)); await Promise.all([counted(), counted()]); assert.equal((await counted()).summary.q.n, 2);
  await assertSucceeds(setDoc(at('ann', 'items/q'), { ask: { ...ask, closed: true } }, { merge: true })); await assertFails(answer('mia', 0));
  // Open again, but in an archived class: nothing is answered there any more.
  await item0({ closed: false }, 'archived'); await assertFails(answer('mia', 0)); await item0({ closed: false }, 'active'); await assertSucceeds(answer('mia', 0)); await item0({ closed: true }, 'active');
  await db.doc('classes/c/items/q').set({ ask: { ...ask, show: 'never' } }, { merge: true }); const never = await counted(); assert.equal(never.shared, false); assert.deepEqual(never.summary, {});
  assert.equal(await countAsk(db, 'c', { surveyId: 'other', itemId: 'q' }), false, 'a poll in a lesson is not counted here');
  // A poll's own shared results stay as they were, and so do answers in an ordinary lesson.
  await put('classes/c/surveyResults/poll', { shared: true, summary: {} }); await assertSucceeds(getDoc(at('leo', 'surveyResults/poll')));
  await put('classes/c/items/les', { type: 'lesson', hidden: false }); await assertSucceeds(setDoc(at('leo', 'surveyResponses/p_leo'), { surveyId: 'p', itemId: 'les', taskId: 't', answers: { q: 1 }, uid: 'leo' }));
  await db.doc('classes/c/items/q').delete(); await clearDeletedLesson(db, 'c', 'q', { ask });
  for (const p of ['surveyResults/s1', 'surveyResponses/s1_mia', 'surveyResponses/s1_leo']) assert.equal((await db.doc('classes/c/' + p).get()).exists, false, p);

  // A document leaves the class with its item: what learners could do before comes back, never more.
  const give = async (id, now, before) => { await put(`sharedDocs/${id}`, { owner: 'ann', kind: 'doc', docKey: 'k-' + id, classes: { c: { role: now, name: 'B1' }, d: { role: 'view', name: 'B2' } } }); await put(`classes/c/collabs/k-${id}`, { fileDoc: id, scope: 'class', ...(before !== undefined ? { before } : {}) }); };
  const role = async (id) => (await db.doc(`sharedDocs/${id}`).get()).get('classes.c')?.role ?? null, leave = (id) => clearDeletedLesson(db, 'c', 'i-' + id, { type: 'material', tool: 'doc', docKey: 'k-' + id });
  await give('new', 'edit', null); await leave('new'); assert.equal(await role('new'), null); assert.equal((await db.doc('classes/c/collabs/k-new').get()).exists, false); assert.equal((await db.doc('sharedDocs/new').get()).get('classes.d').role, 'view', 'the other class keeps it');
  await give('was', 'edit', 'view'); await leave('was'); assert.equal(await role('was'), 'view');
  await give('less', 'view', 'edit'); await leave('less'); assert.equal(await role('less'), null, 'the teacher gave less since');
  await give('used', 'view', null); await put('classes/c/items/les/tasks/t', { content: { type: 'doc', content: [{ type: 'collab', attrs: { docKey: 'k-used' } }] } }); await leave('used'); assert.equal(await role('used'), 'view', 'a lesson still has it');
  console.log('PASS files, folders, quick questions and documents beside the lessons reach only those they are for.');
} finally { await env.cleanup(); await deleteApp(app); }
