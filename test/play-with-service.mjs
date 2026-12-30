// A teacher who plays an activity with one learner, through the real activity service and the real access rules, against the Firestore
// emulator: who may sit down, what each of the two can read, whose move counts as whose, and what is left when the teacher goes or a
// second learner comes. The rules of the seat itself: test/play-with-activities.test.mjs.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { build } from 'esbuild';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'; import { doc, getDoc, setDoc } from 'firebase/firestore';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const PROJECT = 'demo-play-with-service', require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
const { runCommunicativeActivity } = await import('../functions/communicative/service.js'), { teacherInCopy } = await import('../functions/communicative/partner.js');
const bundle = await build({ entryPoints: ['test/communicative-fixtures.ts'], bundle: true, write: false, format: 'esm', platform: 'node' }); const { communicativeFixture } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { host: '127.0.0.1', port: 8097, rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId: PROJECT }), db = getFirestore(app), who = (uid) => ({ uid, token: {} }), root = db.doc('classes/one'), base = { classId: 'one', itemId: 'lesson' };
let checks = 0, tree = {}; const check = (label) => { checks++; console.log('PASS', label); };
const read = async (path) => path.split('/').reduce((o, k) => o?.[k], tree) ?? null;
const run = (uid, data) => runCommunicativeActivity(db, who(uid), data, Date.now(), { teacherPlays: teacherInCopy(read) });
const runOf = (d) => root.collection('activities').doc(`${d.taskId}_${d.activityId}`), room = async (d) => (await runOf(d).collection('rooms').get()).docs[0]?.data(), view = async (d, uid) => (await runOf(d).collection('views').doc(uid).get()).data();
const act = async (d, uid, command, more = {}) => { const s = (await runOf(d).collection('rooms').get()).docs[0]; return run(uid, { ...d, op: 'command', roomId: s.id, expectedSeq: s.data().state.seq, command, ...more }); };
const play = async (d, uid, on) => run(uid, { ...d, op: 'playWith', on, roomId: (await runOf(d).collection('rooms').get()).docs[0].id });
const join = async (uid, name) => { await root.collection('members').doc(uid).set({ learnerId: 'l' + uid }); await root.collection('learners').doc('l' + uid).set({ authUid: uid, displayName: name }); };
async function task(id, kind) {
  const node = communicativeFixture(kind), ref = root.collection('items').doc('lesson').collection('tasks').doc(id);
  await ref.set({ kind: 'task', hidden: false, locked: false, restricted: false, interaction: 'class' }); await ref.collection('private').doc('activities').set({ nodes: { [node.attrs.id]: node } });
  const d = { ...base, taskId: id, activityId: node.attrs.id }; await run('teacher', { ...d, op: 'prepare' }); if ((await room(d)).state.phase === 'ready') await act(d, 'teacher', { type: 'start' }); return d;
}
try {
  await env.clearFirestore();
  for (const [uid, name] of [['teacher', 'Arda Kaya'], ['co', 'Ms Ann'], ['outsider', 'Nobody']]) await db.doc(`users/${uid}`).set({ role: 'teacher', displayName: name });
  await root.set({ teacherId: 'teacher', coTeachers: { co: { role: 'co' } } }); await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false });
  await join('mia', 'Mia');

  const d = await task('fish', 'goFish');
  await assert.rejects(() => play(d, 'mia', true)); await assert.rejects(() => play(d, 'outsider', true));
  assert.deepEqual(await play(d, 'teacher', true), { playing: true }); assert.equal((await play(d, 'co', true)).playing, false);
  let s = (await room(d)).state; assert.deepEqual(s.people.map((p) => [p.id, p.name, !!p.teacher]), [['mia', 'Mia', false], ['teacher', 'Arda Kaya', true]]);
  check('Only a teacher of the class sits down, by the name on their account, and one at a time');
  assert.deepEqual(Object.keys((await view(d, 'mia')).state.fish.hands), ['mia']); assert.deepEqual(Object.keys((await view(d, 'teacher')).state.fish.hands), ['teacher']);
  const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@learners.lesson-lit.firebaseapp.com` }).firestore(), at = `classes/one/activities/${d.taskId}_${d.activityId}`, roomId = (await runOf(d).collection('rooms').get()).docs[0].id;
  await assertSucceeds(getDoc(doc(as('mia'), `${at}/views/mia`))); await assertFails(getDoc(doc(as('mia'), `${at}/views/teacher`))); await assertFails(getDoc(doc(as('mia'), `${at}/rooms/${roomId}`))); await assertFails(setDoc(doc(as('mia'), `${at}/views/teacher`), { state: {} }));
  check('Each of the two is sent one hand, and the learner cannot open the teacher’s');
  const turn = s.fish.seats[s.fish.turn].id, waits = ['mia', 'teacher'].find((x) => x !== turn), ask = (from) => ({ type: 'fishAsk', to: s.fish.seats.find((x) => x.id !== from).id, card: s.fish.hands[s.fish.seats.find((x) => x.id !== from).id][0] });
  await assert.rejects(() => act(d, waits, ask(waits), waits === 'teacher' ? { asPlayer: true } : {}), /Wait for your turn/); await assert.rejects(() => act(d, 'co', { type: 'fishDeal' }, { asPlayer: true }));
  await assert.rejects(() => act(d, 'teacher', { type: 'fishDeal' }, { asPlayer: true })); await act(d, 'teacher', { type: 'fishDeal' });
  check('As a player the teacher waits for their turn and has no commands; as the teacher they still do');
  // The learner's page says that the teacher has gone. The server believes the teacher's presence, not the page.
  tree = { copies: { one: { fish: { who: { mia: 'g-one' }, c: { 'g-one': { p: { teacher: { n: 'Arda', plays: 1 } } } } } } } };
  assert.deepEqual(await play(d, 'mia', false), { playing: true }); assert.equal((await room(d)).state.people.length, 2);
  tree = {}; const hand = (await room(d)).state.fish.hands.mia; await play(d, 'mia', false); s = (await room(d)).state;
  assert.deepEqual(s.people.map((p) => p.id), ['mia']); assert.deepEqual(s.fish.hands.mia, hand); assert.equal(await view(d, 'teacher'), undefined); assert.ok(!JSON.stringify(await view(d, 'mia')).includes('"away"'));
  check('The learner goes on alone only when the teacher has really gone, with the same cards');

  // Every activity with a place for two: the words that wait on the server only (sealed) come back too.
  const { PARTNER_KINDS } = await import('../functions/communicative/engine.js');
  for (const kind of PARTNER_KINDS) {
    const k = await task('all-' + kind, kind); assert.equal((await play(k, 'teacher', true)).playing, true, kind); assert.equal((await view(k, 'teacher')).state.people.length, 2, kind); assert.ok(!JSON.stringify(await view(k, 'mia')).includes('"away"'), kind);
    await play(k, 'teacher', false); assert.deepEqual((await room(k)).state.people.map((p) => p.id), ['mia'], kind); await play(k, 'teacher', true); await act(k, 'teacher', { type: 'reset' }); await act(k, 'teacher', { type: 'end' }).catch(() => {});
  }
  check('Every activity for two: the teacher sits down, gets up and sits down again');

  const b = await task('board', 'board'); await play(b, 'teacher', true); await act(b, 'mia', { type: 'roll' }); const mia = (await room(b)).state.positions.mia; assert.ok(mia > 0);
  await join('leo', 'Leo'); await run('leo', { ...b, op: 'open' }); s = (await room(b)).state;
  assert.deepEqual(s.people.map((p) => p.id), ['mia', 'leo']); assert.equal(s.positions.mia, mia); assert.equal(await view(b, 'teacher'), undefined); await act(b, 'leo', { type: 'roll' });
  assert.equal((await play(b, 'teacher', true)).playing, false);
  check('A second learner takes the teacher’s place, and with two learners no teacher can play');

  const fast = await task('survey', 'survey'); assert.equal((await play(fast, 'teacher', true)).playing, false); check('Two learners in one room are left as they are');
  // Find a time together: the teacher is the partner of a learner who has none.
  const free = { A: ['0@14:00', '2@16:00', '3@14:00'], B: ['0@15:00', '2@16:00', '3@15:00'] }, grid = { id: 'cal1', title: 'Find a time', view: 'week', start: '', days: 5, weekday: 0, from: 14, to: 18, step: 60, mode: 'slots', shared: false, review: false, slots: [], expect: [] }, cal = { ...base, taskId: 'cal', activityId: 'cal-cal1', op: 'calendarPair' }, tref = root.collection('items').doc('lesson').collection('tasks').doc('cal');
  await tref.set({ kind: 'task', hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'calendar', attrs: { ...grid, pair: {} } }] } }); await tref.collection('private').doc('activities').set({ nodes: { 'cal-cal1': { type: 'calendarPair', attrs: { id: 'cal1', free } } } });
  await run('mia', cal); assert.equal((await view(cal, 'mia')).pending, true); assert.deepEqual(await run('teacher', cal), { ready: true });
  const seen = await run('teacher', { ...cal, play: 'mia' }); assert.equal(seen.view.calendarPair.role, 'B'); assert.deepEqual(seen.view.calendarPair.free, free.B); const hers = (await view(cal, 'mia')).calendarPair; assert.equal(hers.partner, 'Arda Kaya'); assert.deepEqual(hers.free, free.A); assert.ok(!JSON.stringify(hers).includes('0@15:00'));
  await run('mia', { ...cal, action: 'offer', revision: hers.revision, slot: '2@16:00' }); let r = await run('teacher', { ...cal, play: 'mia' }); r = await run('teacher', { ...cal, play: 'mia', action: 'confirm', revision: r.revision, slot: '2@16:00' }); r = r.done ? r : await run('mia', { ...cal, action: 'confirm', revision: r.revision, slot: '2@16:00' }); assert.equal(r.done, true); assert.equal((await view(cal, 'mia')).calendarPair.agreed, '2@16:00');
  await run('mia', { ...cal, play: 'leo' }); assert.equal((await view(cal, 'leo')), undefined);
  await root.collection('groupSets').doc('p').set({ name: 'Pairs', groups: [{ id: 'p1', name: 'Pair 1', members: ['lmia', 'lleo'] }] }); await tref.update({ grouping: 'p' }); await run('leo', cal); assert.deepEqual(await run('teacher', { ...cal, play: 'mia' }), { ready: true }); assert.equal((await view(cal, 'mia')).calendarPair.partner, 'Leo');
  check('Find a time together: the teacher is Learner B until the learner has a partner in the class');
  console.log(`${checks} checks passed`);
} finally { await deleteApp(app); await env.cleanup(); }
