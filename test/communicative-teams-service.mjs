// Play in teams through the real activity service, against the Firestore emulator: only the class's teachers start with teams
// or change them, nobody else plays for one, learners look on, and nothing is kept with a learner.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { build } from 'esbuild';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
const { runCommunicativeActivity: run } = await import('../functions/communicative/service.js');
const bundle = await build({ entryPoints: ['test/communicative-fixtures.ts'], bundle: true, write: false, format: 'esm', platform: 'node' }); const { communicativeFixture } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const app = initializeApp({ projectId: 'demo-communicative-teams' }), db = getFirestore(app), teacher = { uid: 'teacher', token: {} }, mia = { uid: 'mia', token: {} }, stranger = { uid: 'other-teacher', token: {} };
const root = db.doc('classes/teams'), base = { classId: 'teams', itemId: 'lesson', taskId: 'task' }; let checks = 0;
const check = label => { checks++; console.log('PASS', label); };
const task = root.collection('items').doc('lesson').collection('tasks').doc('task');
async function source(kind) { const node = communicativeFixture(kind); await task.collection('private').doc('activities').set({ nodes: { [node.attrs.id]: node } }); return { ...base, activityId: node.attrs.id }; }
const runRef = d => root.collection('activities').doc(`${d.taskId}_${d.activityId}`), meta = async d => (await runRef(d).get()).data(), room = async d => (await runRef(d).collection('rooms').doc('class').get()).data(), view = async (d, uid) => (await runRef(d).collection('views').doc(uid).get()).data();
const command = async (d, who, action) => run(db, who, { ...d, op: 'command', roomId: 'class', expectedSeq: (await room(d)).state.seq, command: action });
const AB = [{ id: 'team-a', name: 'Team A' }, { id: 'team-b', name: 'Team B' }], C = { id: 'team-c', name: 'Team C' };
const refused = (p, code) => assert.rejects(p, e => e.code === code || e.code === `functions/${code}` || (console.log(e), false));
try {
  await root.set({ teacherId: 'teacher', coTeachers: {} }); await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false }); await task.set({ hidden: false, locked: false });

  // Nobody signed in.
  const board = await source('board');
  await refused(run(db, teacher, { ...board, op: 'open' }), 'failed-precondition');
  for (const who of [mia, stranger]) await refused(run(db, who, { ...board, op: 'teams', teams: AB }), 'permission-denied');
  for (const bad of [[AB[0]], [AB[0], AB[0]], 'two', [AB[0], { id: 'mia', name: 'Mia' }]]) await refused(run(db, teacher, { ...board, op: 'teams', teams: bad }), 'invalid-argument');
  await run(db, teacher, { ...board, op: 'teams', teams: [...AB, C] }); await run(db, teacher, { ...board, op: 'teams', teams: [{ ...AB[0], name: 'The Lions' }, AB[1]] });
  assert.deepEqual((await meta(board)).teams.map(t => t.name), ['The Lions', 'Team B']); assert.equal(await room(board), undefined);
  assert.deepEqual(await run(db, teacher, { ...board, op: 'regroup' }).then(r => r.regrouped ?? false), false); assert.ok(await meta(board), 'the groups don’t touch it');
  await run(db, teacher, { ...board, op: 'prepare' });
  let r = await room(board); assert.equal(r.state.phase, 'running'); assert.deepEqual(r.state.people.map(p => [p.id, p.letter, p.name]), [['team-a', 'A', 'The Lions'], ['team-b', 'B', 'Team B']]);
  await command(board, teacher, { type: 'roll' }); assert.ok((await room(board)).state.positions['team-a'] > 0);
  check('a teacher starts with teams when no learner has joined, and plays for them');

  // A learner opens the lesson: they look on.
  await root.collection('members').doc('mia').set({ learnerId: 'lmia' }); await root.collection('learners').doc('lmia').set({ authUid: 'mia', displayName: 'Mia Soto' });
  await run(db, mia, { ...board, op: 'open' });
  let v = await view(board, 'mia'); assert.deepEqual(v.state.people.map(p => p.id), ['team-a', 'team-b']); assert.equal((await room(board)).state.people.length, 2);
  await refused(command(board, mia, { type: 'roll' }), 'permission-denied'); await refused(run(db, mia, { ...board, op: 'teams', teams: null }), 'permission-denied'); await refused(run(db, teacher, { ...board, op: 'join', learnerUid: 'mia', roomId: 'class' }), 'permission-denied');
  await command(board, teacher, { type: 'roll' }); v = await view(board, 'mia'); assert.deepEqual(v.state.positions, (await room(board)).state.positions, 'their board moves on');
  assert.equal((await runRef(board).collection('views').get()).size, 1, 'no view is kept for a team');
  check('a learner who opens the lesson sees the board and can’t act for a team');

  // While playing: a new name and one more team, never one less.
  await run(db, teacher, { ...board, op: 'teams', teams: [...AB, C] }); r = await room(board);
  assert.deepEqual(r.state.people.map(p => p.name), ['Team A', 'Team B', 'Team C']); assert.ok(r.state.positions['team-a'] > 0); assert.equal(r.state.positions['team-c'], 0);
  await refused(run(db, teacher, { ...board, op: 'teams', teams: AB }), 'failed-precondition');
  // The next team game in this lesson starts with these teams, in the order they play in now.
  await command(board, teacher, { type: 'turnOrder', ids: ['team-b', 'team-c', 'team-a'] }); assert.deepEqual((await meta(board)).teams.map(t => t.id), ['team-b', 'team-c', 'team-a']);
  assert.deepEqual((await root.collection('live').doc('state').get()).data(), { teams: { itemId: 'lesson', list: [AB[1], C, AB[0]] } });
  // Off: asked first, as the game has been played. Then the learner plays as usual.
  assert.deepEqual(await run(db, teacher, { ...board, op: 'teams', teams: null }), { played: true }); assert.ok(await room(board));
  const off = await run(db, teacher, { ...board, op: 'teams', teams: null, replace: true }); assert.equal(off.started, true);
  assert.equal((await meta(board)).teams, undefined); assert.deepEqual((await runRef(board).collection('rooms').get()).docs.flatMap(d => d.data().state.people.map(p => p.id)), ['mia']);
  check('teams change while playing, and turning them off gives the activity back to the learners');

  // On again over a game a learner has started.
  const ref = (await runRef(board).collection('rooms').get()).docs[0]; await run(db, mia, { ...board, op: 'command', roomId: ref.id, expectedSeq: ref.data().state.seq, command: { type: 'roll' } });
  assert.deepEqual(await run(db, teacher, { ...board, op: 'teams', teams: AB }), { played: true }); await run(db, teacher, { ...board, op: 'teams', teams: AB, replace: true });
  v = await view(board, 'mia'); assert.equal(v.pending, true); assert.match(v.message, /Your teacher will start/); assert.equal(v.state, undefined);
  await run(db, teacher, { ...board, op: 'prepare' }); assert.ok((await view(board, 'mia')).state, 'the start reaches the learners looking on');
  check('teams never take over a game learners have started without asking');

  for (const kind of ['counters', 'memory', 'snap', 'taboo', 'dominoes', 'backToBoard']) {
    const d = await source(kind); await run(db, teacher, { ...d, op: 'teams', teams: AB }); await run(db, teacher, { ...d, op: 'prepare' }); await run(db, mia, { ...d, op: 'open' });
    const s = (await room(d)).state, seen = JSON.stringify(await view(d, 'mia')); assert.deepEqual(s.people.map(p => p.id), ['team-a', 'team-b'], kind); assert.ok(seen.includes('Team B'), kind);
    if (kind === 'taboo' || kind === 'backToBoard') for (const i of (await room(d)).config.items) assert.ok(!seen.includes(i.title), `${kind}: ${i.title} stays on the class board`);
    if (kind === 'snap') for (const c of Object.values(s.snapCards)) assert.ok(!seen.includes(`"${c.text}"`));
  }
  const fish = await source('goFish'); await refused(run(db, teacher, { ...fish, op: 'teams', teams: AB }), 'failed-precondition');
  check('every activity with teams starts, keeps its secrets, and an activity with hidden hands refuses teams');
  const learner = await root.collection('learners').doc('lmia').get(), kept = await learner.ref.listCollections(), answers = await task.listCollections();
  assert.deepEqual(kept.map(c => c.id), []); assert.deepEqual(answers.map(c => c.id), ['private']); assert.deepEqual(Object.keys(learner.data()).sort(), ['authUid', 'displayName']);
  check('nothing is written to a learner’s record or answers');
  console.log(`${checks} checks passed`);
} finally { await deleteApp(app); }
