// Against a disposable Firestore: what somebody a lesson was shared with in a chat can read and change, what a learner
// who was removed from the class can still do, and the lines a group writes about who joined and left.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { arrayRemove, collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { groupWithout } from '../src/lib/groupMembers.ts';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app'), { getFirestore, FieldValue } = need('firebase-admin/firestore');
const { learnerLeft, chatsFollowClass } = await import('../functions/messaging/class-shut.js'), { startChatFor } = await import('../functions/messaging/start.js');
const projectId = 'demo-shared-lesson', app = initializeApp({ projectId }, 'shared-lesson'), db = getFirestore(app);
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
try {
  const put = (o) => Promise.all(Object.entries(o).map(([k, v]) => db.doc(k).set(v)));
  const roles = { ana: 'teacher', mia: 'learner', ben: 'teacher' }, group = (id, members) => ({ [`chats/${id}`]: { kind: 'group', title: 'Trip', classId: 'c1', createdBy: 'ana', members, names: Object.fromEntries(members.map((k) => [k, k])), roles: Object.fromEntries(members.map((k) => [k, roles[k]])), at: 1, lastAt: 1, last: { id: 'x', text: 'Hi', by: 'ana', name: 'ana' } } });
  const dm = (other) => ({ kind: 'dm', classId: 'c1', createdBy: 'ana', members: ['ana', 'mia'], names: { ana: 'Ana', mia: 'Mia' }, roles: { ana: 'teacher', mia: 'learner' }, at: 1, lastAt: 1, ...other });
  await put({
    'users/ana': { role: 'teacher' }, 'users/ben': { role: 'teacher' }, 'users/cem': { role: 'teacher' }, 'users/u-mia': { role: 'learner', learnerId: 'mia', classId: 'c1' }, 'users/u-leo': { role: 'learner', learnerId: 'leo', classId: 'c1' },
    'users/ana/colleagues/ben': {}, 'users/ben/colleagues/ana': {},
    'classes/c1': { name: 'B1 Evening', teacherId: 'ana', status: 'active', messaging: { mode: 'free' } }, 'classes/c1/learners/mia': { authUid: 'u-mia', displayName: 'Mia' }, 'classes/c1/learners/leo': { authUid: 'u-leo', displayName: 'Leo' },
    'classes/c1/members/u-mia': { learnerId: 'mia' }, 'classes/c1/members/u-leo': { learnerId: 'leo' },
    'sharedDocs/l1': { kind: 'lesson', title: 'When can we meet?', owner: 'ana', ownerName: 'Ana', members: { 'u-mia': { name: 'Mia', role: 'view' }, ben: { name: 'Ben', role: 'view' }, cem: { name: 'Cem', role: 'edit' } }, memberIds: ['u-mia', 'ben', 'cem'], path: '' },
    'sharedDocs/l1/tasks/t1': { order: 0, title: 'Your week', content: { type: 'doc' } }, 'sharedDocs/l1/taskNotes/t1': { text: 'For teachers.' },
    'users/ana/media/p1': { owner: 'ana', kind: 'image' },
    'sharedDocs/l1/media/p1': { kind: 'image', data: 'x' }, 'sharedDocs/l1/mediaScripts/p1': { script: [] }, 'sharedDocs/l1/activityMedia/a1': { chunks: 1 }, 'sharedDocs/l1/activityMedia/a1/chunks/0': { data: 'x' },
    'sharedDocs/f1': { kind: 'flash', title: 'Words', owner: 'ana', members: { 'u-mia': { name: 'Mia', role: 'view' } }, memberIds: ['u-mia'] }, 'sharedDocs/f1/media/s1': { data: 'x' }, 'sharedDocs/f1/cards/c1': { front: 'a' },
    ...Object.fromEntries([['pic', 'media', 'people'], ['les', 'lesson', 'people'], ['tas', 'task', 'people'], ['link', 'media', 'link']].flatMap(([id, kind, mode]) => [[`shares/${id}`, { owner: 'ana', ownerName: 'Ana', title: id, kind, mode, people: ['mia', 'ben'] }], [`shares/${id}/tasks/t1`, { data: {} }], [`shares/${id}/media/m1`, { data: 'x' }]])),
    'chats/dm_ana_mia': dm(), ...group('g1', ['ana', 'mia', 'ben']), ...group('g2', ['ana', 'mia', 'ben']), ...group('g3', ['ana', 'mia', 'ben']),
    'chats/dm_ana_mia/msgs/q': { by: 'ana', role: 'teacher', at: 1, text: 'Which?' },
  });
  const as = (uid) => env.authenticatedContext(uid, { email: uid.startsWith('u-') ? `${uid}@learners.lesson-lit.firebaseapp.com` : `${uid}@example.com`, email_verified: true }).firestore();
  const at = (uid, path) => doc(as(uid), path);

  // ---- a lesson shared in a chat: a teacher who can only look reads its tasks, a learner never does (their answers are in
  // them: our server gives the learner the rest, test/shared-lesson.mjs). Neither changes anything
  for (const uid of ['u-mia', 'ben']) {
    await assertSucceeds(getDoc(at(uid, 'sharedDocs/l1'))); await (uid === 'ben' ? assertSucceeds : assertFails)(getDoc(at(uid, 'sharedDocs/l1/tasks/t1'))); await (uid === 'ben' ? assertSucceeds : assertFails)(getDocs(collection(as(uid), 'sharedDocs/l1/tasks')));
    for (const run of [() => updateDoc(at(uid, 'sharedDocs/l1/tasks/t1'), { title: 'Mine' }), () => setDoc(at(uid, 'sharedDocs/l1/tasks/t2'), { order: 1, title: 'New' }), () => setDoc(at(uid, 'sharedDocs/l1/taskNotes/t1'), { text: 'Mine' }), () => setDoc(at(uid, 'sharedDocs/l1/private/x'), { a: 1 }), () => updateDoc(at(uid, 'sharedDocs/l1'), { title: 'Mine' })]) await assertFails(run());
  }
  await assertFails(getDoc(at('u-mia', 'sharedDocs/l1/taskNotes/t1'))); await assertSucceeds(getDoc(at('ben', 'sharedDocs/l1/taskNotes/t1')));
  await assertFails(getDoc(at('u-leo', 'sharedDocs/l1/tasks/t1'))); // nobody shared it with him
  await assertSucceeds(updateDoc(at('cem', 'sharedDocs/l1/tasks/t1'), { title: 'Our week' }));
  // A learner who was let edit before only views it: they can't write a task, or read one.
  await db.doc('sharedDocs/l1').update({ 'members.u-mia.role': 'edit' }); await assertFails(updateDoc(at('u-mia', 'sharedDocs/l1/tasks/t1'), { title: 'Mine' })); await assertFails(getDoc(at('u-mia', 'sharedDocs/l1/tasks/t1'))); await db.doc('sharedDocs/l1').update({ 'members.u-mia.role': 'view' });
  // A picture or sound in it stays closed in its owner's own files. Beside the lesson it opens for everyone it is shared
  // with. A learner asks for one by its id, and never for the list: a hidden task's are there too.
  await assertSucceeds(getDoc(at('ana', 'users/ana/media/p1'))); for (const uid of ['u-mia', 'ben']) await assertFails(getDoc(at(uid, 'users/ana/media/p1')));
  const beside = (uid) => [assertSucceeds(getDoc(at(uid, 'sharedDocs/l1/media/p1'))), (uid === 'u-mia' ? assertFails : assertSucceeds)(getDocs(collection(as(uid), 'sharedDocs/l1/media')))];
  for (const uid of ['ana', 'ben', 'cem', 'u-mia']) await Promise.all(beside(uid));
  await assertFails(getDoc(at('u-leo', 'sharedDocs/l1/media/p1'))); await assertFails(setDoc(at('u-mia', 'sharedDocs/l1/media/p2'), { kind: 'image' }));
  // What is said in a sound, and the pictures of an activity, are for its teachers.
  for (const path of ['mediaScripts/p1', 'activityMedia/a1', 'activityMedia/a1/chunks/0']) { await assertSucceeds(getDoc(at('ben', 'sharedDocs/l1/' + path))); await assertSucceeds(setDoc(at('cem', 'sharedDocs/l1/' + path), { data: 'x' })); for (const uid of ['u-mia', 'u-leo']) await assertFails(getDoc(at(uid, 'sharedDocs/l1/' + path))); await assertFails(setDoc(at('ben', 'sharedDocs/l1/' + path), { data: 'x' })); }
  // Other files are as they were: a learner lists the sounds of a document shared with them.
  await assertSucceeds(getDocs(collection(as('u-mia'), 'sharedDocs/f1/media'))); await assertSucceeds(getDocs(collection(as('u-mia'), 'sharedDocs/f1/cards')));
  // Stopping the sharing closes all of it.
  await db.doc('sharedDocs/l1').update({ memberIds: ['cem'], 'members.u-mia': FieldValue.delete(), 'members.ben': FieldValue.delete() });
  for (const uid of ['u-mia', 'ben']) for (const path of ['', '/tasks/t1', '/media/p1']) await assertFails(getDoc(at(uid, 'sharedDocs/l1' + path)));

  // ---- a picture or a sound sent from My Files in a chat (people: a learner's id in the class, a teacher's account)
  for (const uid of ['ana', 'ben', 'u-mia']) { await assertSucceeds(getDoc(at(uid, 'shares/pic'))); await assertSucceeds(getDoc(at(uid, 'shares/pic/media/m1'))); }
  for (const uid of ['cem', 'u-leo']) { await assertFails(getDoc(at(uid, 'shares/pic'))); await assertFails(getDoc(at(uid, 'shares/pic/media/m1'))); }
  await assertFails(updateDoc(at('u-mia', 'shares/pic'), { title: 'Mine' })); await assertFails(setDoc(at('u-mia', 'shares/pic/media/m2'), { data: 'x' })); await assertFails(getDocs(collection(as('u-mia'), 'shares')));
  // A lesson, a task or a document shared this way comes with its answers, and a link is for teachers: never a learner's.
  for (const id of ['les', 'tas', 'link']) { await assertSucceeds(getDoc(at('ben', 'shares/' + id))); await assertFails(getDoc(at('u-mia', 'shares/' + id))); await assertFails(getDoc(at('u-mia', `shares/${id}/tasks/t1`))); await assertFails(getDoc(at('u-mia', `shares/${id}/media/m1`))); }
  await assertSucceeds(updateDoc(at('ana', 'shares/pic'), { people: ['ben'] })); await assertFails(getDoc(at('u-mia', 'shares/pic'))); await assertFails(getDoc(at('u-mia', 'shares/pic/media/m1')));
  await db.doc('shares/pic').update({ people: ['mia', 'ben'] }); await assertSucceeds(getDoc(at('u-mia', 'shares/pic/media/m1'))); await assertSucceeds(deleteDoc(at('ana', 'shares/pic'))); await assertFails(getDoc(at('u-mia', 'shares/pic/media/m1')));

  // ---- a later try at a question is kept beside the first
  const answer = { by: 'mia', name: 'Mia', at: 2, responses: { a: 0 }, score: 0, total: 1 };
  await assertSucceeds(setDoc(at('u-mia', 'chats/dm_ana_mia/msgs/q/answers/mia'), answer)); await assertSucceeds(setDoc(at('u-mia', 'chats/dm_ana_mia/msgs/q/answers/mia'), { ...answer, again: { n: 1, responses: { a: 1 }, score: 1, total: 1 } }));

  // ---- a group says who left and who was removed, in the same write
  const line = (uid, id, event, change) => { const f = as(uid), b = writeBatch(f), me = uid.replace('u-', ''); b.set(doc(collection(f, `chats/${id}/msgs`)), { by: me, name: me, role: roles[me], at: Date.now(), text: '', event }); b.update(doc(f, `chats/${id}`), change); return b.commit(); };
  await assertSucceeds(line('u-mia', 'g1', { what: 'left' }, { members: arrayRemove('mia') }));
  await assertSucceeds(line('ana', 'g2', { what: 'removed', names: ['Mia'] }, groupWithout((await db.doc('chats/g2').get()).data(), 'mia')));
  await assertFails(line('ben', 'g3', { what: 'removed', names: ['Mia'] }, groupWithout((await db.doc('chats/g3').get()).data(), 'mia'))); // only who started it
  for (const id of ['g1', 'g2']) { const g = (await db.doc('chats/' + id).get()).data(); assert.ok(!g.members.includes('mia')); assert.equal(g.lastAt, 1, 'a line is no news'); }
  await startChatFor(db, { uid: 'ana', token: { email: 'ana@example.com', email_verified: true } }, { chatId: 'g2', people: [{ key: 'leo', name: 'Leo', classId: 'c1' }, { key: 'ben', name: 'Ben' }] });
  const added = (await db.collection('chats/g2/msgs').get()).docs.map((d) => d.data()).filter((m) => m.event.what === 'added'); assert.deepEqual(added.map((m) => [m.by, m.event.names]), [['ana', ['Leo']]], 'Ben was in it already');
  // Somebody who can't write now can still leave, without the line.
  await put({ 'writingStops/mia': { until: Date.now() + 1e6 } }); await assertFails(line('u-mia', 'g3', { what: 'left' }, { members: arrayRemove('mia') })); await assertSucceeds(updateDoc(at('u-mia', 'chats/g3'), { members: arrayRemove('mia') })); await db.doc('writingStops/mia').delete(); await put(group('g3', ['ana', 'mia', 'ben']));

  // ---- removed from the class: nothing more to read or write for them, and the chats say so
  const write = (uid, chat) => setDoc(doc(collection(as(uid), `chats/${chat}/msgs`)), { by: uid.replace('u-', ''), name: 'x', role: roles[uid.replace('u-', '')], at: Date.now(), text: 'Hello', blocks: 0 });
  await assertSucceeds(write('u-mia', 'dm_ana_mia')); await assertSucceeds(write('u-mia', 'g3'));
  const none = FieldValue.delete(), left = () => learnerLeft(db, 'c1', 'mia', none);
  assert.equal(await left(), 0, 'still in the class');
  await db.doc('classes/c1/learners/mia').delete(); assert.equal(await left(), 0, 'moved: the account is still there');
  await db.doc('users/u-mia').delete(); await db.doc('classes/c1/members/u-mia').delete();
  await assertFails(write('u-mia', 'dm_ana_mia')); await assertFails(write('u-mia', 'g3')); await assertFails(getDocs(collection(as('u-mia'), 'chats/g3/msgs'))); await assertSucceeds(getDoc(at('u-mia', 'users/u-mia'))); // what tells their open page
  assert.equal(await left(), 2); assert.equal(await left(), 0, 'told twice, done once');
  const g3 = (await db.doc('chats/g3').get()).data(); assert.deepEqual([g3.members, g3.names.mia, g3.roles.mia, g3.lastAt], [['ana', 'ben'], undefined, undefined, 1]);
  assert.deepEqual((await db.doc('chats/g3/msgs/left_mia').get()).get('event'), { what: 'class' });
  assert.deepEqual((await db.doc('chats/dm_ana_mia').get()).get('shut'), { why: 'removed', name: 'B1 Evening', who: 'Mia' });
  await assertSucceeds(getDocs(collection(as('ana'), 'chats/dm_ana_mia/msgs'))); await assertFails(write('ana', 'dm_ana_mia')); await assertSucceeds(write('ana', 'g3'));
  // The class goes and comes back: that chat stays as it is.
  await db.doc('classes/c1').update({ status: 'archived' }); await chatsFollowClass(db, 'c1', none); await db.doc('classes/c1').update({ status: 'active' }); await chatsFollowClass(db, 'c1', none);
  assert.equal((await db.doc('chats/dm_ana_mia').get()).get('shut')?.why, 'removed'); assert.equal((await db.doc('chats/g3').get()).get('shut'), undefined);
  console.log('Shared lessons, groups and learners who left: the rules hold.');
} finally { await env.cleanup(); await deleteApp(app); }
