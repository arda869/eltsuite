import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// A teacher who plays an activity with one learner (src/communicative/playPartner.ts): sitting down, playing as a player, and getting up
// again without losing anything, in every activity they can play in. The rules that the server keeps: test/play-with-service.mjs.
const b = await build({ stdin: { contents: `export * from './src/communicative/engine'; export { communicativeFixture } from './test/communicative-fixtures'; export { newCommunicativeActivity } from './src/communicative/newActivity'; export { ACTIVITY_LABELS } from './src/communicative/model';
  export { activityProgress, activityResult } from './src/communicative/results';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
const mia = { id: 'mia', name: 'Mia', learnerId: 'lm' }, leo = { id: 'leo', name: 'Leo', learnerId: 'll' }, ann = { id: 'ann', name: 'Ms Ann' }, host = { id: 'ann', teacher: true }, me = (id) => ({ id, teacher: false });
let seed = 7; const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const game = (kind, settings = {}, people = [mia]) => { const c = m.configFromNode(m.communicativeFixture(kind)); Object.assign(c.settings, settings); return { c, s: m.transition(c, m.initialActivity(c, people, random), { type: 'start' }, host, 1000, random) }; };
const sit = (g, at = 2000) => { m.seatMate(g.c, g.s, ann, at, random); g.s.seq++; return g; }, stand = (g, next, at = 3000) => { m.unseatMate(g.c, g.s, at, next, random); if (next) { g.s.people.push(next); g.s.positions[next.id] = 0; } g.s.seq++; return g; };
const act = (g, id, a, at = 2500) => { g.s = m.transition(g.c, g.s, a, me(id), at, random); return g.s; };
const named = (g) => m.currentPerson(g.s).id;
const has = (o, id) => JSON.stringify(o).includes(id);

test('every activity either has a place for a second player or is left as it is', () => {
  const all = Object.keys(m.ACTIVITY_LABELS), not = all.filter((k) => !m.PARTNER_KINDS.includes(k));
  assert.deepEqual(not.sort(), ['bingo', 'caseConference', 'formFill', 'hangman', 'languageMaze', 'logicGrid', 'sealedBids', 'speaking', 'tiles'].sort());
  assert.equal(m.playsForTwo({ type: 'doc', content: [m.communicativeFixture('board')] }), true); assert.equal(m.playsForTwo({ type: 'doc', content: [m.communicativeFixture('tiles')] }), false); assert.equal(m.playsForTwo({ type: 'doc', content: [{ type: 'miniGame' }] }), true);
});
for (const kind of m.PARTNER_KINDS) test(`${kind}: the teacher sits down and gets up, and the learner's side stays as it was`, () => {
  const g = game(kind), before = structuredClone(g.s); sit(g);
  assert.deepEqual(g.s.people.map((p) => [p.id, !!p.teacher]), [['mia', false], ['ann', true]]); assert.throws(() => m.seatMate(g.c, g.s, { id: 'co', name: 'Co' }, 1), /one learner/);
  for (const key of ['answers', 'details', 'found', 'opinions', 'scores', 'completed']) assert.deepEqual(g.s[key]?.mia, before[key]?.mia, key);
  // What each is sent is a player's view: nothing kept aside, and never the other's side of a hidden game.
  for (const id of ['mia', 'ann']) { const v = m.stateForLearner(g.c, g.s, id); assert.equal(v.away, undefined); m.configForLearner(g.c, g.s, id); const other = id === 'mia' ? 'ann' : 'mia';
    for (const key of ['answers', 'cards', 'details', 'hidden', 'foundPoints']) assert.equal(v[key]?.[other], undefined, key);
    if (v.fish) assert.deepEqual(Object.keys(v.fish.hands), [id]); if (v.crossword) assert.deepEqual(Object.keys(v.crossword.roles), [id]); if (v.grid?.ships) assert.deepEqual(v.grid.ships.fleet[m.stateForLearner(g.c, g.s, other).grid.sides.a.who[0] === other ? 'a' : 'b'], []); }
  const again = structuredClone(g); stand(g);
  assert.deepEqual(g.s.people.map((p) => p.id), ['mia']); assert.equal(named(g), 'mia'); assert.equal(g.s.phase, 'running');
  const { away, taken, won, ...rest } = g.s; void taken; void won; assert.ok(away.ann); assert.ok(!has({ ...rest, grid: rest.grid && { ...rest.grid, log: [] } }, 'ann'), 'something still waits for the teacher: ' + JSON.stringify(rest).match(/.{60}ann.{40}/)?.[0]);
  assert.equal(m.stateForLearner(g.c, g.s, 'mia').away, undefined); sit(g); assert.equal(g.s.people.length, 2);
  // A second learner comes: they take the teacher's place.
  const h = again; stand(h, leo); assert.deepEqual(h.s.people.map((p) => p.id), ['mia', 'leo']); const { away: _a, ...left } = h.s; void _a; assert.ok(!has(left, '"ann"'), 'the new learner has not got the place: ' + JSON.stringify(left).match(/.{60}"ann".{40}/)?.[0]);
  m.stateForLearner(h.c, h.s, 'leo');
});
test('board game: they take turns, and the teacher waits like anyone else', () => {
  const g = sit(game('board')); assert.throws(() => act(g, 'ann', { type: 'roll', die: 2 }), /Wait for your turn/);
  act(g, 'mia', { type: 'roll', die: 2 }); act(g, 'ann', { type: 'roll', die: 1 }); assert.throws(() => act(g, 'ann', { type: 'roll', die: 1 }), /Wait for your turn/); const at = g.s.positions.mia;
  stand(g); assert.equal(g.s.positions.mia, at); act(g, 'mia', { type: 'roll', die: 1 }); assert.notEqual(g.s.positions.mia, at); sit(g); assert.ok(g.s.positions.ann > 0, 'the teacher’s counter goes back to where it was');
});
test('Go fish: the teacher takes a computer player’s cards, and gives them back', () => {
  const g = game('goFish'), robots = g.s.fish.seats.filter((x) => x.computer).length, hand = structuredClone(g.s.fish.hands), mine = [...hand.mia]; sit(g);
  assert.equal(g.s.fish.seats.filter((x) => x.computer).length, robots - 1); assert.deepEqual(g.s.fish.hands.mia, mine); assert.deepEqual(g.s.fish.hands.ann, hand[Object.keys(hand)[1]]);
  const dealt = m.transition(g.c, g.s, { type: 'fishDeal' }, host, 2600, random).fish; assert.equal(dealt.seats.length, robots + 1); assert.ok(dealt.hands.ann.length);
  const theirs = [...g.s.fish.hands.ann]; stand(g); const robot = g.s.fish.seats[1]; assert.ok(robot.computer); assert.deepEqual(g.s.fish.hands[robot.id], theirs); assert.equal(new Set(g.s.fish.seats.map((x) => x.id)).size, robots + 1); assert.equal(new Set(g.s.fish.seats.map((x) => x.name)).size, robots + 1);
});
test('Battleships: both place their own ships; when the teacher goes the computer has their sea', () => {
  const g = sit(game('ships')); assert.equal(g.s.grid.step, 'place'); assert.ok(!g.s.grid.sides.b.computer);
  g.s = m.transition(g.c, g.s, { type: 'gridHelp', n: g.s.grid.n }, host, 2600, random); assert.equal(g.s.grid.step, 'fire'); const fleet = structuredClone(g.s.grid.ships.fleet);
  stand(g); assert.ok(g.s.grid.sides.b.computer); assert.deepEqual(g.s.grid.ships.fleet, fleet); assert.equal(g.s.grid.step, 'fire');
  const h = sit(game('ships')); stand(h); assert.ok(h.s.grid.ships.ready.b, 'the computer’s ships are not on the sea'); assert.ok(!h.s.grid.ships.ready.a);
});
test('Dominoes: the teacher’s tiles go to the learner, so the line can be finished', () => {
  const g = game('dominoes', { dominoPlay: 'hands' }), all = g.s.hands.mia.length; sit(g); assert.equal(g.s.hands.mia.length + g.s.hands.ann.length, all); assert.ok(Math.abs(g.s.hands.mia.length - g.s.hands.ann.length) <= 1); stand(g); assert.equal(g.s.hands.mia.length, all);
});
test('Pass and write: the story goes round the two, and on to nobody when the teacher goes', () => {
  const g = sit(game('passWrite')); assert.equal(g.s.stories.length, 2); act(g, 'mia', { type: 'passLine', text: 'It was late.', round: 0 }); assert.equal(g.s.round, 0);
  stand(g); assert.equal(g.s.round, 1, 'the learner waits for a teacher who has gone'); act(g, 'mia', { type: 'passLine', text: 'It rained.', round: 1 }); sit(g); assert.equal(g.s.passOrder.length, 2); assert.equal(g.s.stories.flatMap((x) => x.lines).filter((x) => x.by === 'mia').length, 2);
});
test('Counters: the other player answers about a move, whatever the setting is', () => {
  const g = sit(game('counters', { counterAccept: 'teacher' })), counter = Object.keys(g.s.counters).find((k) => k.startsWith('mia')), to = g.c.items.map((i) => i.id).find((id) => { try { m.transition(g.c, g.s, { type: 'counterPropose', counter, to: id }, me('mia'), 1); return true; } catch { return false; } });
  act(g, 'mia', { type: 'counterPropose', counter, to }); act(g, 'ann', { type: 'counterVote', moveId: g.s.counterMove.id, accept: true }); assert.equal(g.s.counters[counter], to); assert.equal(named(g), 'ann');
});
test('Compare two accounts and Paired crossword: both halves are played by players', () => {
  const g = sit(game('compareAccounts')), values = (t) => Object.fromEntries(g.c.items.map((i) => [i.id, t])); act(g, 'mia', { type: 'handIn', values: values('At six.') }); assert.equal(m.stateForLearner(g.c, g.s, 'ann').answers.mia, undefined); act(g, 'ann', { type: 'handIn', values: values('At ten.') }); assert.ok(m.stateForLearner(g.c, g.s, 'ann').answers.mia);
  const x = sit(game('pairedCrossword')); assert.deepEqual(x.s.crossword.roles, { mia: 'a', ann: 'b' }); act(x, 'ann', { type: 'cwDone' });
});
test('the teacher is never in the progress of the class', () => {
  const g = sit(game('survey')); act(g, 'ann', { type: 'answer', itemId: g.c.items[0].id, value: g.c.items[0].options[0] }); assert.equal(m.activityProgress(g.c, g.s), m.activityProgress(g.c, { ...g.s, people: [mia] }));
});
test('Find someone who: with one other person, their name can be used more than once', () => {
  const g = sit(game('findSomeone', { nameOnce: true })); for (const i of g.c.items.slice(0, 2)) act(g, 'mia', { type: 'answer', itemId: i.id, value: 'ann' });
});
