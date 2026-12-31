// A cover teacher (functions/learning/covers.js) before, during and after their days, against the real rules with
// disposable Firestore and Realtime Database emulators. Where the days end by themselves, no job runs before the checks.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { get, onValue, ref, set } from 'firebase/database';
import { coversDue, coverTeacherService, endCoversOf, settle } from '../functions/learning/covers.js';
import { organisationTeacherService } from '../functions/orgs/leave-core.js';
import { syncClassAccess } from '../functions/learning/class-access.js';
import { openNotebook, syncNotebookAccess } from '../functions/collab/notebook.js';
import { refreshClassDocumentAccess } from '../functions/collab/access.js';
import { databaseStore } from '../functions/collab/suggest.js';
import { closeRoomTo } from '../functions/learning/class-room.js';
import { reserveCallRoom } from '../functions/learning/call-rooms.js';
import { startChatFor } from '../functions/messaging/start.js';
import { openClassChatsFor } from '../functions/messaging/class-chat.js';
import { sendReportFor } from '../functions/safety/reports.js';
import { dayIn, nextDay, startOfDay } from '../functions/learning/cover-rules.js';

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw Error('Disposable Firestore and Realtime Database emulators are required.');
const need = createRequire(new URL('../functions/index.js', import.meta.url));
const { initializeApp, deleteApp } = need('firebase-admin/app');
const { getFirestore, Timestamp } = need('firebase-admin/firestore');
const { getDatabase } = need('firebase-admin/database');
const projectId = 'demo-cover-teacher', [host, port] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(':');
const env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') }, database: { rules: readFileSync('database.rules.json', 'utf8'), host, port: Number(port) } });
const app = initializeApp({ projectId, databaseURL: `http://${host}:${port}?ns=${projectId}` }, 'cover'), db = getFirestore(app), rtdb = getDatabase(app);
const mail = (uid) => (uid.startsWith('u-') ? `${uid}@learners.lesson-lit.firebaseapp.com` : `${uid}@example.com`), tok = (uid, more = {}) => ({ uid, token: { email: mail(uid), email_verified: true, ...more } });
const as = (uid) => env.authenticatedContext(uid, { email: mail(uid), email_verified: true }).firestore(), live = (uid) => env.authenticatedContext(uid, { email: mail(uid), email_verified: true }).database();
const put = (path, data) => db.doc(path).set(data), read = async (path) => (await db.doc(path).get()).data(), val = async (path) => (await rtdb.ref(path).get()).val();
const says = (code, words) => (e) => { assert.equal(e.code, code, e.message); if (words) assert.match(e.message, words); return true; };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const api = async (path, body) => ({ ok: true, status: 200, j: path === '/rooms' ? { url: `https://video.test/${body.name}` } : {} });
const at = () => ({ db, rtdb, tools: {
  access: async (id) => { await syncClassAccess(db, rtdb, id); await syncNotebookAccess(db, rtdb, id, Date.now()); await refreshClassDocumentAccess(db, rtdb, id, Date.now()); },
  call: async ({ classId, name }) => closeRoomTo({ db, api, classId, name }),
} });
const today = dayIn('Europe/Istanbul'), day = (n) => { let d = today; for (let i = 0; i < n; i++) d = nextDay(d); return d; }, yesterday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
const ask = (who, data, more) => coverTeacherService(at(), tok(who, more), { classId: 'eve', uid: 'ana', zone: 'Asia/Tokyo', ...data });
const add = (first = today, last = day(3), more = {}) => ask('ben', { action: 'set', first, last, ...more });
const DM = 'dm_ana_mia';
const dm = (cover) => ({ members: ['ana', 'mia'], names: { ana: 'Ana', mia: 'Mia' }, roles: { ana: 'teacher', mia: 'learner' }, kind: 'dm', classId: 'eve', createdBy: 'ana', at: Date.now(), lastAt: Date.now(), seen: {}, ...(cover ? { cover: { ana: cover } } : {}) });
const message = (by) => ({ by, name: by, role: 'teacher', at: Date.now(), text: 'Hello', content: null, key: {}, blocks: 0, mentions: [] });

async function start() {
  await env.clearFirestore(); await rtdb.ref().set(null);
  const teachers = Object.fromEntries(['ben', 'ana', 'cem', 'head', 'eye'].map((k) => [k, { name: k[0].toUpperCase() + k.slice(1), email: mail(k) }]));
  for (const uid of [...Object.keys(teachers), 'out']) { await put(`users/${uid}`, { role: 'teacher', displayName: uid }); await put(`accounts/${uid}`, { org: teachers[uid] ? 'hill' : null }); }
  await put('orgs/hill', { name: 'Hill School', adminEmails: [mail('head')], teachers });
  await put('zones/ben', { tz: 'Europe/Istanbul', at: 1 });
  await put('users/u-mia', { role: 'learner', learnerId: 'mia', classId: 'eve' });
  await put('classes/eve', { name: 'B1 Evening', teacherId: 'ben', teacherName: 'Ben', classCode: 'EVE-1', status: 'active', learnerCount: 1, cover: 'media:sea', org: 'hill', coTeachers: { cem: { role: 'co', name: 'Cem', email: mail('cem') }, eye: { role: 'viewer', name: 'Eye', email: mail('eye') } }, teacherIds: ['cem', 'eye'] });
  await put('classes/day', { name: 'B1 Day', teacherId: 'ben', teacherName: 'Ben', classCode: 'DAY-1', status: 'active', learnerCount: 0, org: 'hill', coTeachers: {}, teacherIds: [] });
  await put('classCodes/EVE-1', { classId: 'eve', teacherId: 'ben', roster: [] });
  await put('classes/eve/learners/mia', { displayName: 'Mia' }); await put('classes/eve/members/u-mia', { learnerId: 'mia', displayName: 'Mia' }); await put('classes/eve/secrets/mia', { pin: '1234' });
  await put('classes/eve/topics/t', { title: 'Topic', hidden: false });
  await put('classes/eve/items/one', { title: 'Lesson', hidden: false, topicId: 't', type: 'lesson' }); await put('classes/eve/items/one/private/plan', { text: 'Plan' });
  await put('classes/eve/items/one/tasks/k', { title: 'Task', hidden: false, locked: false }); await put('classes/eve/items/one/tasks/k/private/key', { key: {} });
  await put('classes/eve/answers/k_u-mia', { taskId: 'k', itemId: 'one', learnerUid: 'u-mia', learnerId: 'mia', checked: true });
  await put('classes/eve/collabs/docA', { scope: 'class', modes: ['edit'] });
  await put('lessonRecordings/r1', { classId: 'eve', shared: false, status: 'ready' }); await put('quizRuns/q1', { classId: 'eve', owner: 'ben' });
  await put('sessions/s1', { classId: 'eve', owner: 'ben', attendees: [], title: 'Lesson' });
  await rtdb.ref('collab/docA/u/x').set({ by: 'ben', u: 'a' }); await rtdb.ref('notebookPages/eve/p1/snap').set({ s: 'a' });
  await at().tools.access('eve'); await openClassChatsFor(db, tok('ben'), { classIds: ['eve'] });
  await put('chats/class_eve/msgs/m1', message('ben'));
}

/** Every place where a class's teachers have access, one by one. `open`: during the days. Nothing else changes between them. */
async function everywhere(open, dmId = null) {
  const ok = open ? assertSucceeds : assertFails, ana = as('ana'), on = live('ana'), c = (p) => doc(ana, `classes/eve${p}`);
  for (const p of ['', '/topics/t', '/items/one', '/items/one/private/plan', '/items/one/tasks/k', '/items/one/tasks/k/private/key', '/answers/k_u-mia', '/learners/mia', '/members/u-mia', '/live/state', '/collabs/docA', '/coverNotes/ana']) await ok(getDoc(c(p)));
  for (const p of ['topics', 'items', 'items/one/tasks', 'learners', 'answers', 'portfolio', 'attendance', 'threads', 'recaps', 'examRuns', 'feedback', 'notebook', 'nbPages', 'files', 'learningReports', 'feedbackChecks', 'annotations']) await ok(getDocs(collection(ana, `classes/eve/${p}`)));
  await ok(setDoc(c('/live/state'), { teaching: true, teacherUid: 'ana', itemId: 'one', updatedAt: serverTimestamp() }));
  await ok(setDoc(c('/items/new'), { title: 'Made by Ana', hidden: true, type: 'lesson' })); await ok(updateDoc(c('/items/one'), { title: 'Lesson 1' })); await ok(updateDoc(c('/items/one/tasks/k'), { title: 'Task 1' }));
  await ok(updateDoc(c('/answers/k_u-mia'), { marks: { q1: 1 }, corrections: { q1: 'Well done' } })); await ok(setDoc(c('/portfolio/x'), { by: 'ana', learnerUid: 'u-mia', text: 'Good' }));
  await ok(setDoc(c(`/privateNotes/n${Date.now()}`), { uid: 'ana', itemId: 'one', text: 'Mia was away', at: serverTimestamp() }));
  await ok(getDocs(query(collection(ana, 'classes/eve/privateNotes'), where('uid', '==', 'ana'), where('itemId', '==', 'one'))));
  await ok(getDoc(doc(ana, 'lessonRecordings/r1'))); await ok(getDoc(doc(ana, 'quizRuns/q1'))); await ok(getDoc(doc(ana, 'sessions/s1'))); await ok(getDocs(query(collection(ana, 'sessions'), where('classId', '==', 'eve'))));
  await ok(getDoc(doc(ana, 'chats/class_eve'))); await ok(getDocs(collection(ana, 'chats/class_eve/msgs'))); await ok(setDoc(doc(ana, `chats/class_eve/msgs/a${Date.now()}`), message('ana')));
  if (dmId) { await ok(getDoc(doc(ana, `chats/${dmId}`))); await ok(getDocs(collection(ana, `chats/${dmId}/msgs`))); }
  await ok(set(ref(on, 'sessions/eve/pointer'), { x: 1 })); await ok(set(ref(on, 'collabLocks/eve/docA'), true)); await ok(get(ref(on, 'copies/eve/k/c')));
  await ok(get(ref(on, 'collab/docA'))); await ok(set(ref(on, 'collab/docA/u/y'), { by: 'ana', u: 'b' })); await ok(set(ref(on, 'collab/docA/flags/shared'), true));
  await ok(get(ref(on, 'notebookFlags/eve'))); await ok(get(ref(on, 'notebookPages/eve/p1'))); await ok(set(ref(on, 'notebookPages/eve/p1/snap'), { s: 'b' }));
  // and the server's own checks
  assert.equal(await databaseStore(rtdb, db).may('docA', 'ana'), open);
  for (const run of [() => openNotebook(db, rtdb, { uid: 'ana' }, { classId: 'eve' }), () => syncClassAccess(db, rtdb, 'eve', 'ana')]) await (open ? run() : assert.rejects(run, says('permission-denied')));
  assert.equal(!!(await openClassChatsFor(db, tok('ana'), { classIds: ['eve'] })).chats.eve, open);
  await assert.rejects(reserveCallRoom(db, 'ana', 'breakout:eve:g1'), (e) => (e.code === 'permission-denied') === !open);
}
/** What a cover teacher can't do on their days either. */
async function never() {
  const ana = as('ana'), c = (p = '') => doc(ana, `classes/eve${p}`);
  await assertFails(deleteDoc(c())); await assertFails(updateDoc(c(), { name: 'Mine' })); await assertFails(updateDoc(c(), { lessonStyle: 'young' })); await assertFails(updateDoc(c(), { 'coverTeachers.ana.until': Date.now() + 9e11 }));
  await assertFails(updateDoc(c(), { 'coTeachers.ana': { role: 'co', name: 'Ana', email: mail('ana') } })); await assertFails(updateDoc(c(), { teacherId: 'ana' }));
  await assertFails(deleteDoc(c('/items/one'))); await assertFails(deleteDoc(c('/topics/t'))); await assertFails(updateDoc(c('/items/one'), { editors: { ana: { name: 'Ana' } } })); await assertFails(setDoc(c('/items/own'), { title: 'x', editors: { ana: { name: 'Ana' } } }));
  await assertFails(deleteDoc(c('/learners/mia'))); await assertFails(setDoc(c('/learners/new'), { displayName: 'New' })); await assertFails(getDoc(c('/secrets/mia'))); await assertFails(setDoc(c('/secrets/mia'), { pin: '0000' })); await assertFails(deleteDoc(c('/members/u-mia')));
  await assertFails(updateDoc(doc(ana, 'classCodes/EVE-1'), { roster: ['x'] })); await assertFails(setDoc(c('/coverNotes/ana'), { note: 'x' })); await assertFails(getDoc(doc(as('u-mia'), 'classes/eve/coverNotes/ana')));
}
/** The days as they are in the database, with their last moment in `ms`: a real clock, without waiting for midnight. */
async function endsIn(ms) {
  const until = Date.now() + ms;
  await db.doc('classes/eve').update({ 'coverTeachers.ana.until': until }); await db.doc('classCovers/eve_ana').update({ until, next: until }); await settle(at(), 'eve');
  return () => sleep(Math.max(0, until - Date.now()) + 60);
}

let n = 0;
const test = async (name, what) => { await start(); await what(); n += 1; console.log('ok', name); };
try {
  await test('days are counted on the class’s clock: midnight, and when the clocks change', async () => {
    assert.equal(startOfDay('2027-01-14', 'Europe/Istanbul'), Date.parse('2027-01-13T21:00:00Z')); assert.equal(startOfDay('2027-03-28', 'Europe/London'), Date.parse('2027-03-28T00:00:00Z'));
    assert.equal(startOfDay('2027-03-29', 'Europe/London'), Date.parse('2027-03-28T23:00:00Z')); assert.equal(startOfDay('2026-09-06', 'America/Santiago'), Date.parse('2026-09-06T04:00:00Z'), 'a day that starts at one');
    const r = await add(); assert.equal(r.zone, 'Europe/Istanbul', 'the class teacher’s'); assert.equal(r.until, startOfDay(day(4), 'Europe/Istanbul'));
    await db.doc('zones/ben').delete(); assert.equal((await add()).zone, 'Asia/Tokyo', 'the adder’s when the teacher has none');
    await db.doc('classes/eve').update({ messaging: { hours: { from: 1, to: 2, tz: 'Europe/Madrid' } } }); assert.equal((await add()).zone, 'Europe/Madrid', 'the class’s own first');
  });

  await test('who can add one, and who can be one', async () => {
    const set = { action: 'set', first: today, last: day(1) };
    for (const who of ['ana', 'cem', 'eye', 'out']) await assert.rejects(ask(who, set), says('permission-denied'));
    await assert.rejects(ask('u-mia', set), says('permission-denied')); await assert.rejects(ask('head', set, { proxyBy: 'x' }), says('permission-denied')); await assert.rejects(coverTeacherService(at(), null, set), says('unauthenticated'));
    await assert.rejects(ask('ben', { ...set, uid: 'out' }), says('failed-precondition', /organisation/)); await assert.rejects(ask('ben', { ...set, uid: 'cem' }), says('failed-precondition', /already teaches/)); await assert.rejects(ask('ben', { ...set, uid: 'ben' }), says('failed-precondition'));
    await assert.rejects(ask('ben', { ...set, uid: 'eye' }), says('failed-precondition', /look at/)); await assert.rejects(add(day(2), day(1)), says('failed-precondition', /before the first/)); await assert.rejects(add(yesterday, yesterday), says('failed-precondition', /passed/));
    await assert.rejects(add('2027-02-31', '2027-03-01'), says('invalid-argument')); await assert.rejects(add(today, '2099-01-01'), says('failed-precondition', /year/));
    await db.doc('accounts/ana').update({ suspended: true }); await assert.rejects(add(), says('failed-precondition', /paused/)); await db.doc('accounts/ana').update({ suspended: false });
    assert.equal((await read('classes/eve')).coverTeachers, undefined); await ask('head', set); assert.ok((await read('classes/eve')).coverTeachers.ana);
    // The class's own picture is kept in `cover`: a cover teacher never touches it, and its teacher still changes it.
    assert.equal((await read('classes/eve')).cover, 'media:sea'); await assertSucceeds(updateDoc(doc(as('ben'), 'classes/eve'), { cover: 'preset:waves' })); assert.ok((await read('classes/eve')).coverTeachers.ana);
    await assertSucceeds(setDoc(doc(as('ben'), 'classes/pic'), { name: 'New', teacherId: 'ben', status: 'active', cover: 'preset:waves' })); await db.doc('classes/pic').delete();
    // Nobody writes the days from a browser: not the class's teacher, a co-teacher, an admin or whoever makes a class.
    for (const who of ['ben', 'cem', 'head']) await assertFails(updateDoc(doc(as(who), 'classes/eve'), { 'coverTeachers.cem': { from: 0, until: 9e15 } }));
    await assertSucceeds(updateDoc(doc(as('ben'), 'classes/eve'), { name: 'B1 Evenings' })); await assertSucceeds(updateDoc(doc(as('cem'), 'classes/eve'), { name: 'B1 Evening' }));
    await assertFails(setDoc(doc(as('ben'), 'classes/new'), { name: 'New', teacherId: 'ben', status: 'active', coverTeachers: { ana: { from: 0, until: 9e15 } } })); await assertFails(setDoc(doc(as('ana'), 'classCovers/x'), { uid: 'ana' })); await assertFails(deleteDoc(doc(as('ana'), 'classCovers/eve_ana')));
  });

  await test('before, during and after: every place opens on the first day and closes at the last moment by itself', async () => {
    await everywhere(false);
    await add(day(1), day(3), { note: 'Mia needs more time.' });
    const mine = await getDocs(query(collection(as('ana'), 'classCovers'), where('uid', '==', 'ana'))); assert.deepEqual(mine.docs.map((d) => [d.data().className, d.data().first]), [['B1 Evening', day(1)]], 'they know it is coming');
    await everywhere(false); await assertFails(getDoc(doc(as('cem'), 'classCovers/eve_ana'))); await assert.rejects(ask('eye', { action: 'end' }), says('permission-denied'));
    // The first day comes. Only the days change; the job of that minute opens the live tools.
    const from = Date.now() - 1; await db.doc('classes/eve').update({ 'coverTeachers.ana.from': from }); await db.doc('classCovers/eve_ana').update({ from, next: from }); assert.equal(await coversDue(at()), 1);
    assert.equal((await read('classCovers/eve_ana')).state, 'on'); assert.equal(await coversDue(at()), 0, 'once');
    const until = (await read('classes/eve')).coverTeachers.ana.until;
    await assertFails(setDoc(doc(as('ana'), `chats/${DM}`), dm())); await assertFails(setDoc(doc(as('ana'), `chats/${DM}`), dm(until + 1))); await assertSucceeds(setDoc(doc(as('ana'), `chats/${DM}`), dm(until))); await put(`chats/${DM}/msgs/m1`, message('mia'));
    await everywhere(true, DM); await never();
    assert.equal((await getDoc(doc(as('ana'), 'classes/eve/coverNotes/ana'))).data().note, 'Mia needs more time.');
    // The other class of the same teacher stays closed, and a colleague who covers nothing has nothing.
    await assertFails(getDoc(doc(as('ana'), 'classes/day'))); await assertFails(getDoc(doc(as('out'), 'classes/eve')));
    const over = await endsIn(6000); await everywhere(true, DM);
    await over(); await everywhere(false, DM);
    assert.ok((await read('classes/eve')).coverTeachers.ana, 'and no job has run');
    // What the clock can't do, the job does within a minute.
    await db.doc('classes/eve/live/state').set({ teaching: true, teacherUid: 'ana', itemId: 'one', updatedAt: Timestamp.now() }); await put('sessions/s2', { classId: 'eve', owner: 'ana', attendees: [], title: 'Made by Ana' });
    await put('callLogs/c1', { classId: 'eve', kind: 'class', readers: ['ben', 'ana'] });
    await coversDue(at()); await everywhere(false, DM);
    const c = await read('classes/eve'); assert.deepEqual(c.coverTeachers, {}); assert.deepEqual(Object.keys(c.coTeachers).sort(), ['cem', 'eye']); assert.deepEqual(c.teacherIds, ['cem', 'eye']);
    assert.equal((await read('classes/eve/live/state')).teaching, false, 'the lesson they were teaching ends'); assert.equal((await read('sessions/s2')).owner, 'ben'); assert.deepEqual((await read('callLogs/c1')).readers, ['ben']); assert.equal(await read('classCovers/eve_ana'), undefined);
    // What they marked and wrote stays with the class, under their name.
    assert.deepEqual((await read('classes/eve/answers/k_u-mia')).marks, { q1: 1 }); assert.equal((await read('classes/eve/portfolio/x')).by, 'ana'); assert.equal((await read('classes/eve/items/new')).title, 'Made by Ana');
    assert.deepEqual((await read('chats/class_eve')).members.sort(), ['ben', 'cem', 'mia']); assert.equal((await read('chats/class_eve')).cover, undefined);
    const chat = await read(`chats/${DM}`); assert.deepEqual(chat.members, ['mia']); assert.deepEqual(chat.was, ['ana']); assert.equal(chat.shut.why, 'left'); assert.equal(chat.cover, undefined); assert.equal((await db.collection(`chats/${DM}/msgs`).get()).size, 1);
    await assertSucceeds(getDoc(doc(as('u-mia'), `chats/${DM}`))); await assertFails(updateDoc(doc(as('u-mia'), `chats/${DM}`), { lastAt: Date.now() }));
    assert.deepEqual((await getDocs(query(collection(as('ana'), 'chats'), where('members', 'array-contains', 'ana')))).size, 0);
    // The class's other teachers and its learner have lost nothing.
    for (const who of ['ben', 'cem', 'eye']) await assertSucceeds(getDocs(collection(as(who), 'classes/eve/learners')));
    await assertSucceeds(getDoc(doc(as('u-mia'), 'classes/eve/items/one'))); await assertSucceeds(set(ref(live('cem'), 'sessions/eve/pointer'), { x: 2 })); await assertSucceeds(get(ref(live('u-mia'), 'collab/docA')));
    // Back another week: into the same chat again.
    await add(); assert.deepEqual((await read(`chats/${DM}`)).members.sort(), ['ana', 'mia']); assert.equal((await read(`chats/${DM}`)).shut, undefined); await everywhere(true, DM);
  });

  await test('a page left open is cut when the days end', async () => {
    await add(); const cut = {};
    const watch = (name, on) => new Promise((ready) => on(ready, () => { cut[name] = true; }));
    await watch('class', (ok, no) => onSnapshot(doc(as('ana'), 'classes/eve'), ok, no)); await watch('pointer document', (ok, no) => onValue(ref(live('ana'), 'collab/docA'), ok, no)); await watch('notebook', (ok, no) => onValue(ref(live('ana'), 'notebookPages/eve/p1'), ok, no));
    const over = await endsIn(1500); await over(); await coversDue(at()); await sleep(800);
    console.log('   cut:', Object.keys(cut).join(', '));
    assert.ok(cut.class && cut['pointer document'] && cut.notebook);
  });

  await test('the days change, and it is ended now', async () => {
    await add(today, day(1)); await add(today, day(5)); assert.equal((await read('classes/eve')).coverTeachers.ana.last, day(5)); assert.equal(await val('classTeachers/eve/ana'), startOfDay(day(6), 'Europe/Istanbul')); await everywhere(true);
    await add(day(2), day(5)); assert.equal(await val('classTeachers/eve/ana'), null); assert.ok(!(await read('chats/class_eve')).members.includes('ana')); await everywhere(false);
    await add(today, day(5)); await everywhere(true); assert.deepEqual(await ask('head', { action: 'end' }), { ended: true }); await everywhere(false); assert.deepEqual(await ask('head', { action: 'end' }), { ended: false });
    const told = (await db.collection('reportNews').get()).docs.map((d) => [d.get('to'), d.get('what'), d.get('you')]).sort(); assert.deepEqual(told, [['ana', 'ended', true], ['ben', 'ended', false]]);
    assert.deepEqual((await db.collection('orgs/hill/log').get()).docs.map((d) => d.get('what')).sort(), ['Added a cover teacher', 'Changed a cover teacher’s days', 'Changed a cover teacher’s days', 'Changed a cover teacher’s days', 'Ended a cover']);
    await assertSucceeds(getDocs(query(collection(as('ana'), 'reportNews'), where('to', '==', 'ana')))); await assertSucceeds(deleteDoc(doc(as('ana'), 'reportNews/cover_eve_ana_ana')));
    await add(); await ask('ana', { action: 'end' }); assert.deepEqual((await read('classes/eve')).coverTeachers, {}, 'the cover teacher can stop too');
  });

  await test('a learner writes to the cover teacher on their days only, and reports go with them', async () => {
    const c = async (cover) => setDoc(doc(as('u-mia'), `chats/${DM}`), { ...dm(cover), createdBy: 'mia' });
    const own = { ...dm(), members: ['ben', 'mia'], names: { ben: 'Ben', mia: 'Mia' }, roles: { ben: 'teacher', mia: 'learner' }, createdBy: 'ben' };
    await assertFails(c()); await add(); await assertSucceeds(setDoc(doc(as('ben'), 'chats/dm_ben_mia'), own)); await assertFails(setDoc(doc(as('ben'), 'chats/dm_ben_mia2'), { ...own, cover: { mia: 1 } })); const until = (await read('classes/eve')).coverTeachers.ana.until; await assertFails(c()); await assertSucceeds(c(until));
    await sendReportFor(db, tok('u-mia'), { kind: 'person', key: 'mia', classId: 'eve', reason: 'other', note: '' }).catch(() => {});
    await put('reports/r', { org: null, suite: false, teachers: ['ben', 'ana'], readIn: 'eve' }); await assertSucceeds(getDoc(doc(as('ana'), 'reports/r')));
    const over = await endsIn(1500); await over(); await assertFails(getDoc(doc(as('ana'), 'reports/r'))); await coversDue(at()); assert.deepEqual((await read('reports/r')).teachers, ['ben']);
    await db.doc(`chats/${DM}`).delete(); await assertFails(c(until)); await assertFails(c());
  });

  await test('a group and a chat made by the server say the last moment too', async () => {
    await add(); const until = (await read('classes/eve')).coverTeachers.ana.until;
    const { id } = await startChatFor(db, tok('ana'), { people: [{ key: 'mia', name: 'Mia', classId: 'eve' }, { key: 'ben', name: 'Ben' }], title: 'Project' }); assert.deepEqual((await read(`chats/${id}`)).cover, { ana: until });
    const one = await startChatFor(db, tok('ana'), { people: [{ key: 'mia', name: 'Mia', classId: 'eve' }] }); assert.deepEqual((await read(`chats/${one.id}`)).cover, { ana: until });
    const over = await endsIn(1500); assert.ok((await read(`chats/${id}`)).cover.ana < until, 'the days changed, and so did the chats'); await over(); await assertFails(getDoc(doc(as('ana'), `chats/${id}`)));
    await assert.rejects(startChatFor(db, tok('ana'), { people: [{ key: 'mia', name: 'Mia', classId: 'eve' }, { key: 'ben', name: 'Ben' }], title: 'Again' }), says('permission-denied'));
    await coversDue(at()); assert.deepEqual((await read(`chats/${id}`)).members.sort(), ['ben', 'mia']); assert.equal((await read(`chats/${id}`)).shut, undefined, 'its other teacher goes on');
  });

  await test('leaving the organisation, a paused or deleted account and a deleted class end it at once', async () => {
    await add(); await organisationTeacherService(at(), tok('head'), { org: 'hill', action: 'leave', uid: 'ana', give: {} }); await everywhere(false); assert.deepEqual((await read('classes/eve')).coverTeachers, {});
    await start(); await add(); await db.doc('accounts/ana').update({ suspended: true }); await assertFails(getDoc(doc(as('ana'), 'classes/eve/learners/mia'))); await assertFails(updateDoc(doc(as('ana'), 'classes/eve/items/one'), { title: 'x' }));
    assert.equal(await endCoversOf(at(), { uid: 'ana' }), 1); await db.doc('accounts/ana').update({ suspended: false }); await everywhere(false);
    await add(); assert.equal(await endCoversOf(at(), { classId: 'eve' }), 1); await everywhere(false);
  });

  await test('somebody who becomes a co-teacher on their days stays one', async () => {
    await add(); await db.doc('classes/eve').update({ 'coTeachers.ana': { role: 'co', name: 'Ana', email: mail('ana') }, teacherIds: ['cem', 'eye', 'ana'] });
    await ask('ben', { action: 'end' }); await at().tools.access('eve'); assert.equal((await read('classes/eve')).coTeachers.ana.role, 'co'); assert.ok((await read('chats/class_eve')).members.includes('ana')); assert.equal(await val('classTeachers/eve/ana'), true);
    await assertSucceeds(deleteDoc(doc(as('ana'), 'classes/eve/items/one')));
  });
  console.log(`${n} checks of cover teachers passed.`);
} finally { await deleteApp(app); await env.cleanup(); }
process.exit(0);
