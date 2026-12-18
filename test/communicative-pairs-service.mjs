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
// “Share screen with class” puts one learner's view where every learner in the class can read it.
const share = (d, learnerUid, roomId = 'class') => run(db, teacher, { ...d, op: 'spotlight', roomId, learnerUid, confirmPrivate: true });
const sharedScreen = async uid => (await getDoc(doc(client(uid), 'classes/pairs/live/state'))).data()?.spotlight ?? null;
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
  for (const [uid] of learners) await assert.rejects(() => share(partners, uid), /own card/);
  assert.equal(await sharedScreen('b2'), null);
  pass('A learner’s card can’t be shared with the class before the matches are shown');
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
  for (const [uid, , group] of learners) await assert.rejects(() => share(conference, uid, group), /own role/);
  assert.equal(await sharedScreen('b2'), null);
  pass('A learner’s role can’t be shared with the class before the roles are shown');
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
  for (const uid of ['r1', 'r2']) await assert.rejects(() => share(accounts, uid, 'red'), /one learner’s answers/);
  assert.equal(await sharedScreen('r2'), null, 'no account reached the class before both handed in');
  for (const [n, value] of ['At eight.', 'The park.', 'Pasta.'].entries()) await command(accounts, as('r2'), { type: 'account', itemId: 'item-' + n, value }, 'red');
  await command(accounts, as('r2'), { type: 'handIn' }, 'red');
  const both = await viewOf(accounts, 'r2');
  assert.equal(both.state.answers.r1['item-0'], 'At seven.');
  assert.doesNotMatch(JSON.stringify(await viewOf(accounts, 'b1')), /At seven|At eight/);
  pass('Compare two accounts: the partner’s account arrives only after both hand in, and never in another pair');
  await share(accounts, 'r1', 'red');
  assert.equal((await sharedScreen('b1')).activity.state.answers.r1['item-0'], 'At seven.');
  await root.collection('live').doc('state').update({ spotlight: null });
  pass('An account can’t be shared with the class until the pair has handed in; then it can');

  // 4.12 Back to the board: the guesser's device never has the word; only the teacher shows it and scores.
  const boardGame = await source('backToBoard');
  await run(db, teacher, { ...boardGame, op: 'prepare' });
  room = await roomData(boardGame);
  const boardWords = room.config.items.map(i => i.title);
  const checkBoard = async () => {
    const state = (await roomData(boardGame)).state, current = room.config.items[state.board.at].title, covered = state.board.shown === false;
    for (const [uid] of learners) {
      const view = JSON.stringify(await viewOf(boardGame, uid));
      for (const word of boardWords) {
        const shown = view.includes(`"${word}"`);
        if (covered || uid === state.board.guesser || word !== current) assert.ok(!shown, `${word} stays off ${uid}’s device`);
        else assert.ok(shown, `${uid} sees the word to explain`);
      }
    }
    return state;
  };
  let boardState = await checkBoard();
  const firstGuesser = boardState.board.guesser;
  assert.equal(boardState.board.shown, false);
  await assert.rejects(() => command(boardGame, as('b1'), { type: 'boardShow', at: 0 }), /Your teacher shows the word/);
  await assert.rejects(() => command(boardGame, teacher, { type: 'boardGot', at: 0 }), /Show the word first/);
  pass('Back to the board: the word starts covered, on no learner’s device, and only the teacher can show it');
  await command(boardGame, teacher, { type: 'boardShow', at: 0 });
  boardState = await checkBoard();
  assert.equal(boardState.board.shown, true);
  for (const uid of ['teacher', 'r1']) await assertFails(getDoc(doc(uid === 'teacher' ? outsider : client(uid), `classes/pairs/activities/task_${boardGame.activityId}/rooms/class`)));
  pass('Back to the board: the guesser’s view has no word, the others only the word to explain, and the room stays with the teacher');
  for (const [uid] of learners.filter(([uid]) => uid !== firstGuesser)) await assert.rejects(() => share(boardGame, uid), /guesser would see it/);
  assert.equal(await sharedScreen(firstGuesser), null);
  await share(boardGame, firstGuesser);
  const onEveryDevice = JSON.stringify(await sharedScreen(firstGuesser));
  for (const word of boardWords) assert.ok(!onEveryDevice.includes(`"${word}"`), `${word} is not in the shared screen`);
  await root.collection('live').doc('state').update({ spotlight: null });
  pass('Only the guesser’s screen can be shared with the class, and it has no word');
  await assert.rejects(() => command(boardGame, as('b1'), { type: 'boardGot', at: 0 }), /Your teacher keeps the score/);
  await assert.rejects(() => command(boardGame, as(firstGuesser), { type: 'boardGuesser', to: 'b2' }), /Your teacher chooses who guesses/);
  await command(boardGame, teacher, { type: 'boardGot', at: 0 });
  boardState = await checkBoard();
  const secondGuesser = boardState.board.guesser;
  assert.notEqual(secondGuesser, firstGuesser);
  assert.equal(boardState.board.shown, false, 'the next word waits until the new guesser has turned away');
  assert.equal(Object.values(boardState.board.scores).reduce((a, b) => a + b, 0), 1);
  await command(boardGame, teacher, { type: 'boardShow', at: 1 });
  await command(boardGame, teacher, { type: 'boardSkip', at: 1 });
  boardState = await checkBoard();
  assert.deepEqual([boardState.board.guesser, boardState.board.at, boardState.board.shown], [secondGuesser, 2, true], 'a skip keeps the guesser, so the next word shows');
  // The third word is showing, so the learner who takes over has seen it: it is skipped and the fourth waits, covered.
  const thirdGuesser = secondGuesser === 'b2' ? 'b1' : 'b2';
  await command(boardGame, teacher, { type: 'boardGuesser', to: thirdGuesser });
  boardState = await checkBoard();
  assert.equal(boardState.board.guesser, thirdGuesser);
  assert.deepEqual(boardState.board.turns.map(t => t.result), ['got', 'skipped', 'skipped']);
  assert.deepEqual([boardState.board.at, boardState.board.shown], [3, false]);
  await command(boardGame, teacher, { type: 'boardShow', at: 3 });
  boardState = await checkBoard();
  pass('Only the teacher scores, skips and changes the guesser; a new guesser never gets a word they could have seen');

  // 4.13 Paired crossword, in the class groups: A has the across words, B the down words, until the reveal.
  const crossword = await source('pairedCrossword');
  await run(db, teacher, { ...crossword, op: 'prepare' });
  const titleOf = new Map((await roomData(crossword, 'red')).config.items.map(i => [i.id, i.title]));
  for (const [uid, , group] of learners) {
    const groupRoom = await roomData(crossword, group), role = groupRoom.state.crossword.roles[uid];
    const mine = groupRoom.state.crossword.slots.filter(slot => slot.dir === (role === 'a' ? 'across' : 'down')).map(slot => slot.item);
    const view = await viewOf(crossword, uid), text = JSON.stringify(view);
    assert.deepEqual(Object.keys(view.state.crossword.roles), [uid]);
    assert.deepEqual(view.config.items.map(i => i.id).sort(), mine.sort());
    for (const [id, word] of titleOf) assert.equal(text.includes(`"${word}"`), mine.includes(id), `${word} on ${uid}’s device`);
  }
  pass('Paired crossword: learner A’s view has only the across words, learner B’s only the down words');
  for (const [uid, , group] of learners) await assert.rejects(() => share(crossword, uid, group), /half of the crossword/);
  assert.equal(await sharedScreen('r1'), null);
  const redRoom = (await roomData(crossword, 'red')).state, aLearner = Object.keys(redRoom.crossword.roles).find(id => redRoom.crossword.roles[id] === 'a');
  const bLearner = Object.keys(redRoom.crossword.roles).find(id => id !== aLearner);
  const cellsOf = dir => redRoom.crossword.slots.filter(slot => slot.dir === dir).flatMap(slot => Array.from({ length: slot.len }, (_, n) => dir === 'across' ? `${slot.row},${slot.col + n}` : `${slot.row + n},${slot.col}`));
  const openCell = cellsOf('down').find(cell => !cellsOf('across').includes(cell));
  await personal(crossword, aLearner, { type: 'cwFill', cells: { [openCell]: 'Q' } }, redRoom, 'red');
  assert.equal((await roomData(crossword, 'red')).state.answers[aLearner][openCell], 'Q');
  assert.doesNotMatch(JSON.stringify((await viewOf(crossword, bLearner)).state.answers ?? {}), /"Q"/);
  pass('What a learner types stays in their own view');
  await command(crossword, teacher, { type: 'reveal' }, 'red');
  const revealed = JSON.stringify(await viewOf(crossword, aLearner));
  for (const word of titleOf.values()) assert.ok(revealed.includes(`"${word}"`), `${word} after the reveal`);
  const blueRoom = (await roomData(crossword, 'blue')).state, blueView = await viewOf(crossword, 'b1');
  assert.equal(blueView.config.items.length, blueRoom.crossword.slots.filter(slot => slot.dir === (blueRoom.crossword.roles.b1 === 'a' ? 'across' : 'down')).length);
  pass('After the teacher shows both halves, the pair sees every word; another pair still has only its own half');
  await assert.rejects(() => share(crossword, 'b1', 'blue'), /half of the crossword/);
  await share(crossword, aLearner, 'red');
  assert.equal((await sharedScreen('b1')).activity.config.items.length, titleOf.size);
  await root.collection('live').doc('state').update({ spotlight: null });
  pass('Half a crossword can’t be shared with the class; after the reveal the whole one can');

  // 4.14 Hangman, whole class: the word reaches devices only once it is finished.
  const hang = await source('hangman');
  await run(db, teacher, { ...hang, op: 'prepare' });
  const noWords = async (words) => { for (const [uid] of learners) { const text = JSON.stringify(await viewOf(hang, uid)); for (const word of words) assert.ok(!text.toLowerCase().includes(word), `${word} stays off ${uid}’s device`); } };
  await noWords(['airport', 'ice cream', 'ticket']);
  let hangView = await viewOf(hang, 'r1');
  assert.equal(hangView.state.hangman.pattern.length, 7);
  assert.equal(hangView.config.items[0].clue, 'A place where planes land.');
  pass('Hangman: learners get the clue and the letter spaces, never the word');
  const hangState = (await roomData(hang)).state;
  await personal(hang, 'r1', { type: 'hangSuggest', letter: 'R', at: 0 }, hangState);
  await personal(hang, 'b1', { type: 'hangSuggest', letter: 'T', at: 0 }, hangState);
  assert.deepEqual(Object.keys((await viewOf(hang, 'r1')).state.hangman.suggestions), ['r1']);
  assert.equal(Object.keys((await roomData(hang)).state.hangman.suggestions).length, 2);
  await assert.rejects(() => command(hang, as('r2'), { type: 'hangGuess', letter: 'A', at: 0 }), /Suggest a letter/);
  pass('In class mode learners suggest letters, see only their own suggestion, and can’t play one');
  await share(hang, 'r1');
  const hangShared = JSON.stringify(await sharedScreen('b2')).toLowerCase();
  for (const word of ['airport', 'ice cream', 'ticket']) assert.ok(!hangShared.includes(word), `${word} is not in the shared screen`);
  await root.collection('live').doc('state').update({ spotlight: null });
  pass('A shared hangman screen has the letter spaces and the clue, never the word');
  await command(hang, teacher, { type: 'hangGuess', letter: 'R', at: 0 });
  hangView = await viewOf(hang, 'b2');
  assert.deepEqual(hangView.state.hangman.pattern, ['', '', 'r', '', '', 'r', '']);
  await noWords(['airport']);
  await command(hang, teacher, { type: 'hangShow', at: 0 });
  assert.ok(JSON.stringify(await viewOf(hang, 'b2')).includes('"airport"'));
  await noWords(['ice cream', 'ticket']);
  pass('The teacher’s letter fills the spaces; the word arrives when it is shown, and the next words stay away');
  console.log(`${checks} pair activity service and payload checks passed.`);
} finally {
  await deleteApp(app); await env.cleanup();
}
