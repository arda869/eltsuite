import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// The rules of the classroom games: Noughts and crosses, Odd one out and What’s missing.
const b = await build({ stdin: { contents: "export * from './src/minigames/rules.ts'; export * from './src/minigames/classicRules.ts'; export * from './src/minigames/dashRules.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { newMini, playable, lookOf, MINI_GAMES } from './src/minigames/model.ts'; export { MINI_SETS, setGame } from './src/minigames/sets.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'error' });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
const mini = (game, items, settings = {}) => ({ ...m.newMini(game), items, settings: { ...m.newMini(game).settings, ...settings } });
const ask = (g, p, at) => m.ctxOf(g, p, at, 'me');
const solo = [], both = [{ id: 'mia', name: 'Mia' }, { id: 'leo', name: 'Leo' }];
const seeds = Array.from({ length: 60 }, (_, i) => 's' + i);

test('answers: typed, chosen, or said aloud', () => {
  assert.deepEqual(m.answerOf('went / had gone'), { how: 'type', right: ['went', 'had gone'], options: [] });
  assert.deepEqual(m.answerOf('went | goed | gone'), { how: 'choose', right: ['went'], options: ['went', 'goed', 'gone'] });
  assert.deepEqual(m.answerOf('goed | *went'), { how: 'choose', right: ['went'], options: ['goed', 'went'] });
  assert.equal(m.answerOf('/ɪ/').right[0], '/ɪ/');
  assert.equal(m.answerOf('  ').how, 'say');
  assert.ok(m.sameWords(' It’s RED. ', "it's red")); assert.ok(!m.sameWords('a apple', 'an apple'));
});

// Noughts and crosses
test('lines: eight on three by three, ten or twenty-four on four by four', () => {
  assert.equal(m.linesOf(3, 3).length, 8); assert.equal(m.linesOf(4, 4).length, 10); assert.equal(m.linesOf(4, 3).length, 24);
  assert.deepEqual(m.winOf([0, 0, 0, null, 1, 1, null, null, null], 3, 3), { side: 0, line: [0, 1, 2] });
  assert.equal(m.winOf([0, 1, 0, 0, 1, 1, 1, 0, 0], 3, 3), null);
  // Three in a row never goes round the edge.
  assert.equal(m.winOf([null, null, 0, 0, 0, null, null, null, null], 3, 3), null);
});
test('prompts: every one before any comes again, and a new set each game while there are enough', () => {
  for (const seed of seeds) {
    const few = Array.from({ length: 9 }, (_, q) => m.promptAt(4, seed, 9, 0, q));
    for (const part of [few.slice(0, 4), few.slice(4, 8)]) assert.equal(new Set(part).size, 4);
    const two = [0, 1].flatMap((g) => Array.from({ length: 9 }, (_, q) => m.promptAt(18, seed, 9, g, q)));
    assert.equal(new Set(two).size, 18);
  }
});
const PROMPTS = ['go', 'see', 'eat', 'buy', 'run', 'sit', 'take', 'come', 'give'].map((w, i) => ({ w, c: ['went', 'saw', 'ate', 'bought', 'ran', 'sat', 'took', 'came', 'gave'][i] }));
const answerNow = (g, p) => m.wordsOf(g, p)[m.currentWord(g, p)].c;
/** One go by whoever's turn it is: a square, then an answer. */
const go = (g, p, q, ok, at, who = '', people = solo) => { const one = m.replied(g, p, 'q:' + q, at, who, people); return m.replied(g, one, 'a:' + (ok ? answerNow(g, one) : 'nonsense'), at + 0.5, who, people); };
test('noughts: a right answer takes the square, a wrong one leaves it open and the turn passes', () => {
  const g = mini('noughts', PROMPTS); let p = m.tidy(g, m.newPlay('a', 0), 0, 'mia', both), at = 1;
  assert.deepEqual(p.j, { mia: 0, leo: 1 });
  assert.equal(m.replied(g, p, 'q:4', at, 'leo', both), p, 'the other side may not take a square');
  p = go(g, p, 4, true, at, 'mia', both);
  let now = m.matchOf(g, p, 9);
  assert.equal(now.board[4], 0); assert.equal(now.side, 1); assert.equal(m.rightCount(p), 1);
  at += 4; assert.equal(m.replied(g, p, 'q:4', at, 'leo', both), p, 'a square is taken once');
  p = go(g, p, 0, false, at, 'leo', both); now = m.matchOf(g, p, 9);
  assert.equal(now.board[0], null); assert.equal(now.side, 0);
  // The same prompt is still there for the other side.
  at += 4; const again = m.replied(g, p, 'q:0', at, 'mia', both);
  assert.equal(m.wordsOf(g, again)[2].w, m.wordsOf(g, p)[1].w);
});
test('noughts: a wrong answer can give the square away, even to win the game', () => {
  const g = mini('noughts', PROMPTS, { give: true }); let p = m.tidy(g, m.newPlay('a', 0), 0, 'mia', both), at = 1;
  for (const [who, q, ok] of [['mia', 0, false], ['leo', 1, true], ['mia', 2, false]]) { p = go(g, p, q, ok, at, who, both); at += 4; }
  const now = m.matchOf(g, p, 9);
  assert.deepEqual(now.wins, [0, 1]); assert.equal(p.d, 1); assert.deepEqual(now.turns[2].line, [0, 1, 2]);
});
test('noughts: best of three stops at two, and the other side begins the next game', () => {
  const g = mini('noughts', PROMPTS, { best: 3 }); let p = m.tidy(g, m.newPlay('a', 0), 0, 'mia', both), at = 1;
  const win = (first) => { for (const [mine, q] of [[1, 0], [0, 3], [1, 1], [0, 4], [1, 2]]) { const who = mine ? first : first === 'mia' ? 'leo' : 'mia'; p = go(g, p, q, true, at, who, both); at += 6; } };
  win('mia'); assert.equal(m.matchOf(g, p, 9).side, 1, 'noughts begin the second game'); assert.ok(!p.d);
  win('leo'); assert.deepEqual(m.matchOf(g, p, 9).wins, [1, 1]);
  win('mia'); assert.deepEqual(m.matchOf(g, p, 9).wins, [2, 1]); assert.equal(p.d, 1);
});
test('noughts: said aloud, the other side decides', () => {
  const g = mini('noughts', [{ w: 'Say what you did yesterday.', c: '' }]); let p = m.tidy(g, m.newPlay('a', 0), 0, 'mia', both);
  p = m.replied(g, p, 'q:0', 1, 'mia', both);
  assert.equal(m.replied(g, p, 'ok', 2, 'mia', both), p, 'nobody accepts their own answer');
  const yes = m.replied(g, p, 'ok', 2, 'leo', both), no = m.replied(g, p, 'no', 2, 'leo', both);
  assert.equal(m.matchOf(g, yes, 1).board[0], 0); assert.equal(m.matchOf(g, no, 1).board[0], null); assert.equal(m.matchOf(g, no, 1).side, 1);
  assert.ok(m.matchOf(g, m.replied(g, p, 'ok', 2, 'tea', [...both, { id: 'tea', name: 'Ms Hill', teacher: true }]), 1).board[0] === 0, 'the teacher decides too');
});
test('noughts: people who come later join the smaller side, and nobody changes sides', () => {
  let p = m.joined(m.newPlay('a', 0), both); const four = [...both, { id: 'ken', name: 'Ken' }, { id: 'zoe', name: 'Zoe' }, { id: 't', name: 'T', teacher: true }];
  p = m.joined(p, four); assert.deepEqual(p.j, { mia: 0, leo: 1, ken: 0, zoe: 1 });
  assert.deepEqual(m.teamOf(p, [four[0], four[2]], 1).map((x) => x.id), ['mia', 'ken'], 'a side with nobody left is played by those who are there');
  assert.equal(m.joined(p, four), p);
});
/** A whole match against the computer, the learner answering right this often. */
const play = (seed, level, right, settings = {}) => {
  const g = mini('noughts', PROMPTS, { level, ...settings }); let p = m.newPlay(seed, 0), at = 0;
  for (let i = 0; i < 4000 && !p.d; i++) {
    at += 0.5; p = m.tidy(g, p, at); const c = m.ctxOf(g, p, at); if (!c || c.ended || p.d) continue;
    const now = m.matchOf(g, p, 9); if (now.side) continue;
    // A learner who takes the best square they can see most of the time.
    const mv = m.computerGo(now.board, 0, m.boardOf(g.settings).size, m.boardOf(g.settings).row, 1, `${seed}:${c.i}:me`);
    p = go(g, p, mv.q, (i * 7919 + seed.length) % 100 < right * 100, at);
  }
  return { p, now: m.matchOf(g, p, 9) };
};
test('noughts: the computer plays to the end, easy to beat on easy and hard on hard', () => {
  const won = [0, 0, 0];
  for (const level of [0, 1, 2]) for (const seed of seeds) { const { p, now } = play(seed, level, 0.8); assert.equal(p.d, 1); if (m.winnerOf(now) === 0) won[level]++; }
  assert.ok(won[0] > won[2], `learners win ${won}`); assert.ok(won[0] >= 36, `easy is too hard: ${won[0]} of 60`); assert.ok(won[2] < 45 && won[2] > 3, `hard: ${won[2]} of 60`);
  for (const seed of seeds.slice(0, 20)) assert.equal(play(seed, 1, 0.7, { size: 4, row: 4, best: 3 }).p.d, 1);
});
test('noughts: the computer sees a win and a block, only on an open square, and its answers are not the learner’s', () => {
  for (const seed of seeds) {
    assert.equal(m.computerGo([1, 1, null, 0, 0, null, null, null, null], 1, 3, 3, 2, seed).q, 2);
    assert.equal(m.computerGo([null, 1, null, 0, 0, null, null, null, null], 1, 3, 3, 2, seed).q, 5);
    assert.ok([2, 5].includes(m.computerGo([0, 1, null, 1, 0, null, 0, 1, 1], 1, 3, 3, 0, seed).q));
  }
  const { p } = play('s1', 2, 1), g = mini('noughts', PROMPTS), theirs = Object.values(p.a).filter((k) => k.c).length;
  assert.ok(theirs > 0); assert.equal(m.resultOf(g, p).total, Object.keys(p.a).length - theirs);
});
test('noughts: two of a team choose at the same moment, and one square is asked', () => {
  const g = mini('noughts', PROMPTS), base = m.tidy(g, m.newPlay('a', 0), 0, 'mia', both), a = m.replied(g, base, 'q:1', 1, 'mia', both), z = m.replied(g, base, 'q:7', 1.1, 'mia', both);
  const now = m.mergePlays(base, z, a); assert.equal(now.a[0].q, 1);
});

// Odd one out
const SETS = [{ w: 'apple, pear, *carrot, plum', c: 'It’s a vegetable.' }, { w: 'went, saw, *walked', c: 'It’s a regular verb.' }, { w: '*tall, *quickly, big', c: 'It has two letters the same. / It’s an adverb.' }, { w: 'hot, cold, *run', c: 'It’s a verb.' }];
const oddAt = (g, p, at) => { const c = m.ctxOf(g, p, at), it = m.playable(g.items, 'odd')[c.i]; return m.shownSet(it, c.i, m.seedOf(p)); };
test('odd: a set needs three things and a star', () => {
  assert.equal(m.playable([{ w: 'a, b, c', c: '' }, { w: 'a, *b', c: '' }, { w: '*a, *b, *c', c: '' }, ...SETS], 'odd').length, 4);
  assert.deepEqual(m.setOf(SETS[2]).map((x) => x.why), ['It has two letters the same.', 'It’s an adverb.', '']);
});
test('odd: found, then why; a wrong pick costs a heart and goes away', () => {
  const g = mini('odd', SETS); let p = m.newPlay('a', 0), set = oddAt(g, p, 1);
  const wrong = set.findIndex((x) => !x.odd), odd = set.findIndex((x) => x.odd);
  p = m.replied(g, p, 't:' + wrong, 1); assert.equal(m.livesLeft(g, p, m.currentWord(g, p)), 2);
  assert.equal(m.replied(g, p, 't:' + wrong, 1.5), p);
  p = m.replied(g, p, 't:' + odd, 2); const c = m.ctxOf(g, p, 2.1), panel = m.kindOf('odd').panel(c);
  assert.equal(panel.how, 'choose'); assert.equal(panel.options.length, 3); assert.ok(panel.options.some((o) => o.label === set[odd].why));
  assert.equal(new Set(panel.options.map((o) => o.label)).size, 3);
  p = m.replied(g, p, 'a:' + set[odd].why, 3); assert.equal(m.scoreOf(p), 10); assert.equal(m.rightCount(p), 1);
});
test('odd: no reason to choose from other sets, or none wanted: finding it is enough', () => {
  for (const [items, s] of [[SETS.slice(0, 1), {}], [SETS, { why: 0 }], [[{ w: 'a, b, *c', c: '' }], {}]]) {
    const g = mini('odd', items, { ...s, shuffle: false }), p = m.newPlay('a', 0), set = oddAt(g, p, 1), odd = set.findIndex((x) => x.odd);
    assert.equal(m.rightCount(m.replied(g, p, 't:' + odd, 1)), 1);
  }
});
test('odd: less time each set, and more points for a run', () => {
  const s = m.newMini('odd').settings;
  assert.ok(m.setTime(s, 0, false) > m.setTime(s, 5, false)); assert.equal(m.setTime({ ...s, each: 10 }, 40, false), 5); assert.equal(m.setTime({ ...s, each: 0 }, 1, false), null); assert.equal(m.setTime({ ...s, rush: false }, 9, false), 20);
  const g = mini('odd', SETS, { why: 0 }); let p = m.newPlay('a', 0), at = 1;
  for (let i = 0; i < 4; i++) { const set = oddAt(g, p, at); p = m.replied(g, p, 't:' + set.findIndex((x) => x.odd), at); at += 6; }
  assert.equal(p.d, 1); assert.equal(m.scoreOf(p), 20 + 20 + 25 + 25);
  const late = m.tidy(g, m.newPlay('b', 0), 21); assert.ok(Object.values(late.a)[0].o, 'out of time');
});
test('odd: a group chooses together: more than half, once, whichever screens saw it', () => {
  const g = mini('odd', SETS), three = [...both, { id: 'ken', name: 'Ken' }]; const base = m.newPlay('a', 0), set = oddAt(g, base, 1), wrong = set.findIndex((x) => !x.odd);
  let p = m.replied(g, base, 't:' + wrong, 1, 'mia', three); assert.equal(m.livesLeft(g, p, m.currentWord(g, p)), 3);
  assert.equal(m.votesOf(p.a[m.ctxOf(g, p, 1).i], three).length, 1);
  const a = m.replied(g, p, 't:' + wrong, 1.2, 'leo', three), z = m.replied(g, p, 't:' + wrong, 1.2, 'ken', three);
  const i = m.currentWord(g, a); assert.equal(m.livesLeft(g, a, i), 2);
  assert.equal(m.livesLeft(g, m.mergePlays(p, z, a), i), 2, 'one wrong answer counts once');
  // Two choose different things: nothing is decided, and changing one's mind decides it.
  const other = m.replied(g, m.replied(g, base, 't:0', 1, 'mia', both), 't:1', 1.1, 'leo', both); assert.equal(m.livesLeft(g, other, m.currentWord(g, other)), 3); assert.ok(!Object.values(other.a)[0].p);
});

// What’s missing
const THINGS = ['an umbrella', 'a phone', 'some keys', 'a map', 'a hat', 'two tickets', 'a book', 'some rice', 'a clock', 'a pen', 'a cup', 'some glasses'].map((w) => ({ w, c: '' }));
test('missing: what changes is really what is asked, over many seeds', () => {
  for (const change of [0, 1, 2, 3, 4]) for (const seed of seeds) for (const total of [6, 8, 12]) {
    const items = THINGS.slice(0, total); let before = 0;
    for (let r = 0; r < 5; r++) {
      const t = m.trayAt(items, { change }, seed, r), was = t.before.filter((x) => x !== null), now = t.after.filter((x) => x !== null);
      assert.deepEqual(t, m.trayAt(items, { change }, seed, r));
      assert.equal(new Set(was).size, was.length); assert.equal(new Set(now).size, now.length); assert.ok(was.length >= 4 && was.length <= 12);
      const gone = was.filter((x) => !now.includes(x));
      if (t.kind === 'moves') { assert.equal(gone.length, 0); const moved = was.filter((x) => t.before.indexOf(x) !== t.after.indexOf(x)); assert.deepEqual(moved, t.answers); }
      else assert.deepEqual([...gone].sort(), [...t.answers].sort());
      assert.equal(t.answers.length, t.kind === 'two' ? 2 : 1);
      if (t.kind === 'swapped') assert.equal(now.length, was.length);
      t.answers.forEach((x, k) => assert.equal(t.before[t.places[k]], x));
      const from = m.trayChoices(items, t, seed, r); assert.equal(new Set(from).size, from.length); assert.ok(t.answers.every((x) => from.includes(x))); assert.ok(from.length >= 4);
      if (change !== 4) assert.ok(was.length >= before); before = was.length;
      assert.equal(m.rowsFor(t.before.length).reduce((a, x) => a + x, 0), t.before.length);
    }
  }
});
test('missing: the sentence fits the thing', () => {
  const say = (f, w, n) => m.sentenceFor(f, w, n).join('');
  assert.equal(say('There was/were … next to the …', 'an umbrella', 'a phone'), 'There was an umbrella next to the phone.');
  assert.equal(say('There was/were …', 'some keys'), 'There were some keys.'); assert.equal(say('There was/were …', 'some rice'), 'There was some rice.'); assert.equal(say('There was/were …', 'a bus'), 'There was a bus.');
  assert.equal(say('There was a …', 'an umbrella'), 'There was an umbrella.'); assert.equal(say('She has taken the …', 'an umbrella'), 'She has taken the umbrella.'); assert.equal(say('There is a …', 'umbrella'), 'There is an umbrella.');
  assert.equal(say('The … isn’t/aren’t there any more', 'some keys'), 'The keys aren’t there any more.'); assert.equal(say('… has/have gone', 'two tickets'), 'Two tickets have gone.'); assert.equal(say('', 'a map'), 'a map');
  assert.ok(m.namesThing('umbrella', 'an umbrella')); assert.ok(m.namesThing('The Umbrella', 'an umbrella')); assert.ok(!m.namesThing('hat', 'an umbrella'));
});
test('missing: nothing can be answered before the change, two answers for two, and the tries are for each round', () => {
  const g = mini('missing', THINGS, { change: 1 }); let p = m.newPlay('a', 0); const t = m.trayAt(m.playable(g.items, 'missing'), g.settings, m.seedOf(p), 0), at = m.asksFrom(t) + 0.1, name = (k) => 'a:' + THINGS[t.answers[k]].w;
  assert.equal(m.replied(g, p, name(0), 1), p); assert.equal(m.kindOf('missing').panel(m.ctxOf(g, p, 1)), null);
  p = m.replied(g, p, name(1), at); assert.equal(p.a[0].p, 1); assert.ok(!p.a[0].r); assert.equal(m.replied(g, p, name(1), at), p);
  p = m.replied(g, p, 'a:nothing', at); assert.equal(m.livesLeft(g, p, 0), 2);
  p = m.replied(g, p, name(0), at); assert.equal(p.a[0].r, 1); assert.equal(m.wordsOf(g, p).length, 5); assert.equal(m.rowsOf(g, p)[0].word, t.answers.map((x) => THINGS[x].w).join(' and '));
});
test('the look comes from the class unless the teacher chooses', () => {
  assert.equal(m.lookOf({ game: 'noughts' }, 'young'), 'young'); assert.equal(m.lookOf({ game: 'noughts', look: 'adult' }, 'young'), 'adult'); assert.equal(m.lookOf({ game: 'odd' }), 'adult'); assert.equal(m.lookOf({ game: 'maze' }, 'adult'), 'adult');
  for (const usual of ['young', 'adult', undefined]) assert.equal(m.lookOf({ game: 'track', look: 'simple' }, usual), 'simple');
});
test('ready-made sets: eight or more for each game, each one playable, over the levels', () => {
  for (const k of ['noughts', 'odd', 'missing', 'track']) {
    const all = m.MINI_SETS.filter((s) => s.game === k); assert.ok(all.length >= 8, `${k}: ${all.length}`); assert.ok(new Set(all.map((s) => s.level)).size >= 4, k + ' levels');
    for (const s of all) {
      const g = m.setGame(s), n = g.items.filter((i) => i.w.trim()).length;
      assert.equal(m.playable(g.items, k).length, n, s.name); assert.ok(n >= (k === 'odd' ? 6 : 9), `${s.name}: ${n}`);
      assert.doesNotMatch(JSON.stringify(g), /\w'\w|!/, s.name);
      if (k === 'noughts') for (const i of g.items) { const a = m.answerOf(i.c); if (a.how === 'choose') assert.ok(a.options.length > 1 && a.right.length < a.options.length, i.w); }
      if (k === 'track') for (const i of g.items) { const q = m.questionOf(i); assert.ok(q.right && q.wrong.length > 0 && !q.wrong.includes(q.right) && i.c, i.w); }
      if (k === 'odd') for (const i of g.items) assert.ok(m.setOf(i).filter((x) => x.odd).every((x) => x.why), `${s.name}: ${i.w}`);
    }
  }
});
test('Noughts and crosses: at the end the board and the result stand apart, on any screen', async () => {
  const { besideResult, shapeOf } = await import('../src/minigames/shape.ts');
  for (const [w, h, cw, ch] of [[1920, 1080, 460, 330], [1060, 470, 420, 260], [390, 844, 366, 300], [844, 390, 460, 300], [700, 420, 400, 260]]) {
    const s = shapeOf(w, h, 44), f = besideResult(s, { w: cw, h: ch }), board = { x: f.x + f.w * 0.21, r: f.x + f.w * 0.79, y: f.y, b: f.y + f.h };
    assert.ok(board.x >= 0 && board.y >= 0 && board.b <= h && (board.r <= w - cw || board.b <= h - ch), `${w} by ${h}`); assert.ok(f.w * 0.58 > 130);
  }
});
