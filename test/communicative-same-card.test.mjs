// Cards that say the same are the same card, in every game; what a learner who joins late gets; what a paper copy
// does with an activity that isn't ready; and the answer key. Run: node --test test/communicative-same-card.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const bundle = await build({ stdin: { contents: "export * from './src/communicative/engine.ts'; export { activityResult } from './src/communicative/results.ts'; export { printActivity } from './src/communicative/print.ts'; export { activityAnswerKey } from './src/communicative/answerKey.ts'; export * from './src/communicative/sameCard.ts'; export { saidBy } from './src/communicative/gridgame/game.ts'; export { snapMatches } from './src/communicative/snap.ts'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', external: ['firebase/*'], loader: { '.css': 'empty', '.svg': 'dataurl' }, define: { 'import.meta.env': '{}' }, logLevel: 'silent' });
const E = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const people = ['a', 'b', 'c'].map(id => ({ id, name: id.toUpperCase() })), teacher = { id: 't', teacher: true };
const PREPS = [['depend', 'on'], ['rely', 'on'], ['listen', 'to'], ['wait', 'for']];
const config = (kind, rows, settings = {}) => ({ id: 'x', kind, instruction: '', items: rows.map(([title, match], n) => ({ id: 'i' + n, title, match, content: [] })), settings: { mode: 'class', ...settings } });
const rand = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const start = (c, who = people, seed = 7) => E.transition(c, E.initialActivity(c, who, rand(seed)), { type: 'start' }, teacher, 1, rand(seed + 1));
const cardOf = (s, item, side) => Object.entries(s.deckMap).find(([, f]) => f.itemId === item && f.side === side)[0];

test('Pelmanism: a word on two pairs matches either of them', () => {
  const c = config('memory', PREPS); let s = start(c);
  s = E.transition(c, s, { type: 'flip', cardId: cardOf(s, 'i0', 'a') }, { id: 'a' }, 2); s = E.transition(c, s, { type: 'flip', cardId: cardOf(s, 'i1', 'b') }, { id: 'a' }, 3);
  assert.equal(s.scores.a, 1); assert.deepEqual(s.faceUp, []);
  // The two cards stay up for everyone, and the other “on” is still there to find.
  assert.equal(Object.keys(E.stateForLearner(c, s, 'b').deckMap).length, 2);
  s = E.transition(c, s, { type: 'flip', cardId: cardOf(s, 'i1', 'a') }, { id: 'a' }, 4); s = E.transition(c, s, { type: 'flip', cardId: cardOf(s, 'i0', 'b') }, { id: 'a' }, 5);
  assert.equal(s.scores.a, 2); assert.equal(s.phase, 'running'); assert.equal(E.activityResult(c, s, 'a').done, 2);
  assert.throws(() => E.transition(c, s, { type: 'flip', cardId: cardOf(s, 'i0', 'b') }, { id: 'a' }, 6), /face-down/);
});
test('Pelmanism ends when no two cards left are a pair', () => {
  // big – large, big – huge, tall – large: taking big – large twice leaves huge and tall.
  const c = config('memory', [['big', 'large'], ['big', 'huge'], ['tall', 'large']]); let s = start(c);
  for (const id of [cardOf(s, 'i0', 'a'), cardOf(s, 'i0', 'b'), cardOf(s, 'i1', 'a'), cardOf(s, 'i2', 'b')]) s = E.transition(c, s, { type: 'flip', cardId: id }, { id: 'a' }, 2);
  assert.equal(s.scores.a, 2); assert.equal(s.phase, 'ended');
});
test('A Pelmanism game begun before this change goes on', () => {
  const c = config('memory', PREPS); let s = start(c); delete s.taken; s.won = { i2: 'b' }; s.scores = { b: 1 };
  assert.equal(E.cardWonBy(s, cardOf(s, 'i2', 'a')), 'b');
  for (const [item, side] of [['i3', 'a'], ['i3', 'b']]) s = E.transition(c, s, { type: 'flip', cardId: cardOf(s, item, side) }, { id: 'a' }, 2);
  assert.equal(E.cardWonBy(s, cardOf(s, 'i2', 'a')), 'b'); assert.equal(E.cardWonBy(s, cardOf(s, 'i3', 'a')), 'a'); assert.equal(E.activityResult(c, s, 'b').done, 1);
});
test('Strips with the same words are in the right order either way round', () => {
  const c = config('strips', [['Hello.'], ['How are you?'], ['Fine.'], ['How are you?'], ['Fine.']]); let s = start(c);
  const check = ids => E.transition(c, E.transition(c, s, { type: 'order', ids }, { id: 'a' }, 2), { type: 'check' }, { id: 'a' }, 3).correct;
  assert.equal(check(['i0', 'i3', 'i4', 'i1', 'i2']), true); assert.equal(check(['i0', 'i1', 'i3', 'i2', 'i4']), false);
});
test('Dominoes: any tile whose words fit is taken, and the line always finishes', () => {
  const sets = [PREPS, [['big', 'large'], ['big', 'huge'], ['tall', 'large'], ['old', 'new']], [['a', 'x'], ['b', 'x'], ['c', 'x'], ['d', 'y'], ['e', 'y'], ['f', 'z']]];
  for (const rows of sets) for (const play of ['hands', 'team', 'solo']) for (let seed = 1; seed < 60; seed++) {
    const c = config('dominoes', rows, { mode: 'groups', dominoPlay: play }); let s = start(c, people.slice(0, 2), seed); const r = rand(seed * 31);
    for (let guard = 0; s.phase === 'running'; guard++) {
      assert.ok(guard < 60, `${play} ${seed} stops: ${JSON.stringify([s.line, s.lines, s.hands])}`);
      const who = play === 'hands' ? s.people[s.turn].id : ['a', 'b'].filter(id => s.hands[id].length && !s.finished.includes(id))[0];
      const line = play === 'solo' ? s.lines[who] : s.line, moves = s.hands[who].flatMap(id => [['end', E.tilesJoin(c.items, line.at(-1), id)], ['start', E.tilesJoin(c.items, id, line[0])]].filter(m => m[1]).map(m => [id, m[0]]));
      if (moves.length) { const [tileId, end] = moves[Math.floor(r() * moves.length)]; s = E.transition(c, s, { type: 'place', tileId, end }, { id: who }, 2); }
      else if (play === 'hands') s = E.transition(c, s, { type: 'pass' }, { id: who }, 2);
      else { const other = ['a', 'b'].find(id => id !== who); const m = play === 'team' && s.hands[other].flatMap(id => [E.tilesJoin(c.items, line.at(-1), id) && [id, 'end'], E.tilesJoin(c.items, id, line[0]) && [id, 'start']].filter(Boolean))[0]; assert.ok(m, `${play} ${seed} has no move`); s = E.transition(c, s, { type: 'place', tileId: m[0], end: m[1] }, { id: other }, 2); }
    }
    assert.equal(s.correct, true);
    if (rows === PREPS) for (const line of play === 'solo' ? Object.values(s.lines) : [s.line]) { assert.equal(line.length, 4); assert.equal(E.checkDominoes(c.items, line), true); }
  }
  assert.equal(E.checkDominoes(config('dominoes', PREPS).items, ['i3', 'i1', 'i2']), false);
});
test('A tile that doesn’t fit is still refused', () => {
  const c = config('dominoes', PREPS, { mode: 'groups', dominoPlay: 'team' }), s = start(c, people.slice(0, 1));
  const line = s.line[0], wrong = s.hands.a.find(id => !E.tilesJoin(c.items, line, id));
  assert.throws(() => E.transition(c, s, { type: 'place', tileId: wrong, end: 'end' }, { id: 'a' }, 2), /doesn’t fit/);
});
test('Bingo: a square is called when its words are, whichever card of the list they came from', () => {
  const words = Array.from({ length: 11 }, (_, n) => ['w' + n]); words[1] = ['w0'];
  const c = config('bingo', words, { gridSize: 3 }); let s = start(c); s.cards.a = ['i0', 'i2', 'i3', 'i4', 'i5', 'i6', 'i7', 'i8', 'i9'];
  for (const itemId of ['i1', 'i2', 'i3']) s = E.transition(c, s, { type: 'call', itemId }, teacher, 2);
  for (const itemId of ['i0', 'i2', 'i3']) s = E.transition(c, s, { type: 'mark', itemId }, { id: 'a' }, 2);
  assert.equal(E.transition(c, s, { type: 'claim' }, { id: 'a' }, 3).claims.a.valid, true);
  assert.ok(E.activityResult(c, s, 'a').details.every(d => d.correct));
});
test('Find your partner: the same words are the right partner', () => {
  const c = config('findPartner', PREPS); let s = start(c, [...people, { id: 'd', name: 'D' }]);
  s.partners.cards = { a: { item: 'i0', side: 'a' }, b: { item: 'i0', side: 'b' }, c: { item: 'i1', side: 'a' }, d: { item: 'i1', side: 'b' } };
  const pair = (x, y) => { let t = E.transition(c, s, { type: 'propose', to: y }, { id: x }, 2); t = E.transition(c, t, { type: 'propose', to: x }, { id: y }, 3); return t.partners.matches[0].correct; };
  assert.equal(pair('a', 'd'), true); assert.equal(pair('a', 'c'), false); assert.equal(pair('b', 'd'), false);
});
test('Guess my answers: two answers with the same words can be guessed either way, once each', () => {
  assert.deepEqual([...E.rightGuesses({ x: 'Blue', y: 'blue', z: 'cat' }, { x: 'y', y: 'x', z: 'z' })].sort(), ['x', 'y', 'z']);
  assert.deepEqual([...E.rightGuesses({ x: 'Blue', y: 'blue' }, { x: 'y', y: 'y' })], ['y']);
  assert.deepEqual([...E.rightGuesses({ x: 'blue', y: 'red' }, { x: 'y' })], []);
});
test('Snap: two cards with the same words match', () => assert.equal(E.snapMatches({ snapPile: [{ id: 'p', text: 'Look' }, { id: 'q', text: 'look ' }], snapCards: { p: { group: '1' }, q: { group: '2' } } }), true));
test('Dominoes: a learner who joins late gets tiles, and a race can still end', () => {
  for (const play of ['solo', 'team', 'hands']) {
    const c = config('dominoes', PREPS, { mode: 'groups', dominoPlay: play }); let s = start(c, people.slice(0, 1)); const all = s.hands.a.length;
    s.people.push({ id: 'z', name: 'Z' }); E.joinDominoes(c, s, 'z', rand(5));
    if (play === 'solo') { assert.equal(s.hands.z.length, 3); assert.equal(s.lines.z.length, 1); } else assert.deepEqual([s.hands.a.length + s.hands.z.length, s.hands.z.length], [all, 1]);
  }
  // A race where someone was added before late learners got tiles: it ends with the others.
  const c = config('dominoes', [['hot', 'cold'], ['early', 'late']], { mode: 'groups', dominoPlay: 'solo' }); let s = start(c, people.slice(0, 1)); s.people.push({ id: 'z', name: 'Z' });
  s = E.transition(c, s, { type: 'place', tileId: s.hands.a[0], end: 'end' }, { id: 'a' }, 2); assert.equal(s.phase, 'revealed');
});
test('Secret picture: no more points are right first time than were said', () => {
  const log = [['2:2', true, true], ['3:3', true, true], ['2:2', true, true], ['4:4', false, true], ['4:4', true, false]].map(([cell, ok, first], n) => ({ n, who: 'a', cell, ok, first }));
  const x = E.saidBy({ log }, 'a'); assert.deepEqual([x.said, x.first], [3, 2]);
});
test('The answer key has the pairs, the order and the line', () => {
  assert.deepEqual(E.activityAnswerKey(config('memory', PREPS)), [{ label: 'Pairs', text: 'depend – on; rely – on; listen – to; wait – for' }]);
  assert.deepEqual(E.activityAnswerKey(config('strips', [['Hello.'], ['Bye.']])), [{ label: 'The right order', text: '1 Hello. 2 Bye.' }]);
  assert.deepEqual(E.activityAnswerKey(config('dominoes', [['hot', 'cold'], ['early', 'late']])), [{ label: 'The line', text: 'cold | early → late | hot' }]);
});
test('A Bingo with too few words says so on paper, and never stops the page', () => {
  const html = E.printActivity(config('bingo', PREPS))[0].html; assert.match(html, /at least 17 words\. There are 4 now/);
});
