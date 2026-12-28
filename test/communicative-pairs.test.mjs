// SOW-007: sealed bids, compare two accounts, find your partner and case conference.
// Run with: node --test test/communicative-pairs.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

Error.stackTraceLimit = 0;
const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export * from './src/communicative/results.ts'; export { printActivity } from './src/communicative/print.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { initialActivity, transition, validateActivity, stateForLearner, configForLearner, activityResult, sealRoomState, unsealRoomState, accountWords, sameAccount, accountVerdict, dealPartners, pairJoin, pairShareBlocked, ACTIVITY_KINDS, PAIR_PERSONAL_COMMANDS, auctionOutcome, printActivity, wayOf, settingsForWay } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const teacher = { id: 'teacher', teacher: true };
const as = id => ({ id, teacher: false });
let clock = 1000;
const act = (c, s, a, actor) => transition(c, s, a, actor, ++clock);
const start = (c, people) => transition(c, initialActivity(c, people), { type: 'start' }, teacher, clock);
const json = value => JSON.stringify(value);

// Four teams of two, from the class groups (the service sets teamId from the signed-in learner).
const teamPeople = ['red', 'blue', 'green', 'gold'].flatMap(team => [1, 2].map(n => ({ id: `${team}${n}`, name: `${team} ${n}`, learnerId: `l-${team}${n}`, teamId: team })));
const lots = [
  { id: 'lot1', title: 'If I would have known, I’d have come.', verdict: 'incorrect', correction: 'If I had known, I’d have come.', note: 'An unreal past condition.' },
  { id: 'lot2', title: 'She’s been living here since three years.', verdict: 'incorrect', correction: 'She’s been living here for three years.' },
  { id: 'lot3', title: 'Hardly had we arrived when it started to rain.', verdict: 'correct', correction: '' },
];
const auction = (settings = {}) => ({ id: 'bids', kind: 'sealedBids', instruction: '', items: structuredClone(lots), settings: { mode: 'class', teamScoring: true, teamNames: { red: 'Red', blue: 'Blue', green: 'Green', gold: 'Gold' }, budget: 300, ...settings } });
const host = (c, s, step) => act(c, s, { type: 'bidStep', step }, teacher);
const bid = (c, s, who, amount, lot = s.auction.lot) => act(c, s, { type: 'bid', lot, amount }, as(who));

test('4.08 the four activities are registered activity kinds with personal learner moves', () => {
  for (const kind of ['sealedBids', 'compareAccounts', 'findPartner', 'caseConference']) assert.ok(ACTIVITY_KINDS.includes(kind), kind);
  for (const type of ['bid', 'account', 'handIn', 'propose', 'caseRecord', 'caseAgree']) assert.ok(PAIR_PERSONAL_COMMANDS.includes(type), type);
  assert.ok(!PAIR_PERSONAL_COMMANDS.includes('bidStep'), 'the auction steps are the teacher’s, never personal');
});

test('4.08 a sealed-bids lot needs a verdict and a correction when it is incorrect, and a sensible budget', () => {
  assert.deepEqual(validateActivity(auction()), []);
  const bad = auction({ budget: 0 }); bad.items[0].correction = ''; bad.items[2].verdict = null;
  const fields = validateActivity(bad).map(issue => issue.field);
  assert.ok(fields.includes('budget')); assert.ok(fields.includes('items.0.correction')); assert.ok(fields.includes('items.2.verdict'));
  // The way is the task's Interaction now, worked out for the kind, so a way the kind can't be done falls back.
  assert.equal(wayOf('sealedBids', 'groups', 'groups'), 'class'); assert.equal(settingsForWay('sealedBids', { mode: 'groups' }, wayOf('sealedBids', 'groups', 'groups')).mode, 'class');
});

test('4.08 bids stay private: no amount reaches another team or the host before the reveal', () => {
  const c = auction();
  let s = host(c, start(c, teamPeople), 'open');
  s = bid(c, s, 'blue1', 67);
  for (const other of ['red1', 'green2', 'gold1']) {
    const view = stateForLearner(c, s, other);
    assert.deepEqual(view.auction.submitted, ['blue']);
    assert.deepEqual(view.auction.bids, [], 'another team’s bid is never in a learner’s view');
    assert.doesNotMatch(json(view), /67/);
  }
  // The teammate sees the same receipt.
  assert.equal(stateForLearner(c, s, 'blue2').auction.bids[0].amount, 67);
  // The host's canonical room keeps who has bid, not how much: the amounts are in the server-only part.
  const { state: hostRoom, sealed } = sealRoomState(c, s);
  assert.deepEqual(hostRoom.auction.submitted, ['blue']);
  assert.doesNotMatch(json(hostRoom), /67/);
  assert.equal(sealed.bids[0].amount, 67);
  assert.deepEqual(unsealRoomState(c, hostRoom, sealed).auction.bids, s.auction.bids);
  assert.deepEqual(unsealRoomState(c, hostRoom, { lot: 2, bids: sealed.bids }).auction.bids, [], 'bids for another lot are never joined in');
  // Verdicts and corrections stay with the teacher until a lot is settled.
  const learnerConfig = configForLearner(c, s, 'red1');
  assert.ok(learnerConfig.items.every(item => !item.verdict && !item.correction && !item.note));
  // The submitted list is in team order, never in the order teams bid.
  s = bid(c, s, 'red2', 10);
  assert.deepEqual(stateForLearner(c, s, 'gold1').auction.submitted, ['red', 'blue']);
});

test('4.08 budgets, membership, a second bid, the teacher and a late bid are all refused', () => {
  const c = auction();
  let s = host(c, start(c, teamPeople), 'open');
  for (const amount of [-1, 1.5, 301, Number.NaN, '20']) assert.throws(() => bid(c, s, 'blue1', amount), /whole number from 0 to 300/);
  s = bid(c, s, 'blue1', 61);
  assert.equal(bid(c, s, 'blue2', 61).auction.bids.length, 1, 'the same bid again is not a second bid');
  assert.throws(() => bid(c, s, 'blue2', 62), /already sent its bid/);
  assert.throws(() => act(c, s, { type: 'bid', lot: 0, amount: 5 }, teacher), /Only learners can bid/);
  assert.throws(() => act(c, s, { type: 'bid', lot: 0, amount: 5 }, as('visitor')), /Join this activity/);
  assert.throws(() => act(c, s, { type: 'bidStep', step: 'reveal' }, as('red1')), /teacher runs the auction/);
  assert.throws(() => host(c, s, 'reveal'), /Close bidding/);
  const closed = host(c, s, 'close');
  assert.throws(() => bid(c, closed, 'red1', 99), /Bidding has closed for this sentence/);
  assert.throws(() => bid(c, closed, 'green1', 9, 1), /moved on/);
});

test('4.08 a tie goes to the bid accepted first, each lot is settled once, only the winner pays', () => {
  const c = auction();
  let s = host(c, start(c, teamPeople), 'open');
  s = bid(c, s, 'red1', 80); s = bid(c, s, 'blue1', 80); s = bid(c, s, 'green1', 0);
  s = host(c, host(c, s, 'close'), 'reveal');
  const lot = s.auction.ledger[0];
  assert.equal(lot.winner, 'red'); assert.deepEqual(lot.tie, ['red', 'blue']); assert.equal(lot.paid, 80);
  assert.deepEqual(lot.bids, [{ team: 'red', amount: 80 }, { team: 'blue', amount: 80 }, { team: 'green', amount: 0 }, { team: 'gold', amount: null }], 'a pass (0) and no bid (null) are told apart');
  assert.deepEqual(s.auction.balances.red, { left: 220, stars: 0 }, 'an incorrect sentence still costs the winner, with no star');
  assert.deepEqual(s.auction.balances.blue, { left: 300, stars: 0 });
  assert.throws(() => host(c, s, 'reveal'), /already revealed/);
  // After the reveal everyone sees every amount and the correction for that lot only.
  const view = configForLearner(c, s, 'gold1');
  assert.equal(view.items[0].correction, lots[0].correction); assert.equal(view.items[1].correction, '');
  // The next lot keeps the balances and clears the bids; a team can't bid more than it has left.
  s = host(c, host(c, s, 'next'), 'open');
  assert.equal(s.auction.lot, 1); assert.deepEqual(s.auction.bids, []); assert.deepEqual(s.auction.submitted, []);
  assert.throws(() => bid(c, s, 'red2', 221), /from 0 to 220/);
});

test('4.08 a tie reads the same for the teacher and the learners: two sentences, the winner named', () => {
  const c = auction();
  let s = host(c, start(c, teamPeople), 'open');
  s = bid(c, s, 'red1', 60); s = bid(c, s, 'blue1', 60);
  s = host(c, host(c, s, 'close'), 'reveal');
  const lot = s.auction.ledger[0];
  assert.equal(auctionOutcome(c, s, lot), 'Red bought it for 60. A tie at 60. Red bid first.');
  assert.equal(auctionOutcome(c, s, lot, 'red'), 'Your team bought it for 60. A tie at 60. Your team bid first.');
  assert.equal(auctionOutcome(c, s, lot, 'blue'), 'Red bought it for 60. A tie at 60. Red bid first.');
  const none = { ...lot, winner: null, paid: 0, tie: [] };
  assert.equal(auctionOutcome(c, s, none), 'Nobody bought this sentence.');
});

test('4.08 the team budget sheet prints once, in the lesson, with room for each bid and the points to spend, with no answers', () => {
  for (const sheet of [false, true]) {
  const pieces = printActivity(auction({ printCards: 3 }), { sheet }).filter(x => !x.teacher);
  assert.equal(pieces.length, 1, 'one sheet, however many teams: learners who need more print the page again');
  for (const { html, label } of pieces) {
    assert.equal(label, 'Team budget sheet');
    assert.match(html, /Our bid/); assert.match(html, /We paid/); assert.match(html, /300 points/);
    // The points are coins to cross out, and a worksheet has a line to write a wrong sentence correctly.
    assert.equal((html.match(/<i>10<\/i>/g) ?? []).length, 30); assert.equal(/Choose a wrong sentence\. Write it correctly\./.test(html), sheet);
    for (const lot of lots) { assert.ok(html.includes(lot.title), 'each sentence is on the sheet'); if (lot.correction) assert.ok(!html.includes(lot.correction), 'no correction on a learners’ sheet'); }
  }
  }
});

test('4.08 no sale, a correct purchase earns a star, a spent budget and the end of the auction', () => {
  const c = auction();
  let s = host(c, start(c, teamPeople), 'open');
  s = bid(c, s, 'blue1', 0);
  s = host(c, host(c, s, 'close'), 'reveal');
  assert.equal(s.auction.ledger[0].winner, null, 'nobody bid more than 0: no sale');
  s = host(c, host(c, host(c, host(c, s, 'next'), 'open'), 'close'), 'reveal');
  assert.equal(s.auction.ledger[1].winner, null);
  s = host(c, host(c, s, 'next'), 'open');
  s = bid(c, s, 'blue2', 300);
  s = host(c, host(c, s, 'close'), 'reveal');
  assert.deepEqual(s.auction.balances.blue, { left: 0, stars: 1 });
  assert.equal(s.auction.done, true);
  assert.throws(() => host(c, s, 'next'), /last sentence/);
  const result = activityResult(c, s, 'blue1');
  assert.equal(result.status, 'finished'); assert.ok(result.details.some(d => d.label === 'Stars' && d.value === '1'));
});

test('4.08 without teams each learner bids alone, and a learner who joins late gets the opening budget', () => {
  const people = [{ id: 'a', name: 'Amina' }, { id: 'b', name: 'Ben' }];
  const c = auction({ teamScoring: false, teamNames: undefined });
  let s = host(c, start(c, people), 'open');
  assert.deepEqual(s.auction.teams, ['a', 'b']);
  s.people.push({ id: 'c', name: 'Chen' }); pairJoin(c, s, s.people[2]);
  assert.equal(s.auction.balances.c.left, 300);
  s = bid(c, s, 'c', 50);
  assert.deepEqual(s.auction.submitted, ['c']);
});

const accounts = () => ({ id: 'acc', kind: 'compareAccounts', instruction: '', items: [{ id: 'q1', title: 'What time did you leave?' }, { id: 'q2', title: 'Where did you eat?' }], settings: { mode: 'groups' } });
const pair = [{ id: 'a', name: 'Amina' }, { id: 'b', name: 'Ben' }];

test('4.09 partners answer separately; nobody sees the other account until both hand in', () => {
  const c = accounts();
  assert.deepEqual(validateActivity(c), []);
  // The way is the task's Interaction now, worked out for the kind, so a way the kind can't be done falls back.
  assert.equal(wayOf('compareAccounts', 'class', 'class'), 'groups'); assert.equal(settingsForWay('compareAccounts', { mode: 'class' }, 'groups').mode, 'groups');
  let s = start(c, pair);
  s = act(c, s, { type: 'account', itemId: 'q1', value: 'At half past seven.' }, as('a'));
  assert.throws(() => act(c, s, { type: 'handIn' }, as('a')), /every question/);
  s = act(c, s, { type: 'account', itemId: 'q2', value: 'At the station café.' }, as('a'));
  s = act(c, s, { type: 'handIn' }, as('a'));
  assert.throws(() => act(c, s, { type: 'account', itemId: 'q1', value: 'At eight.' }, as('a')), /handed in/);
  s = act(c, s, { type: 'account', itemId: 'q1', value: 'At eight o’clock.' }, as('b'));
  const early = stateForLearner(c, s, 'b');
  assert.deepEqual(Object.keys(early.answers), ['b'], 'Ben can’t read Amina’s account yet');
  assert.doesNotMatch(json(early), /half past seven|station/);
  assert.deepEqual(early.completed, ['a'], 'Ben can see that Amina has handed in');
  s = act(c, s, { type: 'account', itemId: 'q2', value: 'At the station café.' }, as('b'));
  s = act(c, s, { type: 'handIn' }, as('b'));
  const both = stateForLearner(c, s, 'b');
  assert.equal(both.answers.a.q1, 'At half past seven.'); assert.equal(both.answers.b.q1, 'At eight o’clock.');
  assert.throws(() => act(c, s, { type: 'changeAccount' }, as('a')), /compare the two accounts/);
  assert.equal(activityResult(c, s, 'a').status, 'finished');
});

test('4.09 handing in can carry the answers typed on the screen in one move', () => {
  const c = accounts();
  let s = start(c, pair);
  assert.throws(() => act(c, s, { type: 'handIn', values: { q1: 'At seven.', q2: '  ' } }, as('a')), /every question/);
  assert.throws(() => act(c, s, { type: 'handIn', values: { q1: 'At seven.', q2: 'At the café.', other: 'Not a question' } }, as('a')), /up to 1,000/);
  s = act(c, s, { type: 'handIn', values: { q1: 'At seven.', q2: 'At the café.' } }, as('a'));
  assert.deepEqual(s.answers.a, { q1: 'At seven.', q2: 'At the café.' });
  assert.deepEqual(s.completed, ['a']);
  assert.throws(() => act(c, s, { type: 'handIn', values: { q1: 'At eight.' } }, as('a')), /handed in/);
});

test('4.09 differences are marked word by word, ignoring case and punctuation', () => {
  assert.deepEqual(accountWords('At half past seven.', ['at eight o’clock']).filter(w => w.different).map(w => w.text), ['half', 'past', 'seven.']);
  assert.ok(sameAccount(['At the station café.', 'at the Station café']));
  assert.ok(!sameAccount(['At 7.30', 'At 8']));
  // Nothing is called Different before both partners have answered.
  assert.equal(accountVerdict(['', '']), null);
  assert.equal(accountVerdict(['At 8', '']), null);
  assert.equal(accountVerdict(['At 7.30', 'At 8']), 'different');
  assert.equal(accountVerdict(['At 8', 'at 8.']), 'same');
  assert.ok(sameAccount(['At 7.30', 'at 730']));
});

const partnerCards = () => ({ id: 'fp', kind: 'findPartner', instruction: '', items: [{ id: 'p1', title: 'fall', match: 'asleep' }, { id: 'p2', title: 'make', match: 'a mistake' }, { id: 'p3', title: 'take', match: 'a photo' }], settings: { mode: 'class' } });
const six = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ id, name: id.toUpperCase() }));

test('4.10 everyone gets one private half; a match counts only when both confirm', () => {
  const c = partnerCards();
  assert.deepEqual(validateActivity(c), []);
  let s = start(c, six);
  const cards = s.partners.cards;
  assert.equal(Object.keys(cards).length, 6);
  for (const item of ['p1', 'p2', 'p3']) assert.deepEqual(Object.values(cards).filter(x => x.item === item).map(x => x.side).sort(), ['a', 'b']);
  // A learner's device has only their own card: no other card, item or side.
  const me = Object.keys(cards)[0], view = stateForLearner(c, s, me), seen = configForLearner(c, s, me);
  assert.deepEqual(Object.keys(view.partners.cards), [me]);
  assert.equal(seen.items.length, 1); assert.equal(seen.items[0].id, cards[me].item);
  assert.equal(cards[me].side === 'a' ? seen.items[0].match : seen.items[0].title, '', 'only my half is on my device');
  const partner = Object.keys(cards).find(id => id !== me && cards[id].item === cards[me].item);
  const wrong = Object.keys(cards).find(id => id !== me && cards[id].item !== cards[me].item);
  s = act(c, s, { type: 'propose', to: wrong }, as(me));
  assert.equal(s.partners.matches.length, 0, 'one side choosing is not a match');
  assert.equal(stateForLearner(c, s, wrong).partners.proposals[me], wrong, 'the learner asked can see the request');
  assert.deepEqual(stateForLearner(c, s, partner).partners.proposals, {}, 'others can’t see who asked whom');
  s = act(c, s, { type: 'propose', to: me }, as(wrong));
  assert.equal(s.partners.matches.length, 1);
  assert.equal(s.partners.matches[0].correct, false);
  assert.equal(stateForLearner(c, s, me).partners.matches[0].correct, false, 'both partners see straight away that it is wrong');
  assert.equal(stateForLearner(c, s, partner).partners.matches[0].correct, undefined, 'others see who is taken, not whether it is right');
  assert.equal(Object.keys(stateForLearner(c, s, me).partners.cards).length, 2, 'matched partners see each other’s card');
  assert.throws(() => act(c, s, { type: 'propose', to: partner }, as(me)), /already have a partner/);
  // A wrong match can be opened again by either partner, or by the teacher.
  s = act(c, s, { type: 'reopenMatch' }, as(wrong));
  assert.equal(s.partners.matches.length, 0);
  s = act(c, s, { type: 'propose', to: partner }, as(me));
  s = act(c, s, { type: 'propose', to: me }, as(partner));
  assert.equal(s.partners.matches[0].correct, true);
  assert.equal(activityResult(c, s, me).correct, true);
  const teacherReopen = act(c, s, { type: 'reopenMatch', matchId: s.partners.matches[0].id }, teacher);
  assert.equal(teacherReopen.partners.matches.length, 0);
});

test('4.10 pairs made only of pictures are valid when the pictures differ', () => {
  const pic = n => ({ src: `https://example.com/half-${n}.png`, alt: `Half ${n}` });
  const c = { ...partnerCards(), items: [1, 2, 3].map(n => ({ id: 'p' + n, title: '', match: '', picture: pic(n), matchPicture: pic(n + 10) })) };
  assert.deepEqual(validateActivity(c), []);
  const same = { ...c, items: c.items.map(item => ({ ...item, picture: pic(1), matchPicture: pic(11) })) };
  assert.ok(validateActivity(same).some(issue => /each pair different/.test(issue.message)));
});

test('4.10 an odd number makes one group of three, and a late learner gets the missing half', () => {
  const c = partnerCards();
  const five = six.slice(0, 5);
  const cards = dealPartners(c, five, () => 0.42);
  const firstItem = Object.values(cards).filter(x => x.side === 'a')[0].item;
  assert.equal(Object.values(cards).filter(x => x.item === firstItem).length >= 2, true);
  let s = start(c, five);
  const byItem = {};
  for (const [id, card] of Object.entries(s.partners.cards)) (byItem[card.item] ??= []).push([id, card.side]);
  const trio = Object.values(byItem).find(list => list.length === 3);
  assert.ok(trio, 'one half is dealt twice');
  const [a] = trio.find(([, side]) => side === 'a'), [b1, b2] = trio.filter(([, side]) => side === 'b').map(([id]) => id);
  s = act(c, s, { type: 'propose', to: a }, as(b1));
  s = act(c, s, { type: 'propose', to: b1 }, as(a));
  s = act(c, s, { type: 'propose', to: a }, as(b2));
  s = act(c, s, { type: 'propose', to: b2 }, as(a));
  assert.deepEqual(s.partners.matches[0].people.sort(), [a, b1, b2].sort());
  assert.equal(s.partners.matches[0].correct, true);
  // A learner who joins late gets a card too.
  const late = { id: 'z', name: 'Zoe' }; s.people.push(late); pairJoin(c, s, late);
  assert.ok(s.partners.cards.z);
});

const caseFile = () => ({ id: 'case', kind: 'caseConference', instruction: '', items: [
  { id: 'e1', title: 'Attendance', cardType: 'evidence' },
  { id: 'r1', title: 'Head teacher', cardType: 'role' },
  { id: 'r2', title: 'Parent', cardType: 'role' },
  { id: 'r3', title: 'School nurse', cardType: 'role' },
], settings: { mode: 'groups', caseQuestion: 'Who should get the job?', caseOptions: ['Hire Maya', 'Hire Tom'] } });
const group = [{ id: 'a', name: 'Amina' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Chen' }];

test('4.11 each learner sees the shared evidence and only their own role', () => {
  const c = caseFile();
  assert.deepEqual(validateActivity(c), []);
  assert.ok(validateActivity({ ...c, items: c.items.slice(0, 2) }).some(issue => issue.field === 'items'));
  const s = start(c, group);
  const roles = group.map(p => s.assignments[p.id][0]);
  assert.equal(new Set(roles).size, 3, 'three learners, three different roles');
  for (const p of group) {
    const config = configForLearner(c, s, p.id), state = stateForLearner(c, s, p.id);
    assert.deepEqual(config.items.map(i => i.id).sort(), ['e1', s.assignments[p.id][0]].sort());
    assert.deepEqual(Object.keys(state.assignments), [p.id]);
  }
  const revealed = transition(c, s, { type: 'reveal' }, teacher, ++clock);
  assert.equal(configForLearner(c, revealed, 'a').items.length, 4);
  assert.equal(Object.keys(stateForLearner(c, revealed, 'a').assignments).length, 3);
});

test('4.11 the group’s decision, reasons and who agreed are saved', () => {
  const c = caseFile();
  let s = start(c, group);
  assert.throws(() => act(c, s, { type: 'caseRecord', decision: 'Hire Sam', reasons: 'x', version: 0 }, as('a')), /one of the decisions/);
  assert.throws(() => act(c, s, { type: 'caseRecord', decision: 'Hire Maya', reasons: '', version: 0 }, as('a')), /reason/);
  s = act(c, s, { type: 'caseRecord', decision: 'Hire Maya', reasons: 'She has the most experience.', version: 0 }, as('a'));
  assert.deepEqual(s.agreed, ['a']);
  assert.throws(() => act(c, s, { type: 'caseRecord', decision: 'Hire Tom', reasons: 'Cheaper.', version: 0 }, as('b')), /just changed the record/);
  assert.throws(() => act(c, s, { type: 'caseAgree', version: 0 }, as('b')), /record has changed/);
  s = act(c, s, { type: 'caseAgree', version: 1 }, as('b'));
  s = act(c, s, { type: 'caseAgree', version: 1 }, as('c'));
  assert.equal(s.submitted, true);
  assert.deepEqual(s.caseRecord, { decision: 'Hire Maya', reasons: 'She has the most experience.', by: 'a', version: 1 });
  const result = activityResult(c, s, 'b');
  assert.equal(result.status, 'finished');
  assert.ok(result.details.some(d => d.label === 'Agreed' && d.value === 'Amina, Ben, Chen'));
  // A change starts the agreement again, with the writer agreeing.
  s = act(c, s, { type: 'caseRecord', decision: 'Hire Tom', reasons: 'Cheaper.', version: 1 }, as('b'));
  assert.deepEqual(s.agreed, ['b']); assert.equal(s.submitted, false);
  assert.throws(() => act(c, s, { type: 'caseRecord', decision: 'Hire Tom', reasons: 'x', version: 2 }, teacher), /Only learners/);
});

test('4.09–4.11 a learner’s own answers, card or role can’t be shared with the class before the reveal', () => {
  const a = accounts();
  let s = start(a, pair);
  assert.match(pairShareBlocked(a, s, 'a'), /one learner’s answers/);
  for (const who of ['a', 'b']) {
    for (const itemId of ['q1', 'q2']) s = act(a, s, { type: 'account', itemId, value: 'At eight.' }, as(who));
    if (who === 'a') { s = act(a, s, { type: 'handIn' }, as('a')); assert.match(pairShareBlocked(a, s, 'a'), /one learner’s answers/, 'Ben has not handed in yet'); }
  }
  s = act(a, s, { type: 'handIn' }, as('b'));
  assert.equal(pairShareBlocked(a, s, 'a'), null, 'Now you can compare the two accounts');

  const f = partnerCards();
  s = start(f, six);
  for (const p of six) assert.match(pairShareBlocked(f, s, p.id), /own card/);
  s = act(f, s, { type: 'reveal' }, teacher);
  for (const p of six) assert.equal(pairShareBlocked(f, s, p.id), null);

  const k = caseFile();
  s = start(k, group);
  for (const p of group) assert.match(pairShareBlocked(k, s, p.id), /own role/);
  s = act(k, s, { type: 'reveal' }, teacher);
  for (const p of group) assert.equal(pairShareBlocked(k, s, p.id), null);

  // Sealed bids: the amounts are never in the room a screen is shared from, so there is nothing to hold back.
  const b = auction();
  s = host(b, start(b, teamPeople), 'open');
  s = bid(b, s, 'red1', 120);
  const { state: shared } = sealRoomState(b, s);
  assert.equal(pairShareBlocked(b, shared, 'red1'), null);
  assert.doesNotMatch(json(stateForLearner(b, shared, 'red1')), /120/, 'the screen that would be shared holds no bid');
});

// The way an activity is done (from the task's Interaction) has its own file, run with this one.
await import('./communicative-way.test.mjs');
// What the card beside an activity tells a learner to do at each stage, run with this one too.
await import('./communicative-what-now.test.mjs');
