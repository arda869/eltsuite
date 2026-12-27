// How a minigame feels, the parts with no picture: what an answer strikes, how the start counts, where Play stands, and the
// sounds and music. Run with: node --test test/minigame-feel.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const load = async (files) => { const b = await build({ stdin: { contents: files.map((f) => `export * from './src/minigames/${f}.ts';`).join(''), resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' }); return import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')); };
const m = await load(['impact', 'feel', 'rules', 'model', 'shape']), s = await load(['sound', 'music', 'model']);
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
