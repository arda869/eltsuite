// A lesson file taught live, in its hidden class: what a browser can and can't do. Run only against a disposable
// Firestore emulator; the class is made by the real service (functions/resource-hub/session.js).
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { GRACE_MS, KEEP_MS, lessonSessionService, tidySessions } from '../functions/resource-hub/session.js';

const require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.SESSION_TEST_PROJECT || 'demo-lesson-session';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
const app = initializeApp({ projectId }), admin = getFirestore(app);
const quietRealtime = { ref: () => ({ get: async () => ({ val: () => null }), set: async () => {}, remove: async () => {} }) };
const accounts = new Map();
const context = { realtime: quietRealtime, identities: { createUser: async user => { accounts.set(user.email, user.uid); }, deleteUser: async uid => { for (const [email, id] of accounts) if (id === uid) accounts.delete(email); } } };
const call = (uid, action, data, now = Date.now()) => lessonSessionService(admin, uid ? { uid, token: { email: `${uid}@example.com` } } : null, { action, ...data }, now, context);
const person = (uid, email) => env.authenticatedContext(uid, { email }).firestore();

try {
  const words = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'q1', answers: ['Paris'] } }] }] };
  for (const uid of ['anna', 'ben']) await admin.doc(`users/${uid}`).set({ role: 'teacher', displayName: uid });
  for (const file of ['f1', 'f2']) {
    await admin.doc(`sharedDocs/${file}`).set({ kind: 'lesson', standaloneLesson: true, owner: file === 'f1' ? 'anna' : 'ben', title: 'Cities', members: {}, memberIds: [] });
    await admin.doc(`sharedDocs/${file}/tasks/t1`).set({ kind: 'task', order: 0, title: 'One', instructions: '', content: words, family: 't1', variant: 'A' });
    await admin.doc(`sharedDocs/${file}/tasks/t2`).set({ kind: 'task', order: 1, title: 'Two', instructions: '', content: words, family: 't1', variant: 'B' });
    await admin.doc(`sharedDocs/${file}/taskNotes/t1`).set({ text: 'Only for the teacher' });
  }
  await admin.doc('classes/real').set({ teacherId: 'anna', status: 'active', classCode: 'REA-222', name: 'A real class', learnerCount: 0 });
  const one = await call('anna', 'start', { fileId: 'f1' }), two = await call('ben', 'start', { fileId: 'f2' });
  const join = async (code, name) => { const seat = await call(null, 'join', { code, name }); const uid = accounts.get(seat.email); return { uid, learnerId: seat.email.slice(2, 14), db: person(uid, seat.email) }; };
  const mia = await join(one.code, 'Mia'), ken = await join(one.code, 'Ken'), zoe = await join(two.code, 'Zoe');
  const anna = person('anna', 'anna@example.com'), ben = person('ben', 'ben@example.com');
  const here = `classes/${one.classId}`, lesson = `${here}/items/${one.itemId}`, there = `classes/${two.classId}`;
  const get = (db, path) => getDoc(doc(db, path)), set = (db, path, data) => setDoc(doc(db, path), data);

  // A learner reads the lesson they joined, as in any class, and nothing kept from learners.
  for (const path of [here, lesson, `${lesson}/tasks/t1`, `${here}/live/state`, `users/${mia.uid}`]) await assertSucceeds(get(mia.db, path));
  await assertSucceeds(getDocs(query(collection(mia.db, `${lesson}/tasks`), where('hidden', '==', false), where('locked', '==', false))));
  for (const path of [`${lesson}/tasks/t1/private/key`, `${lesson}/tasks/t1/private/notes`, `${lesson}/tasks/t1/private/activities`, `${lesson}/tasks/t2/private/body`, `${here}/sessionPrivate/source`, `${here}/learners/${ken.learnerId}`, `${here}/members/${ken.uid}`, `${here}/secrets/${ken.learnerId}`, `users/${ken.uid}`, 'sharedDocs/f1', `resourceLessonCodes/${one.code}`]) await assertFails(get(mia.db, path));
  // Their answers are their own: another learner can't read or change them.
  const answer = person => ({ itemId: one.itemId, taskId: 't1', learnerId: person.learnerId, learnerUid: person.uid, responses: { q1: 'Paris' } });
  await assertSucceeds(set(mia.db, `${here}/answers/t1_${mia.uid}`, answer(mia)));
  await assertFails(get(ken.db, `${here}/answers/t1_${mia.uid}`));
  await assertFails(set(ken.db, `${here}/answers/t1_${mia.uid}`, answer(mia)));
  await assertSucceeds(get(anna, `${here}/answers/t1_${mia.uid}`));
  // Another lesson taught live is closed to them, and to other teachers.
  for (const path of [there, `${there}/items/${two.itemId}`, `${there}/items/${two.itemId}/tasks/t1`, `${there}/live/state`]) { await assertFails(get(mia.db, path)); await assertFails(get(anna, path)); }
  await assertFails(set(zoe.db, `${here}/answers/t1_${zoe.uid}`, answer(zoe)));
  await assertFails(getDocs(query(collection(mia.db, 'classes'), where('status', '==', 'session'))));
  // Chats stay closed: messaging is off, and they are nobody's teacher.
  await admin.doc('chats/between').set({ members: ['anna', 'ben'], kind: 'direct' });
  await assertFails(get(mia.db, 'chats/between'));
  await assertFails(set(mia.db, 'chats/new', { members: [mia.uid, ken.uid].sort(), kind: 'direct', by: mia.uid }));
  // No PIN of their own to set.
  await assertFails(set(mia.db, `${here}/secrets/${mia.learnerId}`, { own: true, kind: 'pin', at: 1 }));

  // The teacher teaches it as any class…
  await assertSucceeds(set(anna, `${here}/live/state`, { teaching: true, itemId: one.itemId, taskId: 't1' }));
  await assertSucceeds(updateDoc(doc(anna, `${lesson}/tasks/t1`), { title: 'Changed while teaching' }));
  await assertSucceeds(get(anna, `${here}/learners/${mia.learnerId}`));
  await assertSucceeds(getDocs(query(collection(anna, 'classes'), where('teacherId', '==', 'anna'))));
  await assertSucceeds(updateDoc(doc(anna, here), { density: 'dense' }));
  // …but who is in it, its status and its end are the server's.
  for (const patch of [{ status: 'active' }, { 'session.expiresAt': 9e15 }, { session: null }, { learnerCount: 0 }, { coTeachers: { ben: { role: 'co' } }, teacherIds: ['ben'] }, { inviteEmails: ['x@example.com'] }, { org: 'org-1' }, { messaging: { mode: 'all' } }]) await assertFails(updateDoc(doc(anna, here), patch));
  await assertFails(deleteDoc(doc(anna, here)));
  await assertFails(set(anna, `${here}/learners/forged`, { displayName: 'Forged' }));
  await assertFails(deleteDoc(doc(anna, `${here}/learners/${mia.learnerId}`)));
  await assertFails(set(anna, `${here}/members/ben`, { learnerId: 'forged' }));
  await assertFails(deleteDoc(doc(anna, `${here}/members/${mia.uid}`)));
  await assertFails(set(anna, `${here}/secrets/${mia.learnerId}`, { pin: '1234' }));
  await assertFails(set(anna, 'users/forged', { role: 'learner', classId: one.classId, learnerId: 'forged', displayName: 'Forged' }));
  await assertFails(deleteDoc(doc(anna, `users/${mia.uid}`)));
  const classCode = (await admin.doc(here).get()).get('classCode');
  await assertFails(updateDoc(doc(anna, `classCodes/${classCode}`), { roster: [] }));
  await assertFails(deleteDoc(doc(anna, `classCodes/${classCode}`)));

  // Nobody forges one, and a real class can't become one.
  const forged = { teacherId: 'anna', name: 'Forged', classCode: 'FOR-222', learnerCount: 0, kind: 'language' };
  await assertFails(set(anna, 'classes/forged', { ...forged, status: 'session' }));
  await assertFails(set(anna, 'classes/forged', { ...forged, status: 'active', session: { fileId: 'f1' } }));
  await assertFails(set(anna, 'classCodes/session-forged', { classId: 'real', teacherId: 'anna', roster: [] }));
  await assertFails(updateDoc(doc(anna, 'classes/real'), { status: 'session' }));
  await assertFails(updateDoc(doc(anna, 'classes/real'), { session: { fileId: 'f1' } }));
  await assertFails(set(anna, `resourceLessonCodes/123456`, { classId: 'real' }));
  // Ordinary classes work as before.
  await assertSucceeds(set(anna, 'classes/ordinary', { ...forged, name: 'Ordinary', status: 'active' }));
  await assertSucceeds(updateDoc(doc(anna, 'classes/real'), { status: 'archived' }));
  const batch = writeBatch(anna);
  batch.set(doc(anna, 'classes/real/learners/l1'), { displayName: 'Sam', authUid: 'sam' }); batch.set(doc(anna, 'classes/real/secrets/l1'), { pin: '1234' });
  batch.set(doc(anna, 'classes/real/members/sam'), { learnerId: 'l1', displayName: 'Sam' }); batch.set(doc(anna, 'users/sam'), { role: 'learner', classId: 'real', learnerId: 'l1', displayName: 'Sam' });
  await assertSucceeds(batch.commit());
  await assertSucceeds(set(person('sam', 'l_l1@learners.lesson-lit.firebaseapp.com'), 'classes/real/secrets/l1', { own: true, kind: 'pin', at: 1 }));
  await assertSucceeds(deleteDoc(doc(anna, 'users/sam')));
  await assertSucceeds(deleteDoc(doc(anna, 'classes/ordinary')));

  // After the lesson: a short grace for shared answers, then nothing can be read or written with the same sign-in.
  const over = Date.now(); await call('anna', 'end', { classId: one.classId }, over);
  await assertSucceeds(set(mia.db, `${here}/answers/t1_${mia.uid}`, answer(mia)));
  assert.equal((await tidySessions(admin, over + GRACE_MS, context)).guests, 1);
  for (const path of [here, `${lesson}/tasks/t1`, `${here}/answers/t1_${mia.uid}`]) await assertFails(get(mia.db, path));
  await assertFails(set(mia.db, `${here}/answers/t1_${mia.uid}`, answer(mia)));
  await assertSucceeds(get(anna, `${here}/answers/t1_${mia.uid}`));
  assert.equal((await call('anna', 'history', { fileId: 'f1' })).sessions[0].learners, 2);
  // On its day everything of it goes, and nothing else does.
  assert.equal((await tidySessions(admin, over + KEEP_MS, context)).deleted, 1);
  assert.equal((await tidySessions(admin, over + KEEP_MS, context)).deleted, 0);
  assert.equal((await tidySessions(admin, over + 2 * KEEP_MS, context)).deleted, 1); // the other one, left open, was ended first
  assert.equal((await admin.collectionGroup('answers').get()).size, 0);
  assert.equal((await admin.collection('classes').get()).size, 1);
  assert.equal((await admin.collection('users').get()).docs.map(one => one.id).sort().join(), 'anna,ben');
  assert.ok((await admin.doc('sharedDocs/f1/tasks/t1').get()).exists);
  console.log('Lesson files taught live: learners, teachers and forged classes are kept to the rules.');
} finally { await env.cleanup(); await deleteApp(app); }
