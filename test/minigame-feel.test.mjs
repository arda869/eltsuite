// How a minigame feels, the parts with no picture: what an answer strikes, how the start counts, where Play stands, and the
// sounds and music. Run with: node --test test/minigame-feel.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const load = async (files) => { const b = await build({ stdin: { contents: files.map((f) => `export * from './src/minigames/${f}.ts';`).join(''), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' }); return import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')); };
const m = await load(['impact', 'feel', 'rules', 'model', 'shape', 'more', 'soundRules', 'prizeRules']), s = await load(['sound', 'music', 'model']);
const hit = (id, label, x = 0.5, y = 0.5) => ({ id, label, x, y, w: 0.2, h: 0.2 });

test('whatever is struck ends exactly as its world put it, and nothing jumps on the way', () => {
  for (const how of ['right', 'wrong', 'part', 'nudge', 'arrive']) {
    let was = m.bend(how, 0.0001);
    for (let q = 0.0001; q < 0.6; q += 0.005) { const b = m.bend(how, q) ?? { sx: 1, sy: 1, dx: 0, turn: 0 }; for (const k of ['sx', 'sy', 'dx', 'turn']) assert.ok(Math.abs(b[k] - was[k]) < 0.2, `${how} ${k} at ${q}`); assert.ok(b.sx > 0 && b.sx < 1.3 && b.sy < 1.3); was = b; }
    assert.equal(m.bend(how, 0.6), null);
  }
  assert.ok(m.bend('right', 0.09).sy > 1.1, 'it springs past its size'); assert.ok(m.HELD.right <= 0.08 && m.HELD.wrong <= 0.1, 'the hold is felt, not waited for');
});
test('a right one moves its three nearest neighbours away from it, one after another, and new things come in from the left', () => {
  const all = [hit('a', 'a', 0.1), hit('b', 'b', 0.3), hit('c', 'c', 0.5), hit('d', 'd', 0.7), hit('e', 'e', 0.9)], list = m.blows('right', all[2], all, 1000);
  assert.deepEqual(list.map((x) => x.how), ['right', 'nudge', 'nudge', 'nudge']); assert.equal(list.find((x) => x.hit.id === 'b').side, -1); assert.equal(list.find((x) => x.hit.id === 'd').side, 1); assert.ok(list[3].at > list[1].at);
  assert.deepEqual(m.arrivals([all[4], all[0], all[2]], 0, 60).map((x) => [x.hit.id, x.at]), [['a', 0], ['c', 60], ['e', 120]]);
  assert.equal(m.going(list, [], 5000).length, 0, 'nothing is kept when it is over'); assert.equal(m.going(m.blows('wrong', all[2], all, 0), m.blows('right', all[2], all, 10), 10).filter((x) => x.hit.id === 'c').length, 1);
});
test('an answer is felt on the thing that was pressed, or on the one with that word when somebody else answered', () => {
  const all = [hit('t0', 'shirt'), hit('t1', 'kitchen'), hit('t2', 'shirt')];
  assert.equal(m.struckIn(all, 'shirt', 't2').id, 't2'); assert.equal(m.struckIn(all, 'Kitchen', null).id, 't1'); assert.equal(m.struckIn(all, 'kitchen', 't0').id, 't1'); assert.equal(m.struckIn(all, undefined, 't0').id, 't0'); assert.equal(m.struckIn(all, 'nothing', null), null);
  assert.deepEqual([m.whatOf({ r: 1 }, {}), m.whatOf({ x: 1, n: 1 }, {}), m.whatOf({ n: 2 }, { n: 1 }), m.whatOf({ h: 1 }, {}), m.whatOf({ p: 2 }, { p: 1 }), m.whatOf({ v: {} }, {})], ['right', 'lost', 'wrong', 'wrong', 'part', null]);
});
test('a row of right answers counts back from the newest, and one that took two tries ends it', () => {
  const play = (a) => ({ k: 'a', go: 1, s: 0, e: 0, a });
  assert.equal(m.streakOf(play({})), 0); assert.equal(m.streakOf(play({ 0: { r: 1, t: 1 }, 1: { r: 1, n: 1, t: 2 }, 2: { r: 1, t: 3 }, 3: { r: 1, t: 4 } })), 2); assert.equal(m.streakOf(play({ 0: { r: 1, t: 1 }, 1: { x: 1, n: 1, t: 2 } })), 0);
});
test('a game counts three, two, one on every screen from the play itself, and costs no time', () => {
  const p = m.newPlay('a', 10000 + m.INTRO.first);
  assert.equal(m.gameTime(p, 10000), 0); assert.equal(m.gameTime(p, 10000 + m.INTRO.first), 0); assert.equal(m.gameTime(p, 11000 + m.INTRO.first), 1); assert.equal(m.untilGo(p, 10000), m.INTRO.first / 1000); assert.equal(m.untilGo(p, 99999), 0);
  const early = m.startNow(p, 11000); assert.equal(m.gameTime(early, 12000), 1); assert.equal(m.startNow(early, 15000), early, 'a press later changes nothing');
  const held = m.pausePlay(p, 11000), on = m.goOn(held, 20000); assert.equal(m.untilGo(held, 50000), m.untilGo(p, 11000), 'paused, it doesn’t count'); assert.equal(m.untilGo(on, 20000), m.untilGo(p, 11000)); assert.equal(m.startNow(held, 12000), held);
  assert.ok(m.INTRO.again < m.INTRO.first && m.INTRO.again >= 3 * m.COUNT * 1000);
});
test('before Play no part of the picture that is played in lies under the name or the Play button', () => {
  for (const [w, h] of [[1280, 800], [1000, 640], [800, 600], [900, 480], [844, 390], [667, 375], [390, 844], [390, 600], [340, 520], [620, 300]]) for (const flat of [true, false]) for (const upright of [true, false]) {
    const sh = m.shapeOf(w, h, 40, undefined, { flat, upright }), head = 84, foot = 128, f = m.beforePlay(sh, head, foot), beside = h < 440 && w >= 560, what = `${w}x${h}`;
    assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= w && f.y + f.h <= h, what); assert.ok(Math.abs(f.w / f.h - sh.frame.w / sh.frame.h) < 0.03, what);
    if (beside) assert.ok(f.x >= 210, what); else assert.ok(f.y >= head && f.y + f.h <= h - foot, what);
  }
});
test('every game has its own right answer, and all of them end with the same two notes', () => {
  const kinds = s.MINI_GAMES.map((g) => g.k); for (const k of kinds) { const v = s.RIGHT[k]; assert.ok(v, k); assert.ok(v.sign <= 0.4, `${k}: it says right soon`); assert.ok(v.wood || v.bell || v.pluck || v.air || v.knock, k); }
  assert.equal(new Set(kinds.map((k) => JSON.stringify(s.RIGHT[k]))).size, kinds.length, 'no two are the same');
  for (let n = -5; n < 12; n++) assert.ok(s.step5(n + 1) > s.step5(n)); assert.ok(Math.abs(s.step5(5) - 2 * s.step5(0)) < 0.01);
});
test('the music is eight bars on one scale, with rests in its tune, and goes round for ever', () => {
  const scale = new Set([0, 2, 4, 7, 9]), inScale = (n) => scale.has(((n % 12) + 12) % 12);
  let tune = 0; for (let i = 0; i < s.STEPS; i++) { const x = s.onStep(i); assert.deepEqual(x, s.onStep(i + s.STEPS)); for (const n of [x.bass, x.mid, x.tune]) if (n !== undefined) assert.ok(inScale(n), `${i}: ${n}`); if (x.tune !== undefined) tune++; }
  assert.ok(tune > 12 && tune < s.STEPS / 2);
});

test('the first questions go more slowly and the last ones a little quicker, by their place alone, and there is always time to read', () => {
  const all = Array.from({ length: 12 }, (_, k) => m.quickness(k, 12));
  assert.deepEqual([all[0], all[5], all[11]], [0.85, 1, 1.15]); assert.deepEqual(all, [...all].sort((a, b) => a - b)); assert.equal(m.quickness(0, 1), 1);
  assert.equal(m.toRead(['cat']), 3); assert.ok(Math.abs(m.toRead(['a cup of tea with some milk in it']) - (1.2 + 0.45 * 9)) < 1e-9);
  for (const k of [0, 5, 11]) for (const words of [['cat', 'dog', 'hen'], ['get on with somebody', 'run out of time', 'look forward to it']]) {
    const { up, wave } = m.popTimes(k, 12, words); assert.ok(up >= m.toRead(words) && wave > up, `${k}`);
    // A fruit can be read for most of its flight.
    assert.ok((m.FLIGHT / m.pickPace('fruit', k, 12, words)) * 0.8 >= Math.max(...words.map((w) => m.toRead([w]))) - 1e-9);
  }
  assert.ok(m.popTimes(0, 12, ['a']).up > m.popTimes(11, 12, ['a']).up);
});

test('those who pop up come one after another, their ears first, and the right word is not left alone while there are others', () => {
  for (const calm of [false, true]) { const first = [0, 1, 2].map((j) => Array.from({ length: 200 }, (_, n) => n / 100).find((t) => m.popAt(t, j, 4.5, calm) === 1)); assert.ok(calm ? first.every((t) => t === 0) : first[0] >= 0.35 && first[1] > first[0] && first[2] > first[1], `${first}`); }
  const mix = (list, seed) => m.mix(list, seed), others = ['b', 'c', 'd', 'e', 'f'];
  for (let n = 0; n < 60; n++) {
    const before = m.popWords('a', others, [], mix, 's' + n), one = before.find((w) => w !== 'a'), after = m.popWords('a', others, [one], mix, 's' + n);
    assert.equal(before.length, 3); assert.ok(before.includes('a') && after.includes('a') && !after.includes(one)); assert.equal(new Set(after).size, 3);
    // Everybody else is where they were, for somebody who comes in later.
    before.forEach((w, i) => { if (w !== one) assert.equal(after[i], w); });
  }
  assert.deepEqual(m.popWords('a', ['b'], [], mix, 's').sort(), ['a', 'b']);
});

test('a wrong fruit bursts where it lands, and every drop comes down', () => {
  for (const from of [3, 0, -2]) { const t = m.fallsFor(from, -4.5), y = from + 0.6 * t - 24 * t * t; assert.ok(Math.abs(y + 4.5) < 1e-6, `${y}`); }
  for (let n = 0; n < m.DROPS; n++) { assert.ok(m.dropOf(n, 0.1)); assert.equal(m.dropOf(n, 1), null); assert.equal(m.dropOf(n, -0.1), null); }
});

test('the hot potato gets hot and cools at moments of its own, the same for everyone, and heat is no sign of the end', () => {
  const at = { 0: 0, 1: 0, 2: 0 }; let n = 0;
  for (let i = 0; i < 300; i++) {
    const end = m.fuse('s', i); at[m.heatAt('s', i, end - 0.01).heat]++; n++; assert.deepEqual(m.heatAt('s', i, 9), m.heatAt('s', i, 9));
    let was = 0; for (let t = 0; t < end; t += 0.1) { const { tick } = m.heatAt('s', i, t); assert.ok(tick === was || tick === was + 1, `${i}: ${was} to ${tick} at ${t}`); was = tick; }
  }
  // It goes off at every heat, no more often when it is hot than it is hot at any other time.
  for (const h of [0, 1, 2]) assert.ok(at[h] / n > 0.1, JSON.stringify(at));
  let hot = 0, all = 0; for (let i = 0; i < 300; i++) for (let t = 16; t < 42; t += 1) { all++; if (m.heatAt('s', i, t).heat === 2) hot++; }
  assert.ok(Math.abs(at[2] / n - hot / all) < 0.1, `${at[2] / n} and ${hot / all}`);
});

test('Top prize shows what came of an answer a moment later on every screen, while the play has it at once', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ id: 'q' + i, w: `right${i}|bad${i}`, c: `question ${i}?` })), g = { game: 'ladder', title: '', items, settings: { time: 0, lives: 0, shuffle: false, sound: false } };
  let p = m.newPlay('k', 0), t = 2;
  for (let n = 0; n < 5; n++) {
    const long = m.breathOf(g, p, n); assert.equal(long, n >= 3 ? 1.4 : 1); p = m.answerRight(g, p, n, t); assert.ok(p.a[n].r);
    const held = m.heldBack(g, p, t + long - 0.05); assert.equal(held.said, m.rightOf(m.linesOf(g, p)[n])); assert.equal(held.play.a[n].r, undefined); assert.equal(m.momentOf(g, held.play, t + long - 0.05).ended, false);
    assert.equal(m.heldBack(g, p, t + long + 0.01), null); const after = m.momentOf(g, p, t + long + 2); assert.ok(after.ended, 'there is as much time to see it as before'); t += long + 4;
  }
  p = m.lostTurn(g, p, 5, 'bad5', t); const held = m.heldBack(g, p, t + 0.5); assert.equal(held.said, 'bad5'); assert.equal(m.climbOf(g, held.play).out, false); assert.equal(m.climbOf(g, p).out, true);
  assert.equal(m.heldBack({ ...g, game: 'double' }, p, t), null);
});

test('an answer pressed while it counts starts a quiz and is taken', () => {
  const g = { game: 'double', title: '', items: [{ id: 'a', w: 'went|goes', c: 'We ___.' }, { id: 'b', w: 'is|are', c: 'It ___.' }], settings: { time: 0, lives: 0, shuffle: false, sound: false } };
  const now = 1e12, play = m.startNow({ ...m.newPlay('k', now), s: now + 1500 }, now, 0.35), t = m.gameTime(play, now); assert.ok(t >= m.SETTLE && t < 0.5);
  assert.equal(m.quizReply(m.ctxOf(g, play, t, 'me', []), 'a:went').a[0].r, 1); assert.equal(m.untilGo(play, now), 0);
});
