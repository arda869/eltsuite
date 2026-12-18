// SOW-007 against the Firestore emulator: the real live service writes the rooms and each learner's view,
// and the real security rules decide who can read them. Checks what crosses the wire for the host,
// two different teams and an outsider.
// Run: npx --yes firebase-tools@14 emulators:exec --only firestore --config firebase.communicative.json --project demo-communicative "node test/communicative-pairs-service.mjs"
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc } from 'firebase/firestore';

if (process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8097') throw Error('Use the disposable communicative emulator on port 8097.');
const projectId = 'demo-communicative-pairs';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = require('firebase-admin/app'), { getFirestore } = require('firebase-admin/firestore');
const { runCommunicativeActivity: run } = await import('../functions/communicative/service.js');
const bundle = await build({ entryPoints: ['test/communicative-fixtures.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { communicativeFixture } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8097, rules: readFileSync('firestore.rules', 'utf8') } });
const app = initializeApp({ projectId }, 'pairs'), db = getFirestore(app);
const as = uid => ({ uid, token: {} }), teacher = as('teacher');
const learners = [['r1', 'Rosa', 'red'], ['r2', 'Raj', 'red'], ['b1', 'Ben', 'blue'], ['b2', 'Bea', 'blue']];
const client = uid => env.authenticatedContext(uid, { email: `${uid}@learners.lesson-lit.firebaseapp.com` }).firestore();
const host = env.authenticatedContext('teacher', { email: 'teacher@example.test' }).firestore(), outsider = env.authenticatedContext('stranger', { email: 'stranger@example.test' }).firestore();
const root = db.doc('classes/pairs'), base = { classId: 'pairs', itemId: 'lesson', taskId: 'task' };
let checks = 0;
const pass = label => { checks++; console.log('PASS', label); };
const runRef = d => root.collection('activities').doc(`${d.taskId}_${d.activityId}`);
const roomData = async (d, roomId = 'class') => (await runRef(d).collection('rooms').doc(roomId).get()).data();
const viewPath = (d, uid) => `classes/pairs/activities/${d.taskId}_${d.activityId}/views/${uid}`;
const viewOf = async (d, uid) => (await getDoc(doc(client(uid), viewPath(d, uid)))).data();
const command = async (d, actor, action, roomId = 'class') => run(db, actor, { ...d, op: 'command', roomId, expectedSeq: (await roomData(d, roomId)).state.seq, command: action });
const envelope = (state, uid) => ({ expectedSeq: state.seq, expectedStartedAt: state.startedAt, expectedActorRevision: state.actorRevisions?.[uid] ?? 0 });
const personal = (d, uid, action, state, roomId = 'class') => run(db, as(uid), { ...d, op: 'command', roomId, ...envelope(state, uid), command: action });
async function source(kind, edit = () => {}) {
  const node = communicativeFixture(kind); edit(node);
  await root.collection('items').doc('lesson').collection('tasks').doc('task').collection('private').doc('activities').set({ nodes: { [node.attrs.id]: node } }, { merge: true });
  return { ...base, activityId: node.attrs.id };
}

try {
  await env.clearFirestore();
  await db.doc('users/teacher').set({ role: 'teacher' });
  await root.set({ teacherId: 'teacher', coTeachers: {} });
  await root.collection('items').doc('lesson').set({ type: 'lesson', hidden: false, locked: false });
  await root.collection('items').doc('lesson').collection('tasks').doc('task').set({ kind: 'task', hidden: false, locked: false, restricted: false });
  for (const [uid, name] of learners) { await root.collection('members').doc(uid).set({ learnerId: 'l' + uid }); await root.collection('learners').doc('l' + uid).set({ authUid: uid, displayName: name }); }
  await root.collection('groupSets').doc('teams').set({ name: 'Teams', groups: [{ id: 'red', name: 'Red', members: ['lr1', 'lr2'] }, { id: 'blue', name: 'Blue', members: ['lb1', 'lb2'] }] });
  await root.collection('live').doc('state').set({ groupSetId: 'teams' });

  // 4.08 Sealed bids, with the class groups as teams.
  const bids = await source('sealedBids', node => { node.attrs.settings.teamScoring = true; });
  await run(db, teacher, { ...bids, op: 'prepare' }, 10000);
  let room = await roomData(bids);
  assert.deepEqual(room.state.auction.teams, ['red', 'blue']);
  assert.deepEqual(Object.fromEntries(room.state.people.map(p => [p.id, p.teamId])), { r1: 'red', r2: 'red', b1: 'blue', b2: 'blue' });
  pass('Teams come from the class groups the signed-in learners are in');
  await assert.rejects(() => command(bids, as('r1'), { type: 'bid', lot: 0, amount: 10 }), /Wait for your teacher to open bidding/);
  await command(bids, teacher, { type: 'bidStep', step: 'open' });
  // Two teams press Send at the same moment, from the same screen state. The server's order decides.
  const openState = (await roomData(bids)).state;
  const results = await Promise.allSettled([personal(bids, 'r1', { type: 'bid', lot: 0, amount: 80 }, openState), personal(bids, 'b1', { type: 'bid', lot: 0, amount: 80 }, openState)]);
  assert.deepEqual(results.map(r => r.status), ['fulfilled', 'fulfilled']);
  pass('Simultaneous bids from two teams are both accepted, in the server’s order');
  // A second tab of the same learner can’t place another bid.
  await assert.rejects(() => personal(bids, 'r1', { type: 'bid', lot: 0, amount: 90 }, openState), /changed/);
  await assert.rejects(() => command(bids, as('r2'), { type: 'bid', lot: 0, amount: 95 }), /already sent its bid/);
  await assert.rejects(() => command(bids, teacher, { type: 'bid', lot: 0, amount: 5 }), /Only learners can bid/);
  pass('A second tab, a teammate’s second bid and the teacher are refused');
  // What each device can read before the reveal.
  const hostRoom = (await assertSucceeds(getDoc(doc(host, `classes/pairs/activities/task_${bids.activityId}/rooms/class`)))).data();
  assert.deepEqual(hostRoom.state.auction.submitted, ['red', 'blue']);
  assert.deepEqual(hostRoom.state.auction.bids, []);
  assert.doesNotMatch(JSON.stringify(hostRoom.state.auction), /"amount"|80/);
  pass('The host’s room shows which teams have bid, with no amounts and no order');
  for (const uid of ['teacher', 'r1', 'b1']) await assertFails(getDoc(doc(uid === 'teacher' ? host : client(uid), `classes/pairs/activities/task_${bids.activityId}/sealed/class`)));
  await assertFails(getDoc(doc(outsider, `classes/pairs/activities/task_${bids.activityId}/sealed/class`)));
  pass('Nobody can read the sealed amounts from a browser: host, either team or an outsider');
  const red2 = await viewOf(bids, 'r2'), blue2 = await viewOf(bids, 'b2');
  assert.deepEqual(red2.state.auction.bids.map(b => [b.team, b.amount]), [['red', 80]]);
  assert.deepEqual(blue2.state.auction.bids.map(b => [b.team, b.amount]), [['blue', 80]]);
  assert.ok(red2.config.items.every(item => !item.verdict && !item.correction), 'verdicts stay with the teacher');
  await assertFails(getDoc(doc(client('r1'), viewPath(bids, 'b1'))));
  await assertFails(getDoc(doc(outsider, viewPath(bids, 'r1'))));
  pass('Each team sees only its own bid; another learner’s view and an outsider are refused');
  // Close, a late bid, then one settlement.
  await command(bids, teacher, { type: 'bidStep', step: 'close' });
  const closedState = (await roomData(bids)).state;
  await assert.rejects(() => personal(bids, 'b2', { type: 'bid', lot: 0, amount: 99 }, closedState), /Bidding has closed for this sentence/);
  pass('A late bid gets “Bidding has closed for this sentence.”');
  await command(bids, teacher, { type: 'bidStep', step: 'reveal' });
  room = await roomData(bids);
  const settled = room.state.auction.ledger[0];
  const sealed = (await runRef(bids).collection('sealed').doc('class').get()).data();
  const first = sealed.bids.slice().sort((x, y) => x.at - y.at)[0].team;
  assert.equal(settled.winner, first); assert.deepEqual(settled.tie.length, 2); assert.equal(settled.paid, 80);
  assert.equal(room.state.auction.balances[first].left, 220);
  assert.equal(room.state.auction.balances[first === 'red' ? 'blue' : 'red'].left, 300);
  await assert.rejects(() => command(bids, teacher, { type: 'bidStep', step: 'reveal' }), /already revealed/);
  assert.deepEqual((await roomData(bids)).state.auction.balances, room.state.auction.balances);
  pass('The tie goes to the bid the server accepted first; it is charged once, even if Reveal is pressed again');
  const afterReveal = await viewOf(bids, 'b2');
  assert.equal(afterReveal.state.auction.ledger[0].bids.length, 2);
  assert.equal(afterReveal.config.items[0].correction, 'If I had known, I’d have come.');
  assert.equal(afterReveal.config.items[1].correction, '');
  pass('After the reveal everyone sees the amounts and the answer for that sentence only');
  await command(bids, teacher, { type: 'bidStep', step: 'next' });
  assert.deepEqual((await runRef(bids).collection('sealed').doc('class').get()).data().bids, []);
  pass('The next sentence starts with no sealed bids and keeps the balances');

  // 4.10 Find your partner: a learner's device has only their own card.
  const partners = await source('findPartner');
  await run(db, teacher, { ...partners, op: 'prepare' });
  room = await roomData(partners);
  for (const [uid] of learners) {
    const view = await viewOf(partners, uid), own = room.state.partners.cards[uid];
    assert.deepEqual(Object.keys(view.state.partners.cards), [uid]);
    assert.deepEqual(view.config.items.map(i => i.id), [own.item]);
    const words = JSON.stringify(view.config), item = room.config.items.find(i => i.id === own.item);
    assert.ok(words.includes(own.side === 'a' ? item.title : item.match), 'the learner’s own half is there');
    assert.ok(!words.includes(own.side === 'a' ? `"${item.match}"` : `"${item.title}"`), 'the other half of the learner’s own card is not');
    for (const other of room.config.items.filter(i => i.id !== own.item)) for (const text of [other.title, other.match]) assert.ok(!JSON.stringify(view).includes(`"${text}"`), `${text} stays off ${uid}’s device`);
  }
  pass('Find your partner: each view holds one card, never another learner’s');
  const ids = learners.map(([uid]) => uid), holder = uid => room.state.partners.cards[uid];
  const partnerOf = uid => ids.find(id => id !== uid && holder(id).item === holder(uid).item);
  const me = ids.find(partnerOf), mine = partnerOf(me);
  await command(partners, as(me), { type: 'propose', to: mine });
  assert.equal((await roomData(partners)).state.partners.matches.length, 0);
  await command(partners, as(mine), { type: 'propose', to: me });
  const matched = (await roomData(partners)).state.partners.matches[0];
  assert.equal(matched.correct, true);
  assert.equal((await viewOf(partners, me)).state.partners.matches[0].correct, true);
  pass('A match counts only when both confirm, and both see at once that it is right');

  // 4.11 Case conference, in the class groups: the evidence and only your own role.
  const conference = await source('caseConference');
  await run(db, teacher, { ...conference, op: 'prepare' });
  for (const [uid, , group] of learners) {
    const view = await viewOf(conference, uid), groupRoom = await roomData(conference, group);
    const own = groupRoom.state.assignments[uid][0];
    assert.deepEqual(view.config.items.map(i => i.id).sort(), ['item-0', own].sort());
    assert.deepEqual(Object.keys(view.state.assignments), [uid]);
  }
  pass('Case conference: each learner’s view has the evidence and their own role only');
  await command(conference, as('r1'), { type: 'caseRecord', decision: 'Hire Maya', reasons: 'She can start on Monday.', version: 0 }, 'red');
  await command(conference, as('r2'), { type: 'caseAgree', version: 1 }, 'red');
  const record = (await roomData(conference, 'red')).state;
  assert.deepEqual([record.caseRecord.decision, record.caseRecord.reasons, record.agreed, record.submitted], ['Hire Maya', 'She can start on Monday.', ['r1', 'r2'], true]);
  assert.equal((await viewOf(conference, 'b1')).state.caseRecord, null, 'another group’s record stays in its own room');
  pass('The group’s decision, reasons and who agreed are saved');

  // 4.09 Compare two accounts, in pairs: a partner's account arrives only when both have handed in.
  const accounts = await source('compareAccounts');
  await run(db, teacher, { ...accounts, op: 'prepare' });
  for (const [n, value] of ['At seven.', 'The park.', 'Pizza.'].entries()) await command(accounts, as('r1'), { type: 'account', itemId: 'item-' + n, value }, 'red');
  await command(accounts, as('r1'), { type: 'handIn' }, 'red');
  assert.doesNotMatch(JSON.stringify(await viewOf(accounts, 'r2')), /At seven|Pizza/);
  for (const [n, value] of ['At eight.', 'The park.', 'Pasta.'].entries()) await command(accounts, as('r2'), { type: 'account', itemId: 'item-' + n, value }, 'red');
  await command(accounts, as('r2'), { type: 'handIn' }, 'red');
  const both = await viewOf(accounts, 'r2');
  assert.equal(both.state.answers.r1['item-0'], 'At seven.');
  assert.doesNotMatch(JSON.stringify(await viewOf(accounts, 'b1')), /At seven|At eight/);
  pass('Compare two accounts: the partner’s account arrives only after both hand in, and never in another pair');
  console.log(`${checks} pair activity service and payload checks passed.`);
} finally {
  await deleteApp(app); await env.cleanup();
}
