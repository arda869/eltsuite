// Go fish through the real activity service and the real access rules, against the Firestore emulator.
// Every learner reads only their own view. This plays whole games and checks, after every move, that no view holds
// a card its reader shouldn't know about, and that the rules keep the teacher's copy and other views shut.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { build } from 'esbuild';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'; import { doc, getDoc, setDoc } from 'firebase/firestore';
if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const PROJECT = 'demo-communicative-fish';
const require = createRequire(new URL('../functions/package.json', import.meta.url)); const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
const { runCommunicativeActivity: run } = await import('../functions/communicative/service.js');
const bundle = await build({ entryPoints: ['test/communicative-fixtures.ts'], bundle: true, write: false, format: 'esm', platform: 'node' }); const { communicativeFixture } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const env = await initializeTestEnvironment({ projectId: PROJECT, firestore: { host: '127.0.0.1', port: 8097, rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId: PROJECT }), db = getFirestore(app), teacher = { uid: 'teacher', token: {} };
const learners = [['a', 'Mia'], ['b', 'Leo'], ['c', 'Aiko']].map(([uid, name]) => ({ auth: { uid, token: {} }, uid, name }));
const auth = uid => learners.find(l => l.uid === uid).auth;
const root = db.doc('classes/fish'), base = { classId: 'fish', itemId: 'lesson' }; let checks = 0;
const check = label => { checks++; console.log('PASS', label); };
const runOf = d => root.collection('activities').doc(`${d.taskId}_${d.activityId}`);
const state = async (d, room) => (await runOf(d).collection('rooms').doc(room).get()).get('state');
const view = async (d, uid) => (await runOf(d).collection('views').doc(uid).get()).data();
const act = async (d, room, actor, command) => run(db, actor, { ...d, op: 'command', roomId: room, expectedSeq: (await state(d, room)).seq, command });
async function task(id, extra) {
  const node = communicativeFixture('goFish'), ref = root.collection('items').doc('lesson').collection('tasks').doc(id);
  node.attrs.settings.sounds = [{ say: 'No, sorry.', voice: 0, audioId: 'sound1' }];
  await ref.set({ kind: 'task', hidden: false, locked: false, restricted: false, ...extra }); await ref.collection('private').doc('activities').set({ nodes: { [node.attrs.id]: node } });
  return { ...base, taskId: id, activityId: node.attrs.id };
}
/** What a view may hold: the reader's own hand, and only cards of families in it, asked for aloud, or in the winning family. */
function sealed(v, s, uid) {
  const f = s.fish, mine = f.seats.find(x => x.who.includes(uid)).id;
  assert.deepEqual(v.state.fish.hands, { [mine]: f.hands[mine] }, 'a view holds only its reader’s hand');
  assert.deepEqual(v.state.fish.log, [], 'the computer players’ memory stays on the server');
  const last = f.last, told = last && [last.from, last.to].includes(mine);
  assert.equal(v.state.fish.last?.back, told ? last.back : undefined, 'only the two it moved between know which card was given back');
  return v.config.items.map(i => i.id);
}

try {
  await env.clearFirestore();
  await db.doc('users/teacher').set({ role: 'teacher' });
  await root.set({ teacherId: 'teacher', coTeachers: {} }); await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false });
  for (const l of learners) { await root.collection('members').doc(l.uid).set({ learnerId: 'l' + l.uid }); await root.collection('learners').doc('l' + l.uid).set({ authUid: l.uid, displayName: l.name }); }
  await root.collection('groupSets').doc('together').set({ name: 'Groups', groups: [{ id: 'one', name: 'Group 1', members: learners.map(l => 'l' + l.uid) }] });

  // Three learners in a group play each other.
  const d = await task('group', { grouping: 'together', interaction: 'groups' });
  await run(db, teacher, { ...d, op: 'prepare' });
  if ((await state(d, 'one')).phase === 'ready') await act(d, 'one', teacher, { type: 'start' });
  let s = await state(d, 'one');
  assert.deepEqual(s.fish.seats.map(x => x.id).sort(), ['a', 'b', 'c']); assert.ok(Object.values(s.fish.hands).flat().length % 4 === 0 && Object.values(s.fish.hands).every(h => h.length >= 5));
  assert.equal((await view(d, 'a')).config.settings.sounds, undefined, 'people playing each other are sent no recordings');
  check('Three learners are dealt every card between them, and play each other, not the computer');

  const as = uid => env.authenticatedContext(uid, { email: `${uid}@learners.lesson-lit.firebaseapp.com` }).firestore(), at = `classes/fish/activities/${d.taskId}_${d.activityId}`;
  await assertSucceeds(getDoc(doc(as('a'), `${at}/views/a`)));
  for (const path of [`${at}/views/b`, `${at}/views/c`, `${at}/rooms/one`, 'classes/fish/items/lesson/tasks/group/private/activities']) await assertFails(getDoc(doc(as('a'), path)));
  await assertFails(setDoc(doc(as('a'), `${at}/views/a`), { state: { fish: { hands: {} } } }, { merge: true })); await assertFails(setDoc(doc(as('a'), `${at}/rooms/one`), { state: {} }, { merge: true }));
  const all = await assertSucceeds(getDoc(doc(env.authenticatedContext('teacher', { email: 'teacher@example.test' }).firestore(), `${at}/rooms/one`)));
  assert.equal(Object.keys(all.data().state.fish.hands).length, 3);
  check('Rules: a learner reads their own hand only, can’t change one, and the teacher reads every hand');

  const mover = f => (f.step === 'answer' ? f.ask.to : f.seats[f.turn].id);
  const other = s.fish.seats.find(x => x.id !== mover(s.fish)).id, some = s.fish.hands[other][0];
  await assert.rejects(() => act(d, 'one', auth(other), { type: 'fishAsk', to: mover(s.fish), card: some }), /Wait for your turn/);
  await assert.rejects(() => act(d, 'one', auth(mover(s.fish)), { type: 'fishAsk', to: other, card: s.fish.hands[mover(s.fish)][0] }), /already have that card/);
  check('Only the person whose turn it is asks, and never for a card they hold');

  // Whole games: everyone asks for the card they need from whoever has it, so swaps, answers and wins all happen.
  let swaps = 0, noes = 0, wins = 0;
  const items = communicativeFixture('goFish').content.map(x => ({ id: x.attrs.activityItemId, match: x.attrs.match })), setOf = id => items.find(i => i.id === id).match;
  for (let n = 0; n < 260 && !(wins >= 2 && noes && swaps >= 3); n++) {
    s = await state(d, 'one'); const f = s.fish;
    for (const l of learners) {
      const shown = sealed(await view(d, l.uid), s, l.uid), mine = f.hands[l.uid], sets = new Set(mine.map(setOf)), aloud = [f.ask?.card, f.last?.card];
      for (const id of shown) assert.ok(sets.has(setOf(id)) || aloud.includes(id) || f.step === 'won', 'a view holds no other card');
    }
    if (f.step === 'won') { wins++; const hand = f.hands[f.winner]; assert.ok([...new Set(items.map(i => i.match))].some(x => hand.filter(id => setOf(id) === x).length === 4)); assert.equal(f.wins[f.winner] >= 1, true); await act(d, 'one', auth(f.winner), { type: 'fishDeal' }); continue; }
    const me = mover(f), hand = f.hands[me], count = id => hand.filter(x => setOf(x) === setOf(id)).length;
    if (f.step === 'answer') await act(d, 'one', auth(me), { type: 'fishAnswer' });
    else if (f.step === 'please') await act(d, 'one', auth(me), { type: 'fishPlease' });
    else if (f.step === 'give') { const card = hand.filter(id => id !== f.last.card).sort((x, y) => count(x) - count(y))[0]; await act(d, 'one', auth(me), { type: 'fishGive', card }); swaps++; }
    else {
      const need = items.filter(i => !hand.includes(i.id) && hand.some(id => setOf(id) === i.match)).sort((x, y) => hand.filter(id => setOf(id) === y.match).length - hand.filter(id => setOf(id) === x.match).length)[0];
      const has = f.seats.find(x => f.hands[x.id].includes(need.id)).id, wrong = f.seats.find(x => x.id !== me && x.id !== has).id;
      const to = noes ? has : wrong; await act(d, 'one', auth(me), { type: 'fishAsk', to, card: need.id }); if (to === wrong) noes++;
    }
    const after = (await state(d, 'one')).fish;
    if (after.step !== 'give') assert.ok(after.step === 'won' || after.seats.every(x => after.hands[x.id].length === after.sizes[x.id]), 'hands stay the same size after a swap');
  }
  assert.ok(swaps >= 3 && noes && wins >= 2, `swaps ${swaps}, noes ${noes}, wins ${wins}`);
  check(`Whole rounds with swaps, a “No” and ${wins} wins: no view ever holds a card its reader shouldn’t know`);

  // Somebody leaves: the teacher answers for them, or takes them out.
  s = await state(d, 'one'); if (s.fish.step === 'won') { await act(d, 'one', teacher, { type: 'fishDeal' }); s = await state(d, 'one'); }
  await assert.rejects(() => act(d, 'one', auth(s.fish.seats.map(x => x.id).find(x => x !== mover(s.fish))), { type: 'fishHelp', n: s.fish.n }), /a little longer/);
  await act(d, 'one', teacher, { type: 'fishHelp', n: s.fish.n });
  // After the wait somebody carries on, the computer plays the hand on the server, and no view learns more than before.
  s = await state(d, 'one'); if (s.fish.step === 'won') { await act(d, 'one', teacher, { type: 'fishDeal' }); s = await state(d, 'one'); }
  const left = mover(s.fish), here = learners.map(l => l.uid).filter(x => x !== left); await runOf(d).collection('rooms').doc('one').update({ 'state.fish.at': s.fish.at - 50_000 });
  await act(d, 'one', auth(here[0]), { type: 'fishHelp', n: s.fish.n }); s = await state(d, 'one'); assert.equal(s.fish.seats.find(x => x.id === left).gone, true);
  for (let n = 0; n < 4; n++) { s = await state(d, 'one'); const me = mover(s.fish), seat = s.fish.seats.find(x => x.id === me); if (!seat.computer) break; await act(d, 'one', auth(here[n % 2]), { type: 'fishComputer', n: s.fish.n }); s = await state(d, 'one'); for (const l of learners) sealed(await view(d, l.uid), s, l.uid); if (s.fish.step === 'won') break; }
  await act(d, 'one', auth(left), { type: 'fishBack' }); s = await state(d, 'one'); assert.equal(s.fish.seats.find(x => x.id === left).computer, undefined); assert.deepEqual(s.fish.gone, []);
  check('Somebody leaves: after the wait the computer plays their hand, nobody sees it, and they have it again when they are back');
  await assert.rejects(() => act(d, 'one', auth('a'), { type: 'fishOut', id: 'b', out: true }), /Your teacher controls/);
  await act(d, 'one', teacher, { type: 'fishOut', id: 'b', out: true });
  s = await state(d, 'one'); assert.deepEqual(s.fish.seats.map(x => x.id).sort(), ['a', 'c']); assert.equal(new Set(Object.values(s.fish.hands).map(h => h.length)).size, 1);
  assert.deepEqual((await view(d, 'b')).state.fish.hands, {});
  check('The teacher can move the game on for somebody who is away, or take them out: the rest are dealt new hands');

  // On their own, each learner plays computer players, which move on the server.
  const alone = await task('own', { interaction: 'own' });
  await run(db, teacher, { ...alone, op: 'prepare' });
  const room = 'solo-la'; if ((await state(alone, room)).phase === 'ready') await act(alone, room, teacher, { type: 'start' });
  s = await state(alone, room); assert.deepEqual(s.fish.seats.map(x => !!x.computer), [false, true, true, true]);
  assert.equal((await view(alone, 'a')).config.settings.sounds.length, 1, 'the computer’s recordings go to a learner who plays it');
  let turns = 0;
  for (let n = 0; n < 60 && turns < 14; n++) {
    s = await state(alone, room); const f = s.fish, me = mover(f), seat = f.seats.find(x => x.id === me); sealed(await view(alone, 'a'), s, 'a');
    if (f.step === 'won') { await act(alone, room, auth('a'), { type: 'fishDeal' }); continue; }
    if (seat.computer) {
      await assert.rejects(() => act(alone, room, auth('a'), { type: 'fishComputer', n: f.n - 1 }), /next turn/);
      const both = await Promise.allSettled([1, 2].map(() => run(db, auth('a'), { ...alone, op: 'command', roomId: room, expectedSeq: s.seq, command: { type: 'fishComputer', n: f.n } })));
      assert.equal(both.filter(x => x.status === 'fulfilled').length, 1, 'a computer player never moves twice'); assert.equal((await state(alone, room)).fish.n, f.n + 1); turns++;
    } else if (f.step === 'answer') await act(alone, room, auth('a'), { type: 'fishAnswer' });
    else if (f.step === 'please') await act(alone, room, auth('a'), { type: 'fishPlease' });
    else if (f.step === 'give') await act(alone, room, auth('a'), { type: 'fishGive', card: f.hands.a.find(id => id !== f.last.card) });
    else { const need = items.find(i => !f.hands.a.includes(i.id) && f.hands.a.some(id => setOf(id) === i.match)); await act(alone, room, auth('a'), { type: 'fishAsk', to: f.seats.find(x => x.id !== 'a').id, card: need.id }); }
  }
  assert.ok(turns >= 10); check(`On their own, a learner plays three computer players (${turns} computer moves, never two at once, their hands never sent)`);
  console.log(`${checks} Go fish checks passed.`);
} finally { await deleteApp(app); await env.cleanup(); }
