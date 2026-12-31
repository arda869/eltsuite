import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// The rules of Top prize and Double up: the answers, the steps, the helps, the coins, and playing it together.
const b = await build({ stdin: { contents: "export * from './src/minigames/rules.ts'; export * from './src/minigames/prizeRules.ts'; export { gameScore } from './src/minigames/report.ts'; export { noteOf } from './src/minigames/prizeKinds.ts'; export { newMini, playable } from './src/minigames/model.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { MINI_SETS, setGame } from './src/minigames/sets.ts'; export { placeDoc, unfair, withPlace } from './src/minigames/dress.ts'; export { minigameOnPaper } from './src/minigames/paper.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', write: false, platform: 'node', loader: { '.webp': 'dataurl', '.css': 'empty' } });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
const lines = (n) => Array.from({ length: n }, (_, i) => ({ w: `right${i} | bad${i} | wrong${i} | no${i}`, c: `Question ${i} ___` }));
const mini = (game, items = lines(10), settings = {}) => ({ ...m.newMini(game), items, settings: { ...m.newMini(game).settings, shuffle: false, lives: 0, ...settings } });
const seeds = Array.from({ length: 60 }, (_, i) => 's' + i);
/** Plays with these: R a right answer, W a wrong one, anything else is said as it is. */
function run(g, does, { seed = 'a', people = [], me = 'me' } = {}) {
  let p = m.newPlay(seed, 0), t = 0; const seen = [];
  const ctx = () => m.ctxOf(g, p, t, me, people), tidy = () => { p = m.tidy(g, p, t, me, people); };
  for (const d of does) {
    for (let k = 0; k < 400 && !p.d && (!m.momentOf(g, p, t) || m.momentOf(g, p, t).ended || t - m.momentOf(g, p, t).from < 0.4); k++) t += 0.1;
    if (p.d) break;
    const c = ctx(), q = m.quizNow(c); seen.push(q);
    p = m.replied(g, p, d === 'R' ? 'a:' + q.right : d === 'W' ? 'a:' + q.options.find((o) => o.w !== q.right && !q.gone.includes(o.w)).w : d, t, me, people); tidy(); if (d.length > 1) seen.pop();
  }
  return { p, t, seen, ctx, result: () => m.kindOf(g.game).result({ game: g, play: p, words: [], i: -1, from: 0, g: t, ended: true, me, people }) };
}

test('the answers: the right one first as typed, mixed the same for everyone, and never the same place each time', () => {
  const g = mini('ladder'), it = g.items[0], places = new Set();
  for (const s of seeds) { const o = m.optionsOf(g, it, s); assert.equal(o.length, 4); assert.deepEqual(o, m.optionsOf(g, it, s)); places.add(o.findIndex((x) => x.w === 'right0')); }
  assert.equal(places.size, 4);
  assert.equal(m.optionsOf(g, { w: 'a | b', c: 'x' }, 's').length, 2); assert.equal(m.optionsOf(g, { w: 'a | b | c', c: 'x' }, 's').length, 3);
  assert.deepEqual(m.optionsOf(g, { w: 'a | b | A | b | c | d | e', c: 'x' }, 's').map((x) => x.w).sort(), ['a', 'b', 'c', 'd'], 'an answer twice, or too many');
  const only = mini('ladder', [{ w: 'cat', c: 'miaow' }, { w: 'dog', c: 'woof' }, { w: 'cow', c: 'moo' }]); assert.deepEqual(m.optionsOf(only, only.items[0], 's').map((x) => x.w).sort(), ['cat', 'cow', 'dog']);
  assert.equal(m.playable([{ w: ' | wrong', c: 'No right answer' }, { w: 'yes', c: '' }, { w: 'yes', c: 'A question' }], 'ladder').length, 1);
});
test('each answer has its own box, and an empty one keeps its place', () => {
  let w = ''; for (const [k, v] of [[0, 'had'], [2, 'have'], [1, 'would have']]) w = m.withPart(w, k, v); assert.deepEqual(m.partsOf(w), ['had', 'would have', 'have']);
  assert.deepEqual(m.partsOf(m.withPart(w, 1, '')), ['had', '', 'have']); assert.equal(m.withPart('a | b', 1, ''), 'a'); assert.equal(m.withPart('a', 1, 'x|y'), 'a | x/y'); assert.equal(m.partsOf(m.withPart('a', 0, 'a '))[0], 'a ', 'a space at the end while typing');
  assert.deepEqual(m.answersOf({ w: 'a |  | c', c: '', p: ['1', '', '3'] }), [{ w: 'a', p: '1' }, { w: 'c', p: '3' }]);
});
test('the steps: fewer questions, fewer steps, always up to the top prize', () => {
  assert.deepEqual(m.prizesFor(10), m.PRIZES);
  for (let n = 1; n <= 30; n++) { const p = m.prizesFor(n), s = m.safeFor(p.length); assert.equal(p.length, Math.min(10, n)); assert.equal(p.at(-1), 1000000); assert.ok(p.every((x, i) => !i || x > p[i - 1])); assert.ok(s.every((i) => i >= 0 && i < p.length - 1)); if (n >= 4) assert.equal(s.length, 2); }
  assert.deepEqual(m.safeFor(10).map((i) => m.PRIZES[i]), [1000, 10000]);
});
test('Top prize: a wrong answer ends it with what was safe', () => {
  const g = mini('ladder');
  for (const [how, money, done] of [['W', 0, 0], ['RRW', 0, 2], ['RRRRW', 1000, 4], ['RRRRRRW', 1000, 6], ['RRRRRRRW', 10000, 7], ['RRRRRRRRRR', 1000000, 10]]) {
    const { p, result } = run(g, [...how]); assert.ok(p.d, how); const c = m.climbOf(g, p); assert.equal(c.money, money, how); assert.equal(c.done, done); assert.equal(m.resultOf(g, p).score, money);
    const r = result(); assert.equal(r.title, how.length === 10 && done === 10 ? 'You won the top prize' : money ? `You won ${m.full(money)} coins` : 'No coins this time');
    assert.equal(m.missedWords(g, p).length, done === 10 ? 0 : 1, 'only what was answered is to be looked at again');
  }
  const { p } = run(g, ['R', 'R', 'R']); assert.equal(m.climbOf(g, p).money, 500, 'when the time runs out, the money stays');
});
test('more questions than a go needs come in the next go', () => {
  for (const shuffle of [false, true]) { const g = mini('ladder', lines(20), { shuffle }), a = m.newPlay('a', 0), b = m.newPlay('a', 0, a), x = m.wordsOf(g, a).map((i) => i.c), y = m.wordsOf(g, b).map((i) => i.c); assert.equal(x.length, 10); assert.equal(new Set([...x, ...y]).size, 20); }
  const g = mini('double', lines(20), { rounds: 5 }); assert.equal(m.wordsOf(g, m.newPlay('a', 0)).length, 5); assert.equal(m.wordsOf(mini('double', lines(20)), m.newPlay('a', 0)).length, 10);
});
test('a tap meant for the question before is let go, and an answer that isn’t there', () => {
  const g = mini('ladder'), p = m.newPlay('a', 0);
  assert.equal(m.replied(g, p, 'a:bad0', 0.2, 'me'), p); assert.notEqual(m.replied(g, p, 'a:bad0', 0.4, 'me'), p); assert.equal(m.replied(g, p, 'a:nothing', 1, 'me'), p);
});
test('the helps: each once, and never the right answer', () => {
  const g = mini('ladder');
  for (const seed of seeds) { const { p, t, ctx } = run(g, ['help:half'], { seed }), q = m.quizNow(ctx()); assert.equal(q.gone.length, 2); assert.ok(!q.gone.includes(q.right)); assert.equal(m.replied(g, p, 'a:' + q.gone[0], t, 'me'), p, 'an answer that is gone'); }
  const used = run(g, ['help:half', 'R', 'help:half']); assert.equal(m.quizNow(used.ctx()).gone.length, 0, 'used twice');
  const helps = (it, aloud) => m.helpsFor(m.ctxOf(mini('ladder', [it, ...lines(4)]), m.newPlay('a', 0), 1, 'me'), aloud).map((h) => h.k);
  assert.deepEqual(helps(g.items[0], true), ['half', 'ask', 'clue']); assert.deepEqual(helps(g.items[0], false), ['half', 'clue'], 'nobody to ask'); assert.deepEqual(helps({ w: 'is | are', c: 'She ___ ill.' }, true), ['ask', 'clue']);
  const o = (...w) => w.map((x) => ({ w: x })); assert.equal(m.clueFor(o('went', 'has gone', 'goes'), 'went'), 'It starts with “w”.'); assert.equal(m.clueFor(o('having', 'have', 'had', 'has'), 'having'), 'It starts with “hav”.'); assert.equal(m.clueFor(o('at', 'an'), 'at'), ''); assert.equal(m.clueFor(o('to go', 'to', 'to going away'), 'to go'), 'It has 2 words.');
  const hands = run(g, ['hands:0:3']); assert.equal(m.markOf(hands.p, 0).g, undefined, 'hands without the help'); const asked = run(g, ['help:ask', 'hands:1:3', 'hands:3:500']); assert.deepEqual(m.markOf(asked.p, 0).g, [0, 3, 0, 99]);
});
test('Double up: right doubles, a wrong one takes nothing away, and it comes back later for a few', () => {
  const g = mini('double', lines(4)), { p, seen, result } = run(g, [...'RRWRR']); assert.deepEqual(m.pileOf(p), { n: 4, pile: 900, best: 900 }); assert.ok(p.d);
  assert.equal(seen[4].i, seen[2].i, 'the wrong one is asked again at the end'); assert.notDeepEqual(run(g, [...'RRW']).seen[2], seen[4]);
  const r = result(); assert.equal(m.resultOf(g, p).score, 900); assert.equal(r.title, 'You have 900 coins');
  let had = 0; for (let n = 1; n <= 9; n++) { const now = m.pileOf(run(g, [...'WRWWRWRRR'].slice(0, n)).p).pile; assert.ok(now >= had, 'coins are lost'); had = now; }
  assert.equal(m.worthOf(run(g, [...'WW']).p), 0, 'the first coins are not a score');
  assert.ok(m.resultOf(mini('double', lines(12), { rounds: 12 }), run(mini('double', lines(12), { rounds: 12 }), [...'R'.repeat(12)]).p).score <= 1000000, 'a link takes a million at most');
});
test('Double up: a go from before keeps its score, also where coins were put away or lost', () => {
  const g = mini('double', lines(4)), was = (z) => ({ ...m.newPlay('a', 0), a: { 0: { r: 1, t: 1, z } } });
  assert.equal(m.worthOf(was([5, 200, 400, 400])), 600); assert.equal(m.worthOf(was([5, 100, 400, 800])), 800); assert.equal(m.worthOf(was([5, 200, 800, 0])), 800);
  const p = m.replied(g, was([5, 200, 400, 400]), 'keep', 9, 'me', []); assert.equal(m.worthOf(p), 600, 'a page left open since then changes nothing');
});
test('together: most of them agree, a teacher looking in doesn’t count, and two devices at once lose nothing', () => {
  const people = [{ id: 'mia', name: 'Mia' }, { id: 'leo', name: 'Leo' }, { id: 'ana', name: 'Ana' }, { id: 't', name: 'T', teacher: true }], g = mini('ladder');
  let p = m.newPlay('a', 0); const say = (me, v, play = p) => m.tidy(g, m.replied(g, play, v, 1, me, people), 1, me, people);
  p = say('mia', 'a:right0'); assert.ok(!m.markOf(p, 0).r); assert.equal(m.noteOf(m.ctxOf(g, p, 1, 'mia', people)), '1 of 3 have chosen. Agree on one.');
  const a = say('leo', 'a:right0'), b = say('ana', 'help:clue'), both = m.tidy(g, m.mergePlays(p, b, a), 1, 'ana', people); assert.ok(m.markOf(a, 0).r); assert.ok(m.markOf(both, 0).r);
  const x = say('mia', 'help:half', m.newPlay('a', 0)), y = say('leo', 'help:ask', m.newPlay('a', 0)); assert.equal(m.markOf(m.mergePlays(m.newPlay('a', 0), x, y), 0).s, 3, 'both helps count');
  const alone = [people[0], people[3]]; let q = m.newPlay('a', 0); q = m.tidy(g, m.replied(g, q, 'a:right0', 1, 'mia', alone), 1, 'mia', alone); assert.ok(m.markOf(q, 0).r, 'one learner and a teacher');
});
test('ready-made sets: five for each, over the levels, each question with one right answer', () => {
  for (const k of ['ladder', 'double']) {
    const all = m.MINI_SETS.filter((s) => s.game === k); assert.ok(all.length >= 5); assert.equal(new Set(all.map((s) => s.level)).size, 4, k + ' levels');
    for (const s of all) { const g = m.setGame(s); assert.equal(g.items.length, 10, s.name); assert.equal(m.playable(g.items, k).length, 10); assert.doesNotMatch(JSON.stringify(g), /\w'\w|!/, s.name); for (const i of g.items) { assert.equal(m.answersOf(i).length, 4, i.w); assert.match(i.c, /___/); assert.ok(i.c.length <= 120); } if (k === 'ladder') assert.equal(g.settings.shuffle, false); }
  }
});
test('on paper: every question with its answers to circle, and an answer key', () => {
  for (const k of ['ladder', 'double']) { const r = m.minigameOnPaper({ mini: mini(k, lines(12)) }, 3); assert.equal(r.count, 12); assert.equal(r.answers[0].n, 4); assert.equal(r.answers[0].text, 'right0'); assert.equal(r.blocks[1].runs.find((x) => x.options).options.length, 4); assert.match(JSON.stringify(r.blocks[0]), /Circle the right answer/); }
});
test('formatting is kept with each answer in its place, and typing in one box leaves the others', () => {
  const bold = (t) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t, marks: [{ type: 'bold' }] }] }] });
  let it = { w: 'went | goes | gone', c: 'We ___ home.' };
  it = m.withPlace(it, 1, 'goes', bold('goes'), m.withPart); assert.equal(it.w, 'went | goes | gone'); assert.deepEqual(m.placeDoc(it, 1), bold('goes')); assert.equal(m.placeDoc(it, 0), null); assert.equal(m.unfair('ladder', it), 'formatting');
  it = m.withPlace(it, 0, 'had gone', null, m.withPart); assert.equal(it.w, 'had gone | goes | gone'); assert.deepEqual(m.placeDoc(it, 1), bold('goes'));
  it = m.withPlace(it, 3, 'a/b', bold('a|b'), m.withPart); assert.equal(it.w, 'had gone | goes | gone | a/b'); assert.deepEqual(m.placeDoc(it, 3), bold('a/b')); assert.deepEqual(m.placeDoc(it, 1), bold('goes'));
  it = m.withPlace(it, 1, 'goes', null, m.withPart); it = m.withPlace(it, 3, 'a/b', null, m.withPart); assert.ok(!it.rich, 'plain words keep a document');
});
test('the score in a table of results: how many were right, points where a game has points, and nothing for one not played', () => {
  const g = mini('ladder'), said = (p) => ({ mini: p });
  assert.equal(m.gameScore(g, said(run(g, ['R', 'R', 'W']).p)), '2 of 10'); assert.equal(m.gameScore(g, said(run(g, ['W']).p)), '0 of 10');
  assert.equal(m.gameScore(g, undefined), ''); assert.equal(m.gameScore(g, said(m.newPlay('a', 0))), '');
  const words = { ...m.newMini('bridge'), items: [{ w: 'cat', c: 'miaow' }, { w: 'dog', c: 'woof' }] }; assert.equal(m.gameScore(words, said({ ...m.newPlay('a', 0), a: { 0: { r: 1 }, 1: { r: 1, n: 1 } }, d: 1 })), '30 points');
});
test('each answer says how many coins there are, and a question that is back says what it is worth', () => {
  const g = mini('double', lines(3)), said = (does) => m.noteOf(run(g, does).ctx());
  assert.equal(said(['R']), 'Right. You now have 200 coins.'); assert.match(said(['R', 'W']), /^The answer is “right\d”\. You still have 200 coins\.$/); assert.equal(said(['R', 'W', 'R', 'R']), 'Right. You now have 500 coins.');
});
test('Top prize and Double up: at every size the question, the answers, the helps and the scene have places of their own, inside the screen', async () => {
  const o = await build({ stdin: { contents: "export { prizeShape } from './src/minigames/prizePlan.ts'", resolveDir: '.' }, bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent' }), { prizeShape } = await import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64'));
  const NONE = { top: 0, right: 0, bottom: 0, left: 0 }, NOTCH = { top: 47, right: 0, bottom: 34, left: 0 }, SIDE = { top: 0, right: 47, bottom: 21, left: 47 };
  for (const [w, h, safe] of [[720, 540, NONE], [1060, 620, NONE], [1400, 620, NONE], [1920, 1080, NONE], [640, 440, NONE], [390, 844, NOTCH], [360, 640, NONE], [320, 568, NONE], [844, 390, SIDE], [667, 375, NONE]]) for (const coins of [false, true]) for (const pic of [false, true]) for (const long of [false, true]) for (const pics of [false, true]) {
    const { spots: s, frame } = prizeShape(w, h, safe, { coins, open: false, rise: false, pic, long, pics }), what = `${w} by ${h}${coins ? ', coins' : ''}${pic ? ', picture' : ''}${long ? ', long' : ''}${pics ? ', pictures' : ''}`;
    const parts = { ask: s.ask, answers: s.answers, climb: s.climb, ...(coins ? { pips: s.pips } : { helps: s.helps }) };
    for (const [name, b] of Object.entries(parts)) assert.ok(b.w > 0 && b.h > 0 && b.x >= safe.left - 1 && b.y >= safe.top - 1 && b.x + b.w <= w - safe.right + 1 && b.y + b.h <= h - safe.bottom + 1, `${what}: ${name} is outside: ${JSON.stringify(b)}`);
    const all = Object.entries(parts); all.forEach(([n, a], i) => all.slice(i + 1).forEach(([m, b]) => assert.ok(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) <= 1 || Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) <= 1, `${what}: ${n} and ${m} overlap`)));
    if (coins) assert.ok(s.keep.x + s.keep.w <= s.stand.x + 1 && s.keep.y >= s.climb.y && s.keep.y + s.keep.h <= s.climb.y + s.climb.h, `${what}: the button is not beside the coins`);
    assert.ok(s.ask.h * s.ask.w + s.answers.h * s.answers.w > s.climb.w * s.climb.h * 1.5, `${what}: the scene is larger than the question and its answers`); assert.ok(s.ctl >= 38 && s.small >= 14 && frame.w > 0);
  }
});
