// Pictures from a teacher's phone to the import on their computer (functions/media/phone-pictures.js): who can open a
// session, what its code can do, what is refused, and that nothing stays. No notification is really sent.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { LASTS, MAX_BYTES, phonePictureService, phonesOf, tidyPhonePictureSessions } from '../functions/media/phone-pictures.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('A disposable Firestore emulator is required.');
const projectId = process.env.GCLOUD_PROJECT || 'demo-phone-pictures';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const deps = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = deps('firebase-admin/app');
const { getFirestore } = deps('firebase-admin/firestore');
const app = initializeApp({ projectId }, 'phone-pictures'), admin = getFirestore(app);

const page = readFileSync('test/fixtures/import-shapes.jpg').toString('base64');
const T = 1_800_000_000_000, auth = (uid, token = {}) => ({ uid, token });
let sent = [];
const send = async (m) => { sent.push(m); };
const ask = (who, data, now = T) => phonePictureService(admin, who && auth(who), data, { now, send });
const fails = (code, why, promise) => assert.rejects(promise, (e) => e?.code === code && (why === null || e?.details?.why === why));
const start = (who = 'ann', data = {}, now = T) => ask(who, { action: 'start', title: 'Present perfect', room: 2, ...data }, now);
const add = (code, key, now = T, picture = page) => ask(null, { action: 'add', code, key, picture }, now);

try {
  await env.clearFirestore();
  for (const uid of ['ann', 'ben', 'cat']) await admin.doc(`users/${uid}`).set({ role: 'teacher' });
  await admin.doc('accounts/cat').set({ suspended: true });
  await admin.doc('users/lee').set({ role: 'learner' });
  await admin.doc('pushTokens/phone').set({ token: 'phone', uid: 'ann', key: 'ann', device: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', origin: 'https://eltsuite.com' });
  await admin.doc('pushTokens/desk').set({ token: 'desk', uid: 'ann', key: 'ann', device: 'Mozilla/5.0 (Windows NT 10.0)', origin: 'https://eltsuite.com' });
  await admin.doc('pushTokens/bens').set({ token: 'bens', uid: 'ben', key: 'ben', device: 'Mozilla/5.0 (Windows NT 10.0)' });

  // Who can start: a signed-in teacher.
  await fails('unauthenticated', null, start(null));
  await fails('permission-denied', null, start('lee'));
  await fails('permission-denied', null, start('cat'));
  await fails('permission-denied', null, start('nobody'));
  await fails('permission-denied', null, phonePictureService(admin, auth('ann', { proxyBy: 'x' }), { action: 'start', room: 2 }, { now: T, send }));
  for (const room of [0, 7, 1.5, 'x', undefined]) await fails('invalid-argument', null, start('ann', { room }));
  await fails('invalid-argument', null, ask('ann', { action: 'read' }));
  assert.equal((await admin.collection('phonePictures').get()).size, 0, 'a refused request leaves nothing');

  // The notification goes to the teacher's phone, not their computer, and opens the camera.
  const a = await start();
  assert.equal(a.sent, true);
  assert.equal(a.lasts, LASTS);
  assert.deepEqual(sent.map((m) => m.token), ['phone']);
  assert.equal(sent[0].webpush.fcmOptions.link, `https://eltsuite.com/camera#${a.code}`);
  assert.equal(sent[0].data.title, 'Take a picture for your lesson');
  assert.equal((await start('ben')).sent, false, 'with no phone, the code is there');
  assert.equal(phonesOf([{ device: 'Android 15' }, { device: 'Macintosh' }, {}]).length, 1);
  const kept = await admin.doc(`phonePictures/${a.id}`).get();
  assert.ok(!JSON.stringify(kept.data()).includes(a.code) && !a.id.includes(a.code), 'only the code’s hash is kept');

  // What the code can do, without signing in.
  assert.deepEqual(await ask(null, { action: 'open', code: a.code }), { title: 'Present perfect', left: 2, sent: 0, lasts: LASTS });
  for (const code of ['', 'x', a.id, a.code.slice(0, 42), 'A'.repeat(43), null]) await fails('not-found', 'ended', ask(null, { action: 'open', code }));
  await fails('invalid-argument', 'picture', add(a.code, 'picture-1', T, Buffer.from('<svg>not a picture</svg>'.repeat(20)).toString('base64')));
  await fails('invalid-argument', 'picture', add(a.code, 'picture-1', T, page.slice(0, 4000)));
  await fails('invalid-argument', 'picture', add(a.code, 'picture-1', T, 'not base64!'));
  await fails('invalid-argument', 'picture', add(a.code, 'picture-1', T, { data: page }));
  await fails('invalid-argument', 'picture', add(a.code, '../x'));
  await fails('invalid-argument', 'large', add(a.code, 'picture-1', T, 'A'.repeat(MAX_BYTES * 2)));
  assert.deepEqual(await add(a.code, 'picture-1'), { left: 1 });
  assert.deepEqual(await add(a.code, 'picture-1'), { left: 1 }, 'the same picture sent again is one picture');
  // Two at the same moment, and room for one.
  const both = await Promise.allSettled([add(a.code, 'picture-2'), add(a.code, 'picture-3')]);
  assert.deepEqual(both.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(both.find((r) => r.status === 'rejected').reason.details.why, 'full');
  assert.equal((await admin.collection(`phonePictures/${a.id}/pictures`).get()).size, 2);

  // The browser: the owner reads their own, and nobody writes.
  const as = (uid) => env.authenticatedContext(uid).firestore(), out = env.unauthenticatedContext().firestore();
  const list = (db, uid) => getDocs(query(collection(db, `phonePictures/${a.id}/pictures`), where('uid', '==', uid)));
  await assertSucceeds(getDoc(doc(as('ann'), 'phonePictures', a.id)));
  assert.equal((await assertSucceeds(list(as('ann'), 'ann'))).size, 2);
  for (const db of [as('ben'), as('lee'), out]) {
    await assertFails(getDoc(doc(db, 'phonePictures', a.id)));
    await assertFails(list(db, 'ann'));
    await assertFails(getDocs(collection(db, 'phonePictures')));
  }
  for (const db of [as('ann'), as('ben'), as('lee'), out]) {
    await assertFails(updateDoc(doc(db, 'phonePictures', a.id), { room: 6 }));
    await assertFails(setDoc(doc(db, 'phonePictures', 'mine'), { uid: 'ann', keys: [] }));
    await assertFails(deleteDoc(doc(db, 'phonePictures', a.id)));
    await assertFails(setDoc(doc(db, `phonePictures/${a.id}/pictures/new`), { uid: 'ann', data: page }));
    await assertFails(deleteDoc(doc(db, `phonePictures/${a.id}/pictures/picture-1`)));
  }

  // Only the owner sends the notification again, collects or ends it.
  for (const who of ['ben', 'lee']) {
    await fails('not-found', 'ended', ask(who, { action: 'got', id: a.id, keys: ['picture-1'] }));
    await fails('not-found', 'ended', ask(who, { action: 'end', id: a.id }));
    await fails('not-found', 'ended', ask(who, { action: 'again', code: a.code }));
  }
  await fails('unauthenticated', null, ask(null, { action: 'end', id: a.id }));
  sent = [];
  for (let i = 0; i < 4; i++) assert.equal((await ask('ann', { action: 'again', code: a.code })).sent, true);
  await fails('resource-exhausted', 'sends', ask('ann', { action: 'again', code: a.code }));
  assert.equal(sent.length, 4);
  // The computer has a picture: our copy goes, and its place isn't used again.
  await ask('ann', { action: 'got', id: a.id, keys: ['picture-1', '../../users/ann'] });
  assert.equal((await admin.collection(`phonePictures/${a.id}/pictures`).get()).size, 1);
  await fails('resource-exhausted', 'full', add(a.code, 'picture-9'));

  // Done on the phone: the code stops.
  await ask(null, { action: 'done', code: a.code });
  for (const action of ['open', 'add', 'done']) await fails('not-found', 'ended', ask(null, { action, code: a.code, key: 'picture-9', picture: page }));
  // A new code ends the one before, with what was left in it.
  const b = await start();
  assert.equal((await admin.doc(`phonePictures/${a.id}`).get()).exists, false);
  assert.equal((await admin.collection(`phonePictures/${a.id}/pictures`).get()).size, 0);

  // Ten minutes, and no more.
  await add(b.code, 'picture-1', T + LASTS - 1);
  for (const action of ['open', 'add', 'done']) await fails('not-found', 'ended', ask(null, { action, code: b.code, key: 'picture-2', picture: page }, T + LASTS));
  await fails('not-found', 'ended', ask('ann', { action: 'again', code: b.code }, T + LASTS));
  // The clean-up takes what is over, and only that.
  const c = await start('ben', {}, T + LASTS);
  await tidyPhonePictureSessions(admin, T + LASTS);
  assert.deepEqual((await admin.collection('phonePictures').get()).docs.map((d) => d.id), [c.id]);
  assert.equal((await admin.collectionGroup('pictures').get()).size, 0, 'no picture is left behind');
  await ask('ben', { action: 'end', id: c.id });
  assert.equal((await admin.collection('phonePictures').get()).size, 0);

  // A notification that can't be sent doesn't stop the code.
  const quiet = await phonePictureService(admin, auth('ann'), { action: 'start', room: 1 }, { now: T, send: async () => { throw { code: 'messaging/server-unavailable' }; } });
  assert.equal(quiet.sent, false);
  assert.equal((await ask(null, { action: 'open', code: quiet.code })).left, 1);
  console.log('PASS: pictures from a phone go to their own import only.');
} finally { await env.cleanup(); await deleteApp(app); }
