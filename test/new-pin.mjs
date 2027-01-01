// A new PIN for a learner who chose their own, against the real rules and a disposable Firestore: who may give one, and whose account is never touched.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { deleteField, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { giveNewPin } from '../functions/learners/new-pin.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore } = need('firebase-admin/firestore');
const projectId = 'demo-new-pin';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId }, 'new-pin'), db = getFirestore(app);
const put = (path, data) => db.doc(path).set(data), read = async path => (await db.doc(path).get()).data();
const NOW = Date.now(), DAY = 864e5, MAIL = id => `l_${id}@learners.lesson-lit.firebaseapp.com`;
let sets = [], accounts = {}, breaks = null;
const identities = {
  getUser: async uid => { if (!accounts[uid]) throw Object.assign(new Error('gone'), { code: 'auth/user-not-found' }); return accounts[uid]; },
  updateUser: async (uid, patch) => { if (breaks) throw breaks; sets.push([uid, patch.password]); },
};
const as = (uid, email = `${uid}@school.test`, token = {}) => ({ uid, token: { email, ...token } });
const give = (auth, data = {}, on = db) => giveNewPin(on, identities, auth, { classId: 'a', learnerId: 'L1', ...data }, NOW);
const reset = async () => {
  await env.clearFirestore(); sets = []; breaks = null;
  accounts = { u1: { uid: 'u1', email: MAIL('L1'), providerData: [{ providerId: 'password' }] }, u2: { uid: 'u2', email: MAIL('L2'), providerData: [{ providerId: 'password' }] } };
  for (const uid of ['teacher', 'co', 'viewer', 'cover', 'pastcover', 'stranger', 'boss', 'otherboss', 'paused']) await put(`users/${uid}`, { role: 'teacher' });
  await put('accounts/paused', { suspended: true });
  await put('orgs/school', { name: 'School', adminEmails: ['boss@school.test'], teachers: {} }); await put('orgs/other', { name: 'Other', adminEmails: ['otherboss@school.test'], teachers: {} });
  await put('classes/a', { name: 'B1 Evening', teacherId: 'teacher', status: 'active', classCode: 'AAA-111', org: 'school', learnerCount: 2,
    coTeachers: { co: { role: 'co' }, viewer: { role: 'viewer' }, paused: { role: 'co' } },
    coverTeachers: { cover: { name: 'Ada', from: NOW - DAY, until: NOW + DAY }, pastcover: { name: 'Sam', from: NOW - 9 * DAY, until: NOW - 3 * DAY } } });
  await put('classes/b', { name: 'Other class', teacherId: 'stranger', status: 'active', classCode: 'BBB-222' });
  for (const [id, uid, displayName] of [['L1', 'u1', 'Mia Chan'], ['L2', 'u2', 'Leo Wong']]) {
    await put(`classes/a/learners/${id}`, { displayName, authUid: uid }); await put(`classes/a/members/${uid}`, { learnerId: id, displayName }); await put(`users/${uid}`, { role: 'learner', classId: 'a', learnerId: id, displayName });
  }
  await put('classes/a/secrets/L1', { own: true, kind: 'password', at: 5 }); await put('classes/a/secrets/L2', { pin: '1234' });
};
const refused = async (run, code, words) => {
  const was = JSON.stringify([await read('classes/a/secrets/L1'), await read('users/u1')]); sets = [];
  await assert.rejects(run, e => { assert.equal(e.code, code, e.message); if (words) assert.match(e.message, words); return true; });
  assert.equal(JSON.stringify([await read('classes/a/secrets/L1'), await read('users/u1')]), was); assert.deepEqual(sets, [], 'a sign-in was changed');
};
try {
  // Those who can give a new PIN today: the class's teacher, a co-teacher and an admin of its organisation.
  for (const who of [as('teacher'), as('co'), as('boss', 'Boss@School.test')]) {
    await reset(); const { pin, ...more } = await give(who); assert.match(pin, /^\d{4}$/); assert.deepEqual(more, {}, 'nothing else is told');
    assert.deepEqual(await read('classes/a/secrets/L1'), { pin }); assert.deepEqual(sets, [['u1', `AAA-111#${pin}`]]); assert.equal((await read('users/u1')).newPin, NOW, 'the learner is not told');
    assert.deepEqual([(await read('classes/a/secrets/L2')).pin, (await read('users/u2')).newPin], ['1234', undefined], 'another learner changed');
  }
  // Nobody else: other teachers, one who may only look, cover teachers in their days and after, learners, other schools' admins, a preview, a paused account, nobody.
  await reset();
  for (const uid of ['stranger', 'viewer', 'cover', 'pastcover', 'otherboss']) await refused(() => give(as(uid)), 'permission-denied', /own teachers/);
  await refused(() => give(as('u1', MAIL('L1'))), 'permission-denied'); await refused(() => give(as('u2', MAIL('L2'))), 'permission-denied');
  await refused(() => give(as('teacher', 'teacher@school.test', { proxyBy: 'x' })), 'permission-denied'); await refused(() => give(as('paused')), 'permission-denied', /suspended/); await refused(() => give(null), 'unauthenticated');
  await refused(() => give(as('teacher'), { classId: 'nowhere' }), 'permission-denied'); await refused(() => give(as('teacher'), { learnerId: 'nobody' }), 'not-found'); await refused(() => give(as('teacher'), { learnerId: 'a/b' }), 'invalid-argument');
  // A teacher of another class can't reach the learner through a class of their own.
  await put('classes/b/learners/L1', { displayName: 'Mia Chan', authUid: 'u1' }); await refused(() => give(as('stranger'), { classId: 'b' }), 'failed-precondition', /someone else/);

  // An account that is signed in to in another way, or a teacher's, is never changed.
  accounts.u1 = { ...accounts.u1, providerData: [{ providerId: 'password' }, { providerId: 'google.com' }] }; await refused(() => give(as('teacher')), 'failed-precondition', /Mia signs in with an account of their own/);
  accounts.u1 = { ...accounts.u1, email: 'mia@mail.test', providerData: [{ providerId: 'password' }] }; await refused(() => give(as('teacher')), 'failed-precondition', /account of their own/);
  await reset(); await put('classes/a/learners/L1', { displayName: 'Mia Chan', authUid: 'u1', teacherUid: 'stranger' }); await refused(() => give(as('teacher')), 'failed-precondition', /account of their own/);
  await reset(); await put('classes/a/learners/L1', { displayName: 'Mia Chan', authUid: 'stranger' }); accounts.stranger = { uid: 'stranger', email: 'stranger@school.test' }; await refused(() => give(as('teacher')), 'failed-precondition', /someone else/);
  for (const more of [{ status: 'deleted' }, { status: 'session' }]) { await reset(); await db.doc('classes/a').update(more); await refused(() => give(as('teacher')), 'failed-precondition', /closed/); }

  // The sign-in can't be changed: nothing changes. Changed but not written: the new PIN is kept, so the learner isn't locked out.
  await reset(); breaks = new Error('no answer'); await refused(() => give(as('teacher')), undefined); breaks = null;
  const flaky = { doc: p => db.doc(p), runTransaction: f => db.runTransaction(async tx => { await f(tx); throw new Error('lost'); }, { maxAttempts: 1 }) };
  const kept = await give(as('teacher'), {}, flaky); assert.deepEqual(await read('classes/a/secrets/L1'), { pin: kept.pin }); assert.deepEqual(sets.at(-1), ['u1', `AAA-111#${kept.pin}`]);

  // The rules: the line is the learner's to read and take away. No teacher can write it, and a cover teacher still sees no PIN.
  await reset(); await give(as('teacher')); const at = (uid, email) => env.authenticatedContext(uid, { email }).firestore();
  const mia = at('u1', MAIL('L1')); assert.equal((await getDoc(doc(mia, 'users/u1'))).data().newPin, NOW); await assertFails(getDoc(doc(mia, 'classes/a/secrets/L1')));
  await assertFails(updateDoc(doc(at('teacher', 'teacher@school.test'), 'users/u1'), { newPin: deleteField() })); await assertFails(updateDoc(doc(at('u2', MAIL('L2')), 'users/u1'), { newPin: 1 }));
  for (const uid of ['cover', 'pastcover', 'stranger']) { await assertFails(getDoc(doc(at(uid, `${uid}@school.test`), 'classes/a/secrets/L1'))); await assertFails(setDoc(doc(at(uid, `${uid}@school.test`), 'classes/a/secrets/L1'), { pin: '1111' })); }
  await assertSucceeds(setDoc(doc(mia, 'classes/a/secrets/L1'), { own: true, kind: 'pin', at: NOW })); await assertSucceeds(updateDoc(doc(mia, 'users/u1'), { newPin: deleteField() }));
  console.log('New PIN: who may give one, whose account is never touched, and the learner is told. All passed.');
} finally { await env.cleanup(); await deleteApp(app); }
