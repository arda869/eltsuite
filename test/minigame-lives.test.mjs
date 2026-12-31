// Hearts belong to words (src/minigames/rules.ts): every word is asked, what was missed comes back at the end, and nothing else is asked again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ stdin: { contents: `export * from './src/minigames/rules.ts'; export * from './src/minigames/classicRules.ts'; export * from './src/minigames/report.ts'; export { MINI_GAMES, newMini, playable } from './src/minigames/model.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { MINI_SETS, setGame } from './src/minigames/sets.ts'; export { sampleSet } from './src/startPages/wordSets.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const gameOf = (k, settings = {}) => { const s = m.MINI_SETS.find((x) => x.game === k), g = s ? m.setGame(s) : { ...m.newMini(k), items: m.sampleSet(k).items }; return { ...g, settings: { ...g.settings, time: 0, ...settings } }; };
const HEARTS = m.MINI_GAMES.map((g) => g.k).filter((k) => m.livesLeft(gameOf(k), m.newPlay('a', 0)) !== null);
const BACK = HEARTS.filter((k) => !m.kindOf(k).later);
/** A whole game: what is done with each question, by the word's place and which time it is asked (0, 1, 2). */
function whole(g, does, p = m.newPlay('seed', 0, null, g)) {
  const asked = []; let at = 0;
  for (let n = 0; n < 5000 && !p.d; n++) {
    const q = m.momentOf(g, p, at); if (!q) break; if (q.ended) { at += 0.5; continue; }
    const what = does(m.baseOf(q.i), Math.floor(q.i / 1000)); asked.push(q.i); at += 3;
    if (what === 'slip') p = m.answerWrong(g, p, q.i, 'no', at); if (what === 'lost') for (let k = 0; k < 3; k++) p = m.answerWrong(g, p, q.i, 'no' + k, at); else p = m.answerRight(g, p, q.i, at + 1);
    at += 1;
  }
  return { p, asked };
}
test('which games have hearts', () => assert.deepEqual(m.MINI_GAMES.map((g) => g.k).filter((k) => !HEARTS.includes(k)).sort(), ['double', 'ladder', 'noughts', 'potato']));
test('every word is asked once before anything comes back, and the game never ends early', () => {
  for (const k of BACK) for (const lives of [0, 1, 3]) {
    const g = gameOf(k, { lives }), n = m.wordsOf(g).length, { p, asked } = whole(g, () => 'lost');
    assert.equal(asked.length, n * 3, `${k}: each word three times at most`); assert.equal(new Set(asked.slice(0, n)).size, n); assert.ok(asked.slice(0, n).every((i) => i < 1000), k); assert.ok(asked.slice(n).every((i) => i >= 1000), k); assert.equal(p.d, 1); assert.equal(m.scoreOf(p, g), 0);
  }
});
test('a missed one comes back until it is right, and only that one', () => {
  for (const k of BACK) {
    const g = gameOf(k), n = m.wordsOf(g).length, { p, asked } = whole(g, (i, time) => (i === 1 && time < 2 ? 'lost' : 'right'));
    assert.deepEqual(asked.filter((i) => i >= 1000), [1001, 2001], k);
    const r = m.resultOf(g, p); assert.equal(r.right, n, k); assert.equal(r.total, n); assert.equal(r.missed.length, 1); assert.ok(r.full, 'won back: three stars'); assert.equal(m.rowsOf(g, p).filter((x) => x.state === 'right').length, n);
  }
});
test('a slip brings a word back, but not where an answer is built from parts', () => {
  for (const k of BACK) { const { asked } = whole(gameOf(k), (i, time) => (i === 1 && !time ? 'slip' : 'right')); assert.equal(asked.filter((i) => i >= 1000).length, m.kindOf(k).built ? 0 : 1, k); }
  assert.deepEqual(BACK.filter((k) => m.kindOf(k).built).sort(), ['bridge', 'bugs', 'echo', 'train']);
});
test('a word that is back is a new question: full hearts, nothing crossed out, points as for a second try', () => {
  const g = gameOf('balloon'), first = m.orderOf(g, m.newPlay('seed', 0))[0], { p } = whole(g, (i, time) => (i === first && !time ? 'lost' : 'right')), n = m.wordsOf(g).length;
  assert.equal(p.a[first].x, 1); assert.equal(p.a[1000 + first].r, 1); assert.equal(p.a[1000 + first].w, undefined); assert.equal(m.scoreOf(p, g), (n - 1) * 20 + 10);
  assert.deepEqual([...m.choicesFor(g, 1000 + first, 4, 's')].sort().includes(m.wordsOf(g)[first].w), true);
});
test('being caught in the maze costs no heart, ever; an animal that has walked past three times is a miss', () => {
  let g = gameOf('maze'), p = m.newPlay('a', 0), i = m.currentWord(g, p); for (let n = 1; n < 9; n++) p = m.caught(g, p, i, n);
  assert.equal(m.livesLeft(g, p, i), 3); assert.equal(m.currentWord(g, p), i); assert.equal(p.a[i].h, 8); p = m.answerRight(g, p, i, 20); assert.equal(m.scoreOf(p, g), 20); assert.deepEqual(m.missedWords(g, p), []);
  g = gameOf('safari'); p = m.newPlay('a', 0); i = m.currentWord(g, p); for (let n = 1; n < 4; n++) p = m.caught(g, p, i, n); assert.equal(p.a[i].x, 1);
});
test('the time still ends a game that has one, and the list has only what was asked', () => {
  const g = gameOf('popup', { time: 20, shuffle: false }); let p = m.answerWrong(g, m.newPlay('a', 0), 0, 'no', 3); p = m.answerRight(g, p, 0, 5); p = m.timeUp(g, p, 20);
  assert.equal(p.d, 1); assert.deepEqual(m.resultOf(g, p).missed, [m.kindOf('popup').name(m.wordsOf(g)[0])]); assert.equal(m.resultOf(g, p).full, false);
});
test('only the learner’s words come back when a teacher takes turns, and to the learner', () => {
  const g = gameOf('popup', { shuffle: false }), two = [{ id: 'mia', name: 'Mia' }, { id: 't', name: 'Ann', teacher: true, plays: 1 }]; let p = m.newPlay('a', 0);
  for (let n = 0, at = 1; n < 60 && !p.d && (m.currentWord(g, p) ?? 0) < 1000; n++, at += 5) { p = m.tidy(g, p, at, 'mia', two); const i = m.currentWord(g, p); for (let k = 0; k < 3; k++) p = m.answerWrong(g, p, i, 'no' + k, at); }
  const back = m.currentWord(g, p); assert.equal(back, 1000); assert.equal(m.turnOf(g, p, back, two), 'mia'); p = m.answerRight(g, p, back, 999); assert.equal(m.currentWord(g, p), 1002, 'the second word was the teacher’s');
});
test('the ones that are back are counted by themselves', () => {
  const g = gameOf('popup', { shuffle: false }), n = m.wordsOf(g).length, places = []; let p = m.newPlay('a', 0), at = 0;
  while (!p.d) { const i = m.currentWord(g, p), q = m.numberOf(g, p, i); at += 5; if (i >= 1000) places.push(`${i}: ${q.n} of ${q.of}`); else assert.deepEqual(q, { n: i + 1, of: n }); for (let k = 0; k < 3; k++) p = i === 1 || i === 3 || i === 1003 ? m.answerWrong(g, p, i, 'no' + k, at) : p; p = m.answerRight(g, p, i, at); }
  assert.deepEqual(places, ['1001: 1 of 2', '1003: 2 of 2', '2003: 1 of 1']);
});
test('two screens bring the same word back, and settle it once', () => {
  const g = gameOf('popup', { shuffle: false }), n = m.wordsOf(g).length, lostOne = { ...m.newPlay('a', 0), e: 90, a: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, i ? { r: 1, t: i * 5 } : { n: 3, x: 1, t: 1 }])) };
  assert.equal(m.currentWord(g, lostOne), 1000); const a = m.answerRight(g, lostOne, 1000, 95, 'mia'), b = m.answerRight(g, lostOne, 1000, 95.2, 'leo'), both = m.mergePlays(lostOne, b, a); assert.equal(both.a[1000].u, 'mia'); assert.equal(m.scoreOf(both, g), n * 20 - 10); assert.equal(both.d, 1);
});
test('an older game that is over reads as it did', () => {
  const g = gameOf('popup', { shuffle: false }), old = { k: 'a', go: 1, s: 0, e: 30, d: 1, a: { 0: { r: 1, t: 3 }, 1: { n: 3, x: 1, t: 9, w: ['a', 'b', 'c'] } } };
  assert.equal(m.currentWord(g, old), null); assert.equal(m.scoreOf(old, g), 20); assert.equal(m.rightCount(old), 1); assert.match(m.miniProgress(g, old), new RegExp(`^Finished: 1 of ${m.wordsOf(g).length} right · 20 points$`)); assert.equal(m.resultOf(g, old).missed.length, 1);
});
test('Play the ones you missed asks those and no others, in every game with hearts', () => {
  for (const k of HEARTS) for (const extra of k === 'track' ? [{}, { rounds: 5 }] : k === 'missing' ? [0, 1, 2, 3, 4].map((change) => ({ change })) : [{}]) {
    const g = gameOf(k, extra), first = m.newPlay('seed', 0, null, g); let p = first, names = [];
    if (k === 'track') { const ids = m.orderOf(g, p); p = { ...p, d: 1, a: Object.fromEntries(ids.map((i) => [i, i === 1 || i === 3 ? { n: 1, r: 1, t: i + 1 } : { r: 1, t: i + 1 }])) }; } else p = whole(g, (i, time) => ((i === 1 || i === 3) && !time ? 'lost' : 'right')).p;
    names = m.missedWords(g, p).map(m.kindOf(k).name); const only = m.missedAt(g, p), next = m.newPlay(p.k, 0, p, g, { only }); assert.equal(names.length, 2, k);
    const asks = m.orderOf(g, next).map((i) => m.kindOf(k).name(m.wordsOf(g, next)[i]));
    if (k === 'missing') { const all = m.playable(g.items, k); assert.equal(asks.length, only.length); asks.forEach((a, n) => assert.ok(a.includes(all[only[n]].w), `${a}: ${all[only[n]].w}`)); } else assert.deepEqual([...asks].sort(), [...names].sort(), k);
    const end = k === 'track' ? null : whole(g, () => 'right', next); if (end) { assert.equal(m.resultOf(g, end.p).total, only.length); assert.ok(m.resultOf(g, end.p).full); assert.equal(m.rowsOf(g, end.p).length, only.length); }
    assert.equal(m.newPlay(p.k, 0, next, g).only, undefined, 'Play again is the whole game');
  }
  for (const k of ['noughts', 'ladder', 'double', 'potato']) assert.deepEqual(m.missedAt(gameOf(k), { ...m.newPlay('a', 0), d: 1, a: { 0: { n: 1, x: 1, t: 2 } } }), [], k);
});
test('What’s missing starts with six, wrong answers were there earlier, and a missed thing is missing again', () => {
  const things = Array.from({ length: 12 }, (_, i) => ({ w: `thing ${i}`, c: '' })), s = m.newMini('missing').settings;
  for (const change of [0, 1, 2, 3, 4]) for (let n = 0; n < 30; n++) {
    const seed = `s${n}:1`, set = { ...s, change }; assert.equal(m.trayAt(things, set, seed, 0).before.filter((x) => x !== null).length, 6);
    const seen = new Set(m.trayAt(things, set, seed, 0).before.concat(m.trayAt(things, set, seed, 1).before, m.trayAt(things, set, seed, 2).before)), t = m.trayAt(things, set, seed, 3), here = new Set(t.after), unseen = things.map((_, i) => i).filter((i) => !seen.has(i) && !here.has(i) && !t.answers.includes(i));
    const wrong = m.trayChoices(things, t, set, seed, 3).filter((x) => !t.answers.includes(x)), earlier = things.map((_, i) => i).filter((i) => seen.has(i) && !here.has(i) && !t.answers.includes(i));
    if (t.kind !== 'moves') assert.ok(wrong.filter((x) => seen.has(x)).length >= Math.min(wrong.length, earlier.length), `${unseen.length} unseen`);
    for (const r of [1002, 2002]) { const a = m.trayAt(things, set, seed, 2), b = m.trayAt(things, set, seed, r); assert.deepEqual([...b.answers].sort(), [...a.answers].sort()); assert.notDeepEqual(a.before, b.before); if (b.kind === 'moves') { const q = b.before.indexOf(b.answers[0]), z = b.after.indexOf(b.answers[0]); assert.ok(Math.abs(q - z) > 1); } }
  }
  assert.equal(m.answersBy(s, 'young'), m.BY.choose); assert.equal(m.answersBy(s, 'adult'), m.BY.type); assert.equal(m.answersBy({ ...s, by: 2 }, 'young'), 2);
});
test('Noughts and crosses: one game as before, best of three when it was started alone, and the teacher’s own choice first', () => {
  const s = m.newMini('noughts').settings; assert.equal(m.boardOf(s).best, 1); assert.equal(m.boardOf(s, 3).best, 3); assert.equal(m.boardOf({ ...s, best: 1 }, 3).best, 1); assert.equal(m.boardOf({ ...s, best: 5 }).best, 5);
});
test('Balloon pop and Fruit catch: on every screen all four answers are inside the picture, so each can be pressed', async () => {
  const o = await build({ stdin: { contents: `export { playShape } from './src/minigames/playPlan.ts'; export { pickField } from './src/minigames/more.ts';`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
  const p = await import('data:text/javascript;base64,' + Buffer.from(o.outputFiles[0].text).toString('base64'));
  for (const k of ['balloon', 'fruit']) for (const [w, h] of [[1920, 1080], [1440, 900], [1200, 750], [1024, 768], [820, 1180], [390, 844], [844, 390]]) for (const left of [0, 47]) {
    const s = p.playShape(k, w, h, { top: left ? 20 : 0, right: 0, bottom: 0, left }, {}), { field: f } = s.zones, x = s.frame.x + f.x * s.frame.w; assert.ok(Math.abs(f.x + f.w / 2 - 0.5) < 0.03, `${k}, ${w} by ${h}: the picture’s middle is the middle of the answers (${f.x + f.w / 2})`); assert.ok(x >= left - 9 && x + f.w * s.frame.w <= w + 1);
  }
});
