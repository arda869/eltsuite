// Recording an online lesson: nothing starts while it is off, only the class's teachers can start,
// stop, share and delete, and learners see a recording only once it is shared. The server's own
// checks (functions/learning/recording-core.js) and the database rules, with a stand-in for Daily.
// npx firebase-tools emulators:exec --only firestore --config firebase.recordings.json --project demo-recordings 'node test/lesson-recording.mjs'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8131') throw Error('Use the disposable emulator on port 8131.');
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { RECORDING_DAYS } = await import('../functions/learning/recording-days.js');
const { DAY, recordingAction, recordingAllowed, tidyRecordings } = await import('../functions/learning/recording-core.js');

const projectId = 'demo-recordings';
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId });
const db = getFirestore(app);
let n = 0;
const ok = (what) => (n++, console.log('PASS', what));

// Daily, pretending: what it was asked, and the files it has.
let calls = [], files = [], failStart = false;
const api = async (path, body, method = body ? 'POST' : 'GET') => {
  calls.push(`${method} ${path}`);
  if (path.endsWith('/recordings/start')) {
    if (failStart) return { ok: false, status: 500, j: {} };
    files.push({ id: 'file-' + body.instanceId, start_ts: Math.floor(Date.now() / 1000), status: 'in-progress', duration: 0 });
    return { ok: true, status: 200, j: {} }; // no id in the answer: it is found by its time
  }
  if (method === 'DELETE') { files = files.filter((f) => !path.endsWith(f.id)); return { ok: true, status: 200, j: {} }; }
  if (path.startsWith('/recordings?')) return { ok: true, status: 200, j: { data: files } };
  if (path.includes('/access-link')) return { ok: true, status: 200, j: { download_link: 'https://files.example/' + path.split('/')[2] } };
  const f = files.find((x) => path === '/recordings/' + x.id);
  return f ? { ok: true, status: 200, j: f } : { ok: true, status: 200, j: {} };
};
const act = (uid, data, a = api) => recordingAction({ db, api: a, uid, data: { classId: 'c1', ...data } });
const refused = (p, code) => assert.rejects(p, (e) => e.code === code || assert.fail(`${e.code}: ${e.message}`));
const started = () => calls.filter((c) => c.includes('/recordings/start')).length;
const beat = (patch = {}) => db.doc('classes/c1/live/state').set({ teaching: true, itemId: 'online', updatedAt: Timestamp.now(), ...patch });

try {
  await env.clearFirestore();
  await Promise.all([
    db.doc('users/t').set({ role: 'teacher', displayName: 'Ana Reyes' }),
    db.doc('users/co').set({ role: 'teacher', displayName: 'Kim' }),
    db.doc('users/other').set({ role: 'teacher' }),
    db.doc('users/mia').set({ role: 'learner', learnerId: 'L1' }),
    db.doc('users/out').set({ role: 'learner', learnerId: 'L9' }),
    db.doc('accounts/t').set({ org: 'school' }),
    db.doc('orgs/school').set({ name: 'School', adminEmails: ['head@example.com'], teachers: {}, policy: {} }),
    db.doc('classes/c1').set({ teacherId: 't', teacherName: 'Ana Reyes', coTeachers: { co: { role: 'co', name: 'Kim' } }, video: { url: 'https://x.daily.co/c-c1', room: 'c-c1' } }),
    db.doc('classes/c1/members/mia').set({ learnerId: 'L1' }),
    db.doc('classes/c1/items/online').set({ type: 'lesson', title: 'Making plans' }),
    db.doc('classes/c1/items/room').set({ type: 'lesson', mode: 'devices', title: 'In the room' }),
  ]);
  await beat();
  const client = (uid, token) => env.authenticatedContext(uid, token).firestore();
  const teacher = client('t'), mia = client('mia'), out = client('out'), other = client('other');

  // ---- off means off, on the server
  await refused(act('t', { action: 'start', id: 'r1' }), 'permission-denied');
  ok('Nothing starts before a super admin turns recording on');
  await db.doc('orgs/school').set({ policy: { recordLessons: true } }, { merge: true });
  await refused(act('t', { action: 'start', id: 'r1' }), 'permission-denied');
  ok('An organisation’s own rule can’t turn it on by itself');
  await db.doc('admin/recording').set({ on: true });
  await db.doc('orgs/school').set({ policy: { recordLessons: false } }, { merge: true });
  await refused(act('t', { action: 'start', id: 'r1' }), 'permission-denied');
  ok('Off by default in an organisation, once recording is on');
  await refused(act('co', { action: 'start', id: 'r1' }), 'permission-denied');
  ok('Off for a teacher with no organisation');
  assert.equal(recordingAllowed({ admin: { on: true, solo: true }, account: {}, org: null }), true);
  assert.equal(recordingAllowed({ admin: { on: false, solo: true }, account: {}, org: null }), false);
  assert.equal(recordingAllowed({ admin: { on: true, solo: true }, account: { org: 'school' }, org: { policy: {} } }), false);
  assert.equal(started(), 0);
  assert.equal(calls.length, 0);
  assert.equal((await db.collection('lessonRecordings').get()).size, 0);
  assert.equal((await db.doc('classes/c1/live/recording').get()).exists, false);
  ok('While it was off Daily was never asked anything, and nothing was written');
  await assertFails(setDoc(doc(teacher, 'admin/recording'), { on: true }));
  await assertFails(setDoc(doc(client('head', { email: 'head@example.com', email_verified: true }), 'admin/recording'), { on: true }));
  await assertSucceeds(setDoc(doc(client('boss', { email: 'ardanurioglu@gmail.com', email_verified: true }), 'admin/recording'), { on: true }, { merge: true }));
  ok('Only a super admin can turn it on');

  // ---- who, and which lessons
  await db.doc('orgs/school').set({ policy: { recordLessons: true } }, { merge: true });
  await refused(act('mia', { action: 'start', id: 'r1' }), 'permission-denied');
  await refused(act('other', { action: 'start', id: 'r1' }), 'permission-denied');
  await refused(act(null, { action: 'start', id: 'r1' }), 'unauthenticated');
  ok('Learners and other teachers can’t record a class');
  await beat({ itemId: 'room' });
  await refused(act('t', { action: 'start', id: 'r1' }), 'failed-precondition');
  await beat({ teaching: false });
  await refused(act('t', { action: 'start', id: 'r1' }), 'failed-precondition');
  await beat({ updatedAt: Timestamp.fromMillis(Date.now() - 20 * 60000) });
  await refused(act('t', { action: 'start', id: 'r1' }), 'failed-precondition');
  ok('Only an online lesson being taught now can be recorded');
  await beat();
  await db.doc('orgs/school').set({ limits: { callMinutes: 100 }, usage: { callMinutes: 100 } }, { merge: true });
  await refused(act('t', { action: 'start', id: 'r1' }), 'resource-exhausted');
  ok('Not past the organisation’s call minutes');
  await db.doc('orgs/school').set({ usage: { callMinutes: 10 } }, { merge: true });
  await refused(act('t', { action: 'start', id: 'r1' }, null), 'failed-precondition');
  assert.equal(started(), 0);
  ok('Without Daily’s key it says so and starts nothing');

  // ---- a start that fails takes the notice down
  failStart = true;
  await refused(act('t', { action: 'start', id: 'r0' }), 'unavailable');
  failStart = false;
  assert.equal((await db.doc('classes/c1/live/recording').get()).data().on, false);
  assert.equal((await db.doc('lessonRecordings/r0').get()).data().status, 'failed');
  ok('A start that fails takes the notice down and stops anything that did start');

  // ---- start, tell everyone, stop
  calls = [];
  await act('t', { action: 'start', id: 'r1' });
  assert.deepEqual(calls, ['POST /rooms/c-c1', 'POST /rooms/c-c1/recordings/start']);
  assert.equal((await getDoc(doc(mia, 'classes/c1/live/recording'))).data().on, true);
  ok('It records the class’s main room, and learners’ screens are told');
  const again = await act('co', { action: 'start', id: 'r2' }).catch((e) => e);
  assert.equal(again.code, 'permission-denied'); // Kim has no organisation, and no solo switch
  await db.doc('admin/recording').set({ solo: true }, { merge: true });
  assert.equal((await act('co', { action: 'start', id: 'r2' })).id, 'r1');
  assert.equal(calls.filter((c) => c.includes('start')).length, 1);
  ok('One lesson has one recording at a time');
  await assertFails(setDoc(doc(teacher, 'classes/c1/live/recording'), { on: false }));
  await assertFails(deleteDoc(doc(teacher, 'classes/c1/live/recording')));
  await assertSucceeds(setDoc(doc(teacher, 'classes/c1/live/state'), { sync: true }, { merge: true }));
  ok('Nobody can take the notice down from a browser');
  await refused(act('mia', { action: 'stop', id: 'r1' }), 'permission-denied');
  await act('t', { action: 'stop', id: 'r1' });
  assert.equal((await db.doc('classes/c1/live/recording').get()).data().on, false);
  assert.equal((await db.doc('lessonRecordings/r1').get()).data().status, 'processing');
  ok('The teacher stops it, and the notice comes down');

  // ---- ready, watching and sharing
  await refused(act('t', { action: 'link', id: 'r1' }), 'failed-precondition');
  files = files.map((f) => ({ ...f, status: 'finished', duration: 1810 }));
  await act('t', { action: 'check' });
  let rec = (await db.doc('lessonRecordings/r1').get()).data();
  assert.equal(rec.status, 'ready');
  assert.equal(rec.seconds, 1810);
  assert.equal(rec.shared, false);
  assert.equal(rec.expiresAt - rec.startedAt, RECORDING_DAYS * DAY);
  assert.match((await act('t', { action: 'link', id: 'r1' })).url, /^https:/);
  await refused(act('mia', { action: 'link', id: 'r1' }), 'permission-denied');
  await assertFails(getDoc(doc(mia, 'lessonRecordings/r1')));
  await assertFails(getDocs(query(collection(mia, 'lessonRecordings'), where('classId', '==', 'c1'))));
  assert.equal((await getDocs(query(collection(mia, 'lessonRecordings'), where('classId', '==', 'c1'), where('shared', '==', true)))).size, 0);
  ok('A learner can’t see, list or open a recording that isn’t shared');
  await assertSucceeds(getDocs(query(collection(teacher, 'lessonRecordings'), where('classId', '==', 'c1'))));
  await assertFails(getDocs(query(collection(other, 'lessonRecordings'), where('classId', '==', 'c1'))));
  await assertFails(getDocs(collection(teacher, 'lessonRecordings')));
  await assertFails(updateDoc(doc(mia, 'lessonRecordings/r1'), { shared: true }));
  await assertFails(updateDoc(doc(other, 'lessonRecordings/r1'), { shared: true }));
  await assertFails(updateDoc(doc(teacher, 'lessonRecordings/r1'), { shared: 'yes' }));
  await assertFails(updateDoc(doc(teacher, 'lessonRecordings/r1'), { expiresAt: Date.now() + 900 * DAY }));
  await assertFails(updateDoc(doc(teacher, 'lessonRecordings/r1'), { shared: true, classId: 'c2' }));
  await assertFails(deleteDoc(doc(teacher, 'lessonRecordings/r1')));
  await assertFails(setDoc(doc(teacher, 'lessonRecordings/made-up'), { classId: 'c1', shared: true, status: 'ready' }));
  await assertFails(getDoc(doc(teacher, 'recordingUse/r1')));
  ok('A teacher can only share a recording: its date, its class and its deletion are the server’s');
  await assertSucceeds(updateDoc(doc(teacher, 'lessonRecordings/r1'), { shared: true }));
  assert.equal((await getDocs(query(collection(mia, 'lessonRecordings'), where('classId', '==', 'c1'), where('shared', '==', true)))).size, 1);
  assert.match((await act('mia', { action: 'link', id: 'r1' })).url, /^https:/);
  await assertFails(getDoc(doc(out, 'lessonRecordings/r1')));
  await refused(act('out', { action: 'link', id: 'r1' }), 'permission-denied');
  await assertSucceeds(updateDoc(doc(teacher, 'lessonRecordings/r1'), { shared: false }));
  await refused(act('mia', { action: 'link', id: 'r1' }), 'permission-denied');
  ok('Once shared, the class can watch it, and only while it is shared');

  // ---- the scheduled job
  const month = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1);
  let tidy = await tidyRecordings({ db, api, monthStart: month });
  assert.equal(Math.round(tidy.seconds.get('school')), 1810);
  ok('Recorded minutes are counted for the organisation');
  files = [];
  await act('t', { action: 'start', id: 'r3' });
  await beat({ teaching: false });
  tidy = await tidyRecordings({ db, api, monthStart: month });
  assert.equal(tidy.stopped, 1);
  assert.equal((await db.doc('classes/c1/live/recording').get()).data().on, false);
  ok('A recording left running stops once its lesson has ended');
  await db.doc('lessonRecordings/r1').set({ expiresAt: Date.now() - 1 }, { merge: true });
  calls = [];
  tidy = await tidyRecordings({ db, api, monthStart: month });
  assert.equal(tidy.deleted, 1);
  assert.ok(calls.includes('DELETE /recordings/file-r1'));
  assert.equal((await db.doc('lessonRecordings/r1').get()).exists, false);
  assert.ok(tidy.seconds.get('school') >= 1810);
  ok('Past its date, the file on Daily and the record are both deleted, and its minutes stay counted');
  await refused(act('t', { action: 'link', id: 'r1' }), 'not-found');
  await refused(act('mia', { action: 'delete', id: 'r3' }), 'permission-denied');
  await act('t', { action: 'delete', id: 'r3' });
  assert.ok(calls.some((c) => c === 'DELETE /recordings/file-r3'));
  ok('The teacher can delete one sooner; a learner can’t');
  const broken = async (path, body, method) => (method === 'DELETE' ? { ok: false, status: 500, j: {} } : api(path, body, method));
  await db.doc('lessonRecordings/r5').set({ classId: 'c1', status: 'ready', dailyId: 'file-r5', by: 't', room: 'c-c1', startedAt: 1, expiresAt: Date.now() + DAY, shared: false });
  await refused(act('t', { action: 'delete', id: 'r5' }, broken), 'unavailable');
  assert.equal((await db.doc('lessonRecordings/r5').get()).exists, true);
  ok('If Daily can’t delete the file, the record stays so it is tried again');
  await db.doc('classes/c1').delete();
  await tidyRecordings({ db, api, monthStart: month });
  assert.equal((await db.doc('lessonRecordings/r5').get()).exists, false);
  ok('A deleted class takes its recordings with it');
  console.log(`${n} recording checks passed.`);
} finally {
  await deleteApp(app);
  await env.cleanup();
}
