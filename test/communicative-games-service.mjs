// Snap and counters on a board through the real activity service, against the Firestore emulator.
// A learner's device reads only its own view document (communicative-rules.mjs). This checks what goes into it:
// never the Snap deck or its groups, and that racing calls and votes are judged once, on the server.
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { build } from 'esbuild';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
const { runCommunicativeActivity: run } = await import('../functions/communicative/service.js');
const bundle = await build({ entryPoints: ['test/communicative-fixtures.ts'], bundle: true, write: false, format: 'esm', platform: 'node' }); const { communicativeFixture } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const app = initializeApp({ projectId: 'demo-communicative-games' }), db = getFirestore(app), teacher = { uid: 'teacher', token: {} };
const learners = [['a', 'Amina'], ['b', 'Ben'], ['c', 'Chen']].map(([uid, name]) => ({ auth: { uid, token: {} }, uid, name }));
const auth = uid => learners.find(l => l.uid === uid).auth;
const root = db.doc('classes/games'), base = { classId: 'games', itemId: 'lesson', taskId: 'task' }; let checks = 0;
const check = label => { checks++; console.log('PASS', label); };
async function source(kind) { const node = communicativeFixture(kind); await root.collection('items').doc('lesson').collection('tasks').doc('task').collection('private').doc('activities').set({ nodes: { [node.attrs.id]: node } }); return { ...base, activityId: node.attrs.id }; }
const room = d => root.collection('activities').doc(`${d.taskId}_${d.activityId}`).collection('rooms').doc('class');
const state = async d => (await room(d).get()).get('state');
const view = async (d, uid) => (await root.collection('activities').doc(`${d.taskId}_${d.activityId}`).collection('views').doc(uid).get()).data();
const command = async (d, actor, action) => run(db, actor, { ...d, op: 'command', roomId: 'class', expectedSeq: (await state(d)).seq, command: action });
// The envelope LiveActivity sends for a personal command: the seq the learner saw, and their own revision.
const personal = (d, s, l, action) => run(db, l.auth, { ...d, op: 'command', roomId: 'class', expectedSeq: s.seq, expectedStartedAt: s.startedAt, expectedActorRevision: s.actorRevisions?.[l.uid] ?? 0, command: action });
const current = s => s.people[s.turn % s.people.length].id;

try {
  await root.set({ teacherId: 'teacher', coTeachers: {} }); await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false }); await root.collection('items').doc('lesson').collection('tasks').doc('task').set({ hidden: false, locked: false });
  for (const l of learners) { await root.collection('members').doc(l.uid).set({ learnerId: 'l' + l.uid }); await root.collection('learners').doc('l' + l.uid).set({ authUid: l.uid, displayName: l.name }); }
  // These games are done in pairs or groups, one room a group: the task's grouping puts every learner in one group, whose room these checks read as 'class'.
  await root.collection('groupSets').doc('together').set({ name: 'Groups', groups: [{ id: 'class', name: 'Group 1', members: learners.map(l => 'l' + l.uid) }] }); await root.collection('items').doc('lesson').collection('tasks').doc('task').set({ grouping: 'together' }, { merge: true });

  const snap = await source('snap');
  await run(db, teacher, { ...snap, op: 'prepare' });
  if ((await state(snap)).phase === 'ready') await command(snap, teacher, { type: 'start' });
  const canonical = await state(snap);
  assert.equal(canonical.snapDeck.length, 12); assert.equal(Object.keys(canonical.snapCards).length, 12);
  const words = Object.values(canonical.snapCards).map(c => c.text);
  for (const l of learners) {
    const v = await view(snap, l.uid), text = JSON.stringify(v);
    assert.equal(v.state.snapDeck, undefined); assert.equal(v.state.snapCards, undefined); assert.deepEqual(v.config.items, []);
    for (const word of words) assert.ok(!text.includes(`"${word}"`), `${l.name}’s view must not hold the unturned card “${word}”`);
  }
  check('Snap: learners’ views hold no deck, no groups and no card before it turns over');
  // Turn cards until the top two match, as the player whose turn it is. A deal with no match is dealt again.
  let s = canonical, matched = false;
  for (let deal = 0; deal < 12 && !matched; deal++) {
    if (deal) { await command(snap, teacher, { type: 'reset' }); await command(snap, teacher, { type: 'start' }); s = await state(snap); }
    while (!matched && s.phase === 'running' && s.snapDeck.length) {
      await command(snap, auth(current(s)), { type: 'snapTurn' });
      s = await state(snap);
      const pile = s.snapPile, top = pile.at(-1), under = pile.at(-2);
      const v = await view(snap, 'c');
      assert.deepEqual(v.state.snapPile.map(c => c.text), pile.map(c => c.text), 'every learner sees the same pile at once');
      assert.equal(JSON.stringify(v).includes('"group"'), false);
      matched = !!under && s.snapCards[top.id].group === s.snapCards[under.id].group;
    }
  }
  const at = s.snapTurned, size = s.snapPile.length;
  assert.ok(size >= 2, 'the fixture deck turns up a match');
  // Two learners call at the same moment, each with the envelope they saw.
  const calls = await Promise.allSettled([personal(snap, s, learners[0], { type: 'snap', at }), personal(snap, s, learners[1], { type: 'snap', at })]);
  const after = await state(snap);
  assert.equal(calls.filter(c => c.status === 'fulfilled').length, 1);
  assert.match(String(calls.find(c => c.status === 'rejected').reason?.message), /Too late\. (Amina|Ben) called Snap first\./);
  assert.equal(after.scores[after.snapLast.by], size); assert.deepEqual(after.snapPile, []);
  check('Snap: two calls at once are judged on the server; the first wins the pile and the other is told it was too late');
  await assert.rejects(() => command(snap, teacher, { type: 'snap', at: after.snapTurned }), /Only players/);
  check('Snap: only players call Snap');
  await command(snap, teacher, { type: 'reveal' });
  assert.equal((await view(snap, 'a')).config.items.length, 4);
  check('Snap: the groups reach learners only when the teacher shows them');

  const board = await source('counters');
  await run(db, teacher, { ...board, op: 'prepare' });
  if ((await state(board)).phase === 'ready') await command(board, teacher, { type: 'start' });
  s = await state(board);
  const mover = current(s), voters = learners.filter(l => l.uid !== mover);
  await assert.rejects(() => command(board, voters[0].auth, { type: 'counterPropose', counter: `${voters[0].uid}:1`, to: 'item-1' }), /Wait for your turn/);
  await command(board, auth(mover), { type: 'counterPropose', counter: `${mover}:1`, to: 'item-1' });
  s = await state(board);
  assert.equal(s.counters[`${mover}:1`], 'item-0'); assert.equal(s.counterMove.to, 'item-1');
  assert.equal((await view(board, voters[0].uid)).state.counterMove.to, 'item-1');
  check('Counters: a proposed move waits on the board for the group, and every learner sees it');
  // Both learners answer at the same moment.
  const votes = await Promise.allSettled(voters.map(l => personal(board, s, l, { type: 'counterVote', moveId: s.counterMove.id, accept: true })));
  assert.deepEqual(votes.map(v => v.status), ['fulfilled', 'fulfilled'], String(votes.find(v => v.status === 'rejected')?.reason));
  s = await state(board);
  assert.equal(s.counters[`${mover}:1`], 'item-1'); assert.equal(s.counterLast.ok, true); assert.equal(s.counterMove, null); assert.notEqual(current(s), mover);
  check('Counters: answers given at the same moment all count, and the counter moves once most of the group accepts');
  await assert.rejects(() => personal(board, s, voters[0], { type: 'counterVote', moveId: 999, accept: true }), /changed|no move|That move/);
  check('Counters: an answer to an old move is refused');
} finally { await db.recursiveDelete(root); await deleteApp(app); }
console.log(`${checks} Snap and counters service checks passed.`);
