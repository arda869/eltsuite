// Battleships and Secret picture through the real activity service and the real access rules, against the Firestore
// emulator. What one side has hidden is never written where a player of the other side can read it, and the rules keep
// the teacher's copy and other players' views shut. The teacher reads both sides.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { build } from 'esbuild';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'; import { doc, getDoc, setDoc } from 'firebase/firestore';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const PROJECT = 'demo-communicative-grid';
const require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
const { runCommunicativeActivity: run } = await import('../functions/communicative/service.js');
const bundle = await build({ entryPoints: ['test/communicative-fixtures.ts'], bundle: true, write: false, format: 'esm', platform: 'node' }); const { communicativeFixture } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { host: '127.0.0.1', port: 8097, rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId: PROJECT }), db = getFirestore(app), teacher = { uid: 'teacher', token: {} };
const learners = [['a', 'Mia'], ['b', 'Leo'], ['c', 'Aiko']].map(([uid, name]) => ({ auth: { uid, token: {} }, uid, name }));
const auth = uid => learners.find(l => l.uid === uid).auth;
const root = db.doc('classes/grid'), base = { classId: 'grid', itemId: 'lesson' }; let checks = 0;
const check = label => { checks++; console.log('PASS', label); };
const runOf = d => root.collection('activities').doc(`${d.taskId}_${d.activityId}`);
const state = async (d, room) => (await runOf(d).collection('rooms').doc(room).get()).get('state');
const view = async (d, uid) => (await runOf(d).collection('views').doc(uid).get()).data();
const act = async (d, room, actor, command) => run(db, actor, { ...d, op: 'command', roomId: room, expectedSeq: (await state(d, room)).seq, command });
const game = await build({ stdin: { contents: "export * from './src/communicative/gridgame/game.ts'; export * from './src/communicative/gridgame/play.ts'; export * from './src/communicative/gridgame/ships.ts'; export * from './src/communicative/gridgame/secret.ts'; export * from './src/communicative/gridgame/sentences.ts'; export { newCommunicativeActivity } from './src/communicative/newActivity.ts'; export { configFromNode } from './src/communicative/model.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' }), m = await import('data:text/javascript;base64,' + Buffer.from(game.outputFiles[0].text).toString('base64'));
async function task(id, kind, extra, settings = {}) {
  const node = m.newCommunicativeActivity(kind); node.attrs.settings = { ...node.attrs.settings, ...settings }; const ref = root.collection('items').doc('lesson').collection('tasks').doc(id);
  await ref.set({ kind: 'task', hidden: false, locked: false, restricted: false, ...extra }); await ref.collection('private').doc('activities').set({ nodes: { [node.attrs.id]: node } });
  return { ...base, taskId: id, activityId: node.attrs.id, c: m.configFromNode(node) };
}
const as = uid => env.authenticatedContext(uid, { email: `${uid}@learners.lesson-lit.firebaseapp.com` }).firestore(), at = d => `classes/grid/activities/${d.taskId}_${d.activityId}`;
const shut = async (d, room, me, other) => {
  await assertSucceeds(getDoc(doc(as(me), `${at(d)}/views/${me}`)));
  for (const path of [`${at(d)}/views/${other}`, `${at(d)}/rooms/${room}`, `classes/grid/items/lesson/tasks/${d.taskId}/private/activities`]) await assertFails(getDoc(doc(as(me), path)));
  await assertFails(setDoc(doc(as(me), `${at(d)}/views/${me}`), { state: { grid: {} } }, { merge: true })); await assertFails(setDoc(doc(as(me), `${at(d)}/rooms/${room}`), { state: {} }, { merge: true }));
};
const strip = ({ c, ...d }) => d;

try {
  await env.clearFirestore();
  await db.doc('users/teacher').set({ role: 'teacher' });
  await root.set({ teacherId: 'teacher', coTeachers: {} }); await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false });
  for (const l of learners) { await root.collection('members').doc(l.uid).set({ learnerId: 'l' + l.uid }); await root.collection('learners').doc('l' + l.uid).set({ authUid: l.uid, displayName: l.name }); }
  await root.collection('groupSets').doc('together').set({ name: 'Pairs', groups: [{ id: 'one', name: 'Pair 1', members: ['la', 'lb'] }] });

  // Battleships: two learners, a whole game.
  const t = await task('ships', 'ships', { grouping: 'together', interaction: 'groups' }, { gridSquares: 5 }), d = strip(t), w = m.gridWords(t.c);
  await run(db, teacher, { ...d, op: 'prepare' }); if ((await state(d, 'one')).phase === 'ready') await act(d, 'one', teacher, { type: 'start' });
  let s = await state(d, 'one'); assert.equal(s.grid.step, 'place');
  // Both press Start in the same moment, each on what their own device last saw: neither has to try again.
  const seen = Object.fromEntries(await Promise.all(['a', 'b'].map(async uid => [uid, await view(d, uid)])));
  for (const uid of ['a', 'b']) { const v = seen[uid]; await run(db, auth(uid), { ...d, op: 'command', roomId: v.roomId, expectedSeq: v.state.seq, expectedStartedAt: v.state.startedAt, expectedActorRevision: v.state.actorRevisions?.[uid] ?? 0, command: { type: 'gridPlace', ships: m.randomFleet(t.c) } }); }
  assert.equal((await state(d, 'one')).grid.step, 'fire'); check('Both sides can start in the same moment');
  await shut(d, 'one', 'a', 'b'); await shut(d, 'one', 'b', 'a');
  const whole = await assertSucceeds(getDoc(doc(env.authenticatedContext('teacher', { email: 'teacher@example.test' }).firestore(), `${at(d)}/rooms/one`))); assert.ok(whole.data().state.grid.ships.fleet.a.length && whole.data().state.grid.ships.fleet.b.length);
  check('Rules: a learner reads their own sea only, can’t change it, and the teacher reads both');
  let shots = 0;
  for (let n = 0; n < 160; n++) {
    s = await state(d, 'one'); const g = s.grid;
    for (const uid of ['a', 'b']) { const v = (await view(d, uid)).state.grid, mine = m.sideOf(g, uid), theirs = m.across(mine); assert.deepEqual(v.ships.fleet[mine], g.ships.fleet[mine]); if (g.step !== 'won') assert.deepEqual(v.ships.fleet[theirs].map(x => x.id).sort(), [...g.ships.sunk[theirs]].sort(), 'only ships that have gone down are sent'); assert.ok(v.log.every(x => x.who === uid)); }
    if (g.step === 'won') break;
    if (g.step === 'answer') { const to = m.across(g.turn); await act(d, 'one', auth(m.speakerOf(g, to)), { type: 'gridAnswer', is: m.shotAt(t.c, g.ships, to, g.ships.pending.cell).is }); continue; }
    const cell = w.side.flatMap((_, r) => w.top.map((_, k) => m.cellId(r, k))).find(x => !g.ships.shots[m.across(g.turn)][x]), [r, k] = m.cellAt(cell), who = m.speakerOf(g, g.turn);
    if (!shots++) { await assert.rejects(() => act(d, 'one', auth(who === 'a' ? 'b' : 'a'), { type: 'gridSay', cell, said: [m.sentenceAt(w, r, k)] }), /Wait for your turn/); await act(d, 'one', auth(who), { type: 'gridSay', cell, said: ['good morning everybody'] }); assert.deepEqual((await state(d, 'one')).grid.ships.shots, { a: {}, b: {} }, 'no shot without the sentence'); }
    await act(d, 'one', auth(who), { type: 'gridSay', cell, said: [m.sentenceAt(w, r, k)] });
  }
  assert.equal(s.grid.step, 'won'); assert.deepEqual((await view(d, 'a')).state.grid.ships.fleet, s.grid.ships.fleet);
  check(`Battleships: a whole game (${shots} shots). The other side’s ships never reach a player’s device before they sink`);

  // Secret picture: the other side's picture, its name and its next point stay with the teacher.
  const u = await task('secret', 'secretPicture', { grouping: 'together', interaction: 'groups' }, { gridMine: [{ id: 'one', name: 'zebra crossing', line: '0,0 0,4 2,2 4,4 4,0' }, { id: 'two', name: 'garden gate', line: '0,0 0,3 3,3 3,0 0,0' }] }), e = strip(u);
  await run(db, teacher, { ...e, op: 'prepare' }); if ((await state(e, 'one')).phase === 'ready') await act(e, 'one', teacher, { type: 'start' });
  await shut(e, 'one', 'a', 'b'); let marks = 0;
  for (let n = 0; n < 60; n++) {
    s = await state(e, 'one'); const g = s.grid; if (g.step === 'won') break;
    for (const uid of ['a', 'b']) { const v = await view(e, uid), mine = m.sideOf(g, uid), theirs = m.across(mine); assert.equal(v.state.grid.secret.pictures[theirs], null); assert.ok(!JSON.stringify(v).includes(g.secret.pictures[theirs].name), 'its name is nowhere in what is sent'); assert.deepEqual(v.state.grid.secret.pictures[mine], g.secret.pictures[mine]); }
    const to = m.across(g.turn), want = m.nextPoint(g.secret, g.turn); if (!marks++) { await act(e, 'one', auth(m.speakerOf(g, to)), { type: 'gridMark', cell: want === '4:3' ? '3:4' : '4:3' }); const v = await view(e, m.speakerOf(g, to)); assert.ok(!JSON.stringify(v.state.grid).includes(`"${want}"`), 'a wrong mark doesn’t bring the right point with it'); continue; }
    await act(e, 'one', auth(m.speakerOf(g, to)), { type: 'gridMark', cell: want });
  }
  assert.equal(s.grid.step, 'won'); const both = (await view(e, 'a')).state.grid.secret.pictures; assert.ok(both.a && both.b);
  check('Secret picture: the other side’s picture never reaches a player’s device before the end, and then both do');

  // Somebody comes when the game is on: they play for one side as themselves, and are sent that side's own things.
  for (const kind of ['ships', 'secretPicture']) {
    const { d: j, c: jc } = await task(`late-${kind}`, kind, { grouping: 'together', interaction: 'groups' }, kind === 'ships' ? { gridSquares: 5 } : {}).then(x => ({ d: strip(x), c: x.c }));
    await run(db, teacher, { ...j, op: 'prepare' }); if ((await state(j, 'one')).phase === 'ready') await act(j, 'one', teacher, { type: 'start' });
    if (kind === 'ships') for (const uid of ['a', 'b']) await act(j, 'one', auth(uid), { type: 'gridPlace', ships: m.randomFleet(jc) });
    await run(db, teacher, { ...j, op: 'join', learnerUid: 'c', roomId: 'one' });
    const g = (await state(j, 'one')).grid, side = m.sideOf(g, 'c'), v = (await view(j, 'c')).state.grid; assert.ok(side, `${kind}: the late learner is on a side`); assert.equal(g.sides[side].who.length, 2);
    if (kind === 'ships') { assert.deepEqual(v.ships.fleet[side], g.ships.fleet[side]); assert.deepEqual(v.ships.fleet[m.across(side)], []); } else { assert.equal(v.secret.pictures[side].name, g.secret.pictures[side].name); assert.equal(v.secret.pictures[m.across(side)], null); }
  }
  check('A learner who comes late plays for a side, with what that side can see and nothing of the other’s');

  // On your own: the computer moves on the server, once for each turn, and its ships stay there.
  const o = await task('own', 'ships', { interaction: 'own' }, { gridSquares: 5 }), own = strip(o), room = 'solo-la';
  await run(db, teacher, { ...own, op: 'prepare' }); if ((await state(own, room)).phase === 'ready') await act(own, room, teacher, { type: 'start' });
  await act(own, room, auth('a'), { type: 'gridPlace', ships: m.randomFleet(o.c) }); let moves = 0;
  for (let n = 0; n < 60 && moves < 8; n++) {
    s = await state(own, room); const g = s.grid; if (g.step === 'won') break; assert.ok((await view(own, 'a')).state.grid.ships.fleet.b.every(x => g.ships.sunk.b.includes(x.id)));
    if (g.sides[m.moverOf(g)].computer) { const two = await Promise.allSettled([1, 2].map(() => run(db, auth('a'), { ...own, op: 'command', roomId: room, expectedSeq: s.seq, command: { type: 'gridComputer', n: g.n } }))); assert.equal(two.filter(x => x.status === 'fulfilled').length, 1, 'the computer never moves twice'); moves++; }
    else if (g.step === 'answer') await act(own, room, auth('a'), { type: 'gridAnswer', is: m.shotAt(o.c, g.ships, 'a', g.ships.pending.cell).is });
    else { const cell = w.side.flatMap((_, r) => w.top.map((_, k) => m.cellId(r, k))).find(x => !g.ships.shots.b[x]); await act(own, room, auth('a'), { type: 'gridSay', cell, said: [m.sentenceAt(w, ...m.cellAt(cell))] }); }
  }
  assert.ok(moves >= 6); check(`On their own, a learner plays the computer (${moves} moves, never two at once, its ships never sent)`);
  console.log(`${checks} grid game checks passed.`);
} finally { await deleteApp(app); await env.cleanup(); }
