// A game made for partners when a learner is on their own: in self-practice it starts against the computer, and at home after a lesson
// they can have a game of their own, and are back with their group when the lesson is taught again. Against the Firestore emulator.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { build } from 'esbuild';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'; import { doc, getDoc, setDoc } from 'firebase/firestore';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const PROJECT = 'demo-play-alone-service', require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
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
async function task(id, kind, item = 'lesson', more = {}) {
  const node = communicativeFixture(kind), ref = root.collection('items').doc(item).collection('tasks').doc(id);
  await ref.set({ kind: 'task', hidden: false, locked: false, restricted: false, ...more }); await ref.collection('private').doc('activities').set({ nodes: { [node.attrs.id]: node } });
  return { classId: 'one', itemId: item, taskId: id, activityId: node.attrs.id };
}
const rooms = async (d) => Object.fromEntries((await runOf(d).collection('rooms').get()).docs.map((x) => [x.id, x.data()]));
const open = (d, uid) => run(uid, { ...d, op: 'open' }), here = (uid, itemId = 'lesson') => root.collection('presence').doc(uid).set({ itemId, at: Date.now() }), gone = (uid) => root.collection('presence').doc(uid).delete();
const live = (teaching) => root.collection('live').doc('state').set({ teaching, itemId: 'lesson', updatedAt: Date.now() });
try {
  await env.clearFirestore();
  await db.doc('users/teacher').set({ role: 'teacher', displayName: 'Arda Kaya' });
  await root.set({ teacherId: 'teacher', coTeachers: {} }); await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false }); await root.collection('items').doc('self').set({ type: 'practice', hidden: false, locked: false });
  for (const [u, n] of [['mia', 'Mia'], ['leo', 'Leo'], ['ada', 'Ada'], ['can', 'Can']]) await join(u, n);

  // Self-practice: everything one learner can do starts when they open it, each on their own.
  const { KIND_INTERACTION } = await import('data:text/javascript;base64,' + Buffer.from((await build({ entryPoints: ['src/communicative/way.ts'], bundle: true, write: false, format: 'esm' })).outputFiles[0].text).toString('base64'));
  for (const kind of Object.keys(KIND_INTERACTION).filter((k) => KIND_INTERACTION[k].allowed.includes('own') && !['bingo', 'speaking'].includes(k))) {
    const d = await task('self-' + kind, kind, 'self'); assert.deepEqual(await open(d, 'mia'), { started: true, auto: true }, kind);
    const v = await view(d, 'mia'); assert.equal(v.state.phase, 'running', kind); if (kind === 'goFish') { assert.deepEqual(v.state.fish.seats.filter((x) => !x.computer).map((x) => x.id), ['mia']); assert.ok(v.state.fish.seats.length > 1); }
    await open(d, 'leo'); assert.equal((await view(d, 'leo')).state.phase, 'running', kind);
  }
  check('In self-practice, what one learner can do alone starts when they open it, and Go fish is against the computer');
  const board = await task('self-board', 'board', 'self'); assert.deepEqual(await open(board, 'mia'), { started: false, auto: false }); check('A board game still needs other people, so it waits for the teacher');

  // A lesson taught live in a group, then opened at home.
  const d = await task('fish', 'goFish', 'lesson', { interaction: 'groups', grouping: 'g' }); await root.collection('groupSets').doc('g').set({ name: 'Groups', groups: [{ id: 'g1', name: 'Group 1', members: ['lmia', 'lleo', 'lada'] }] });
  await live(true); for (const u of ['mia', 'leo', 'ada']) await here(u); assert.equal((await open(d, 'mia')).alone, undefined); assert.equal((await run('mia', { ...d, op: 'alone' })).alone, false);
  let s = (await rooms(d)).g1.state; const turn = s.fish.seats[s.fish.turn].id, other = s.fish.seats.find((x) => x.id !== turn).id;
  // They may ask only for a card of a set they hold one of, so the card depends on what they were dealt.
  const fish = communicativeFixture('goFish').content.map((x) => ({ id: x.attrs.activityItemId, match: x.attrs.match })), hand = s.fish.hands[turn], setOf = (id) => fish.find((x) => x.id === id).match, wanted = fish.find((x) => !hand.includes(x.id) && hand.some((id) => setOf(id) === x.match)).id;
  await run(turn, { ...d, op: 'command', roomId: 'g1', expectedSeq: s.seq, command: { type: 'fishAsk', to: other, card: wanted } });
  const played = (await rooms(d)).g1.state; await live(false); assert.equal((await open(d, 'mia')).alone, undefined, 'the others are still here');
  await gone('leo'); await gone('ada'); assert.equal((await open(d, 'mia')).alone, true); check('Nobody else is here and the lesson is over: a game of their own is offered, and not before');
  assert.equal((await run('mia', { ...d, op: 'alone' })).alone, true); let v = await view(d, 'mia'); assert.equal(v.roomId, 'solo-lmia'); assert.deepEqual(v.state.fish.seats.filter((x) => !x.computer).map((x) => x.id), ['mia']);
  let all = await rooms(d); assert.deepEqual(all.g1.state, played, 'the class’s game is kept as it was'); assert.deepEqual(all.g1.away, ['mia']); assert.equal((await open(d, 'mia')).alone, undefined); assert.equal((await run('mia', { ...d, op: 'alone' })).alone, false);
  check('The learner plays the computer, and the class’s game is kept');
  // Somebody else of the group moves in the old game: the learner's own game stays on their screen.
  await here('leo'); await gone('mia'); assert.equal((await open(d, 'leo')).alone, true); s = (await rooms(d)).g1.state; await run('teacher', { ...d, op: 'command', roomId: 'g1', expectedSeq: s.seq, command: { type: 'fishDeal' } });
  assert.equal((await view(d, 'mia')).roomId, 'solo-lmia'); assert.equal((await view(d, 'leo')).roomId, 'g1'); await assert.rejects(() => run('can', { ...d, op: 'command', roomId: 'solo-lmia', expectedSeq: 1, command: { type: 'fishDeal' } }));
  check('A move in the old game doesn’t take the new one away, and nobody else is in it');
  // The teacher teaches it again: everybody is with their group.
  await live(true); await run('teacher', { ...d, op: 'regroup' }); all = await rooms(d); assert.deepEqual(Object.keys(all), ['g1']); assert.deepEqual(all.g1.away, []); assert.equal((await view(d, 'mia')).roomId, 'g1');
  assert.deepEqual((await runOf(d).get()).get('roomIds'), ['g1']); check('When the lesson is taught again they are back with their group');
  await live(false); await gone('leo'); await run('mia', { ...d, op: 'alone' }); await live(true); await open(d, 'mia'); assert.equal((await view(d, 'mia')).roomId, 'g1'); check('So is a learner who opens it then');
  await live(false); const b = await task('lboard', 'board'); await open(b, 'mia'); assert.equal((await open(b, 'mia')).alone, undefined); check('A game nobody can play alone offers nothing');
  console.log(`${checks} checks passed`);
} finally { await deleteApp(app); await env.cleanup(); }
