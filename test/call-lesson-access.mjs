// What is taught in a call, and who teaches in it: what the server and the rules allow. Run only against a disposable
// Firestore emulator; the lessons are made by the real service (functions/resource-hub/session.js, call-lesson.js).
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { CALL_CHECK_MS, lessonSessionService, tidySessions } from '../functions/resource-hub/session.js';

const require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.SESSION_TEST_PROJECT || 'demo-call-lesson';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
await env.clearFirestore();
const app = initializeApp({ projectId }, 'call-lesson'), admin = getFirestore(app);
const places = new Map(), realtime = { ref: (path) => ({ get: async () => ({ val: () => places.get(path) ?? null }), set: async (v) => void (v === null ? places.delete(path) : places.set(path, v)), remove: async () => void places.delete(path) }) };
const accounts = new Map(), identities = { createUser: async (u) => { accounts.set(u.email, u.uid); }, deleteUser: async () => {} };
const api = (uid, action, data, now = Date.now()) => lessonSessionService(admin, uid ? { uid, token: { email: `${uid}@example.com` } } : null, { action, ...data }, now, { realtime, identities });
const person = (uid, email = `${uid}@example.com`) => env.authenticatedContext(uid, { email }).firestore();
const no = (code, run, what) => assert.rejects(run, (e) => e.code === code || e.code === `functions/${code}`, what);
const get = (db, path) => getDoc(doc(db, path)), set = (db, path, x) => setDoc(doc(db, path), x), change = (db, path, x) => updateDoc(doc(db, path), x);
const rec = async (id) => (await admin.doc(`callLessons/${id}`).get()).data();

try {
  const at = Date.now() - 1000, words = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'q1', answers: ['Paris'] } }] }] };
  for (const uid of ['anna', 'ben', 'cem', 'dora']) await admin.doc(`users/${uid}`).set({ role: 'teacher', displayName: uid });
  await admin.doc('classes/c1').set({ teacherId: 'anna', status: 'active', classCode: 'AAA-111', name: 'B1', learnerCount: 1 });
  await admin.doc('users/miaU').set({ role: 'learner', classId: 'c1', learnerId: 'mia', displayName: 'Mia' });
  await admin.doc('sharedDocs/f1').set({ kind: 'lesson', standaloneLesson: true, owner: 'anna', title: 'Cities', members: {}, memberIds: [] });
  await admin.doc('sharedDocs/f1/tasks/t1').set({ kind: 'task', order: 0, title: 'One', instructions: '', content: words });
  await admin.doc('sharedDocs/f1/taskNotes/t1').set({ text: 'Only for teachers' });
  await admin.doc('sharedDocs/game').set({ kind: 'minigame', owner: 'dora', title: 'Food', members: { anna: { role: 'view', name: 'anna', kind: 'teacher' } }, memberIds: ['anna'] });
  await admin.doc('sharedDocs/hers').set({ kind: 'minigame', owner: 'dora', title: 'Not shared', members: {}, memberIds: [] });
  const roles = { anna: 'teacher', ben: 'teacher', cem: 'teacher', mia: 'learner' }, names = { anna: 'Anna', ben: 'Ben', cem: 'Cem', mia: 'Mia' };
  const chat = { kind: 'group', members: ['anna', 'ben', 'cem', 'mia'], roles, names, classId: 'c1', createdBy: 'anna', at, lastAt: at };
  await admin.doc('callLinks/linkcode1').set({ url: 'https://x/room', title: 'Staff', by: 'anna', byName: 'Anna', at, chatId: 'g1' });
  await admin.doc('chats/g1').set({ ...chat, call: { url: 'https://x/room', kind: 'video', by: 'anna', byName: 'Anna', at, ended: null, code: 'linkcode1' } });
  const call = { chatId: 'g1' }, anna = person('anna'), ben = person('ben'), cem = person('cem'), dora = person('dora'), mia = person('miaU', 'l_mia@learners.lesson-lit.firebaseapp.com'), nobody = env.unauthenticatedContext().firestore();
  const task = { title: 'Food', instructions: 'Play the game.', content: { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'm1', mini: { game: 'pairs', items: [] } } }] } };

  // Only the organiser teaches to begin with. Everybody else in the call, colleagues too, takes part.
  await no('permission-denied', () => api('ben', 'start', { call, fileId: 'f1' }), 'a colleague in the call starts');
  await no('unauthenticated', () => api(null, 'start', { call, fileId: 'f1' }), 'a visitor starts');
  await no('permission-denied', () => api('miaU', 'start', { call, fileId: 'f1' }), 'a learner starts');
  await no('permission-denied', () => api('dora', 'start', { call, fileId: 'f1' }), 'somebody outside the call starts');
  // …and only what they can open.
  await no('permission-denied', () => api('anna', 'start', { call, fileId: 'hers', task }), 'a file that isn’t shared with them');
  await no('failed-precondition', () => api('anna', 'start', { call: { chatId: 'none' }, fileId: 'f1' }), 'a call that isn’t on');
  await no('invalid-argument', () => api('anna', 'start', { call, task: { title: 'x', content: { type: 'doc', content: [] } } }), 'nothing in it');

  const one = await api('anna', 'start', { call, fileId: 'f1', kind: 'lesson' }), here = `classes/${one.classId}`, lesson = `${here}/items/${one.itemId}`, t1 = `${lesson}/tasks/${(await admin.collection(`${lesson}/tasks`).get()).docs[0].id}`;
  assert.equal((await rec('chat-g1')).on.classId, one.classId); assert.deepEqual(await rec('link-linkcode1'), await rec('chat-g1'));
  // Everybody in the call sees what is on; somebody with the link too. Nobody else, and nobody writes it.
  for (const db of [anna, ben, mia]) await assertSucceeds(get(db, 'callLessons/chat-g1'));
  await assertFails(get(dora, 'callLessons/chat-g1')); await assertFails(get(nobody, 'callLessons/chat-g1'));
  await assertSucceeds(get(nobody, 'callLessons/link-linkcode1')); await assertFails(getDocs(collection(anna, 'callLessons')));
  for (const db of [anna, ben, mia, nobody]) { await assertFails(change(db, 'callLessons/chat-g1', { teachers: { ben: { name: 'Ben' } } })); await assertFails(set(db, 'callLessons/chat-g2', { on: null })); await assertFails(deleteDoc(doc(db, 'callLessons/link-linkcode1'))); }

  // A colleague has no more than any learner: a seat of their own, and nothing of the teacher’s.
  const join = async (name) => { const seat = await api(null, 'join', { code: one.code, name }); return person(accounts.get(seat.email), seat.email); };
  const benSeat = await join('Ben');
  await assertSucceeds(get(benSeat, t1));
  for (const db of [benSeat, ben, mia]) for (const path of [`${t1}/private/key`, `${t1}/private/notes`, 'sharedDocs/f1', 'sharedDocs/f1/taskNotes/t1']) await assertFails(get(db, path));
  await assertSucceeds(get(anna, `${t1}/private/key`));
  await assertFails(set(ben, `${here}/live/state`, { teaching: true })); await assertFails(set(benSeat, `${here}/live/state`, { teaching: true }));

  // Nobody makes themselves, or anyone else, a teacher. Only the organiser does.
  for (const uid of ['ben', 'cem', 'miaU']) await no('permission-denied', () => api(uid, 'teacher', { call, uid: 'ben', on: true }), `${uid} makes a teacher`);
  await assertFails(change(ben, here, { 'coTeachers.ben': { role: 'co', name: 'Ben' } })); await assertFails(change(anna, here, { 'coTeachers.ben': { role: 'co', name: 'Ben' } }));
  await no('failed-precondition', () => api('anna', 'teacher', { call, uid: 'miaU', on: true }), 'a learner’s account');
  await no('failed-precondition', () => api('anna', 'teacher', { call, uid: 'unknown', on: true }), 'a visitor');
  await api('anna', 'teacher', { call, uid: 'ben', on: true });
  assert.equal(places.get(`classTeachers/${one.classId}/ben`), true);
  for (const path of [`${t1}/private/key`, `${t1}/private/notes`]) await assertSucceeds(get(ben, path));
  await assertSucceeds(set(ben, `${here}/live/state`, { teaching: true, itemId: one.itemId, teacherUid: 'ben' }));
  // It is for this call: the file stays closed, and so does everything else of the organiser’s.
  await assertFails(get(ben, 'sharedDocs/f1')); await assertFails(get(ben, 'classes/c1/live/state'));
  await no('permission-denied', () => api('ben', 'teacher', { call, uid: 'cem', on: true }), 'a made teacher makes another');
  await no('permission-denied', () => api('ben', 'teacher', { call, uid: 'anna', on: false }), 'a made teacher takes the organiser out');

  // A made teacher puts something else on: the first ends, and the organiser teaches there too.
  await admin.doc('sharedDocs/game').update({ 'members.ben': { role: 'view' }, memberIds: ['anna', 'ben'] });
  const two = await api('ben', 'start', { call, fileId: 'game', kind: 'minigame', task });
  assert.equal((await rec('chat-g1')).on.title, 'Food'); assert.ok((await admin.doc(here).get()).get('session.endedAt'));
  await assertFails(get(nobody, `classes/${two.classId}`)); await assertSucceeds(get(anna, `classes/${two.classId}`)); assert.equal(places.get(`classTeachers/${two.classId}`).anna, true);
  await no('not-found', () => api(null, 'join', { code: one.code, name: 'Late' }), 'the code of what was on before');
  const late = await api(null, 'join', { code: two.code, name: 'Late' }); assert.equal(late.itemId, two.itemId);

  // A learner again: what they were teaching ends, and nothing of it is theirs to open.
  assert.deepEqual(await api('anna', 'teacher', { call, uid: 'ben', on: false }), { ended: true });
  assert.equal((await rec('chat-g1')).on, null);
  await no('permission-denied', () => api('ben', 'start', { call, fileId: 'game', task }), 'no longer a teacher');
  const three = await api('anna', 'start', { call, fileId: 'f1' });
  await assertFails(get(ben, `classes/${three.classId}`)); await no('not-found', () => api('ben', 'end', { classId: three.classId }), 'ends the organiser’s');
  await api('anna', 'end', { classId: three.classId }); assert.equal((await rec('link-linkcode1')).on, null);

  // Who rang stays who rang while the call is on. Ending and turning down are open to everybody in it, and then somebody else can ring.
  const k = (await admin.doc('chats/g1').get()).get('call');
  await assertFails(change(ben, 'chats/g1', { 'call.by': 'ben' })); await assertFails(change(ben, 'chats/g1', { call: { ...k, by: 'ben', at: Date.now() } })); await assertFails(change(anna, 'chats/g1', { 'call.by': 'ben' }));
  await assertSucceeds(change(ben, 'chats/g1', { 'call.declined': ['ben'] }));
  const four = await api('anna', 'start', { call, fileId: 'f1' }); await api('anna', 'teacher', { call, uid: 'cem', on: true });
  await assertSucceeds(change(ben, 'chats/g1', { 'call.ended': Date.now() }));
  await assertSucceeds(change(ben, 'chats/g1', { call: { ...k, by: 'ben', byName: 'Ben', at: Date.now(), ended: null } }));
  // The next call starts again: its caller organises it, and nobody made before is a teacher in it.
  await no('permission-denied', () => api('anna', 'start', { call, fileId: 'f1' }), 'the last call’s organiser'); await no('permission-denied', () => api('cem', 'start', { call, fileId: 'f1' }), 'made in the last call');
  // The lesson of the call that has ended ends with it.
  assert.equal((await tidySessions(admin, Date.now() + CALL_CHECK_MS + 1000, { realtime, identities })).ended, 1); assert.ok((await admin.doc(`classes/${four.classId}`).get()).get('session.endedAt'));

  // A meeting: whose it is. Its guest link, made after something is on, shows it too.
  await admin.doc('sessions/m1').set({ kind: 'meeting', owner: 'ben', attendees: ['anna'], title: 'Planning', live: { url: 'https://x/m', by: 'anna', byName: 'Anna', at } });
  const meeting = { sessionId: 'm1' };
  await no('permission-denied', () => api('anna', 'start', { call: meeting, fileId: 'f1' }), 'started the room, but it isn’t her meeting');
  await api('ben', 'teacher', { call: meeting, uid: 'anna', on: true }); await api('anna', 'start', { call: meeting, fileId: 'f1' });
  await assertSucceeds(get(anna, 'callLessons/session-m1')); await assertFails(get(cem, 'callLessons/session-m1'));
  await admin.doc('callLinks/guestcode').set({ url: 'https://x/m', by: 'ben', at, sessionId: 'm1' }); await admin.doc('sessions/m1').update({ guest: 'guestcode' });
  await tidySessions(admin, Date.now() + CALL_CHECK_MS + 1000, { realtime, identities });
  assert.equal((await rec('link-guestcode')).on.title, 'Cities');
  // Only a call’s own link: another call’s is left alone.
  await admin.doc('callLinks/others').set({ url: 'https://x/o', by: 'dora', at }); await admin.doc('chats/g1').update({ 'call.code': 'others' });
  await api('ben', 'teacher', { call, uid: 'cem', on: true }); assert.equal(await rec('link-others'), undefined);
  // A call that is only a link: whoever made it.
  await no('permission-denied', () => api('anna', 'start', { call: { code: 'others' }, fileId: 'f1' }), 'somebody else’s link'); await api('dora', 'start', { call: { code: 'others' }, fileId: 'hers', task });
  await assertSucceeds(get(nobody, 'callLessons/link-others'));
  // A learner rings their teacher: the teacher organises it.
  await admin.doc('chats/d1').set({ ...chat, kind: 'dm', members: ['anna', 'mia'], createdBy: 'mia', call: { url: 'https://x/d', by: 'mia', at, ended: null } });
  await api('anna', 'start', { call: { chatId: 'd1' }, fileId: 'f1' }); await assertSucceeds(get(mia, 'callLessons/chat-d1')); await assertFails(get(ben, 'callLessons/chat-d1'));
  // The organiser has gone. It stays for ten minutes, and longer while another teacher of the call has it open; then it ends, and the call is a plain call.
  const d1 = await rec('chat-d1'), minute = 60e3, started = Date.now(), ended = async () => !!(await admin.doc(`classes/${d1.on.classId}`).get()).get('session.endedAt');
  await tidySessions(admin, started + 8 * minute, { realtime, identities }); assert.equal(await ended(), false);
  await admin.doc(`classes/${d1.on.classId}/live/state`).set({ teaching: true, updatedAt: new Date(started + 10 * minute) });
  await tidySessions(admin, started + 15 * minute, { realtime, identities }); assert.equal(await ended(), false);
  await tidySessions(admin, started + 25 * minute, { realtime, identities }); assert.equal(await ended(), true); assert.equal((await rec('chat-d1')).on, null);
  await tidySessions(admin, Date.now() + 3 * 864e5, { realtime, identities }); assert.equal((await admin.collection('callLessons').get()).size, 0);
  console.log('PASS Teaching in a call: who can start, who sees it, who makes a teacher, and what each of them can open');
} finally {
  await deleteApp(app); await env.cleanup();
}
