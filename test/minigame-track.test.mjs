import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
// The rules of Track dash: what lies on the tracks, the runner, the gates, and the questions that come back.
const b = await build({ stdin: { contents: "export * from './src/minigames/rules.ts'; export * from './src/minigames/dashRules.ts'; export { newMini, playable, lookOf } from './src/minigames/model.ts'; export { kindOf } from './src/minigames/kinds.ts'; export { MINI_SETS, setGame } from './src/minigames/sets.ts'; export { minigameOnPaper } from './src/minigames/paper.ts';", resolveDir: '.', loader: 'ts' }, bundle: true, write: false, format: 'esm', loader: { '.webp': 'dataurl', '.css': 'empty' } });
const m = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
const seeds = Array.from({ length: 120 }, (_, i) => 's' + i);
const BE = [['is | are | am', 'She … ill.'], ['are | is | am', 'We … late.'], ['am | is | are', 'I … here.'], ['is | are', 'It … cold.']].map(([w, c]) => ({ w, c }));
const mini = (items = BE, settings = {}) => ({ ...m.newMini('track'), items, settings: { ...m.newMini('track').settings, shuffle: false, ...settings } });
const at = (g, p, t) => m.ctxOf(g, p, t, 'me'), KINDS = ['', 'low', 'high', 'block'];

test('there is always a safe way through, and time to get to it', () => {
  for (const blocks of [1, 2]) for (const pace of [0, 1, 2]) for (const seed of seeds) for (const from of [0, 20]) {
    const g = mini(BE, { blocks, pace }), leg = m.legOf(g, m.newPlay(seed, 0), BE[0], 0, from);
    assert.equal(leg.rows.length, blocks * 2);
    leg.rows.forEach((r, k) => {
      assert.ok(r.on.every((x) => KINDS.includes(x))); assert.ok(r.on.some((x) => x !== 'block'), 'every track is closed');
      if (k) assert.ok(r.t - leg.rows[k - 1].t >= 1.4, 'too close together');
      assert.ok(r.t + 0.7 < leg.ask, 'something lies in the way while the question is asked');
    });
    assert.ok(leg.rows[0].t >= (from ? 1.6 : 3), 'the first comes too soon');
    // Coins lead along the safe way: nobody has to run into something for one.
    for (const c of leg.coins) { const r = leg.rows.find((x) => Math.abs(x.t - c.t) < 0.05); if (r) assert.ok(r.on[c.lane] !== 'block', 'a coin in something closed'); }
  }
});
test('somebody who plays the safe way is never hit, at any speed', () => {
  for (const pace of [0, 1, 2]) for (const seed of seeds) {
    const leg = m.legOf(mini(BE, { blocks: 2, pace }), m.newPlay(seed, 0), BE[0], 0, 0); let v = null, when = 0;
    const steer = (to, t) => { const n = m.steer3(v, when, t, to); if (n) { v = n; when = t; } };
    for (const r of leg.rows) {
      const lane = r.on.findIndex((x) => x === '') >= 0 ? r.on.indexOf('') : r.on.findIndex((x) => x !== 'block'), what = r.on[lane];
      steer(lane, r.t - 0.65); if (what) steer(what === 'low' ? 'up' : 'down', r.t - 0.38);
      for (const d of [-0.07, 0, 0.07]) { const p = m.poseAt(v, when, r.t + d); assert.equal(p.lane, lane); assert.ok(!m.hitsIt(what, p), `${seed}: hit by ${what} at ${d}`); }
    }
  }
});
test('no obstacles when the teacher wants none, and always time to read', () => {
  const none = m.legOf(mini(BE, { blocks: 0 }), m.newPlay('a', 0), BE[0], 0, 0); assert.equal(none.rows.length, 0); assert.ok(none.coins.length);
  const long = { w: 'because it was raining | although it was raining | so it was raining', c: 'We stayed at home the whole afternoon and played cards together …' };
  for (const pace of [0, 1, 2]) {
    const time = (it) => { const l = m.legOf(mini([it, BE[1]], { pace }), m.newPlay('a', 0), it, 0, 0); return l.gate - l.ask; };
    assert.ok(time(BE[0]) >= 3); assert.ok(time(long) > time(BE[0]) + 2, 'a long question needs longer');
  }
  assert.ok(m.legOf(mini(BE, { pace: 0 }), m.newPlay('a', 0), BE[0], 0, 0).v < m.legOf(mini(BE, { pace: 2 }), m.newPlay('a', 0), BE[0], 0, 0).v);
});
test('the runner: across, up and down, and the same on every screen', () => {
  let v = m.steer3(null, 0, 5, 'left'); assert.deepEqual([v.x, v.l], [1, 0]); assert.equal(m.poseAt(v, 5, 5).x, 1); assert.equal(m.poseAt(v, 5, 5.3).x, 0); assert.equal(m.poseAt(v, 5, 5.3).lane, 0);
  assert.equal(m.steer3(v, 5, 6, 'left'), null, 'there is no fourth track'); assert.equal(m.steer3(v, 5, 6, 0), null);
  v = m.steer3(v, 5, 6, 'up'); assert.ok(m.poseAt(v, 6, 6 + m.JUMP / 2).y > 1.7); assert.equal(m.poseAt(v, 6, 6 + m.JUMP).y, 0); assert.equal(m.steer3(v, 6, 6.3, 'up'), null, 'no jump from the air');
  const across = m.steer3(v, 6, 6.2, 2); assert.equal(across.j, 6, 'a jump goes on while it changes track'); assert.ok(m.poseAt(across, 6.2, 6.4).y > 1);
  const down = m.steer3(v, 6, 6.3, 'down'); assert.equal(m.poseAt(down, 6.3, 6.5).y, 0); assert.equal(m.poseAt(down, 6.3, 6.6).low, 1);
  assert.ok(m.isSteer3(down)); for (const bad of [null, 3, {}, { x: 1, l: 5 }, { x: 'a', l: 1 }]) assert.ok(!m.isSteer3(bad));
});
test('the gates: each answer once, the right one among them, and a closed track for two', () => {
  const lanes = new Set();
  for (const seed of seeds) {
    const a = m.gatesOf(mini(), BE[0], seed), w = a.map((x) => x?.w); assert.deepEqual([...w].sort(), ['am', 'are', 'is']); lanes.add(w.indexOf('is'));
    const two = m.gatesOf(mini(), BE[3], seed); assert.equal(two.filter((x) => !x).length, 1); assert.deepEqual(two.flatMap((x) => (x ? [x.w] : [])).sort(), ['are', 'is']);
  }
  assert.equal(lanes.size, 3);
  // Words and clues from another game: the other words are the wrong answers, and never the same one twice.
  const words = [['cup', 'You drink from it.'], ['plate', 'You eat from it.'], ['Cup', 'It holds tea.']].map(([w, c]) => ({ w, c }));
  for (const seed of seeds) assert.deepEqual(m.gatesOf(mini(words), words[0], seed).map((x) => x?.w ?? null).sort(), ['cup', 'plate', null].sort());
  // Pictures only when every answer has one.
  const pics = [['cat', 'a.png'], ['dog', 'b.png'], ['cow', 'c.png']].map(([w, p]) => ({ w, c: '', p: [p] }));
  assert.ok(m.gatesOf(mini(pics), pics[0], 'a').every((x) => x.p)); assert.ok(m.gatesOf(mini([...pics.slice(0, 2), { w: 'hen', c: 'It lays eggs.' }]), pics[0], 'a').every((x) => !x.p));
  assert.equal(m.playable([{ w: 'cat', c: '' }], 'track').length, 0, 'a word alone asks nothing');
  assert.equal(m.playable(BE, 'bridge')[0].w, 'is', 'the wrong answers stay out of the other games');
});
const lane = (g, p, t, word) => { const c = at(g, p, t); return m.gatesOf(g, m.linesIn(g, m.seedOf(p))[c.i], m.keyOf(m.seedOf(p), c.i, c.from)).findIndex((x) => (word === null ? !x : x?.w === word)); };
test('the finished sentence stays on the plate until the next question, and only the first run says what to do', () => {
  const g = mini(BE, { lives: 3 }), plate = (play, t) => m.kindOf('track').plate(at(g, play, t)); let p = m.newPlay('a', 0);
  assert.match(plate(p, 0.1), /^Jump over/);
  p = m.replied(g, p, `g:${lane(g, p, 10, 'is')}:0`, 10, 'mia'); assert.equal(plate(p, 10.5), '“She is ill.” is right.');
  let t = 10.5; while (at(g, p, t).i === 0) t += 0.25;
  assert.equal(plate(p, t), '“She is ill.” is right.'); while (plate(p, t) !== 'We … late.') { assert.equal(plate(p, t), '“She is ill.” is right.'); t += 0.25; assert.ok(t < 60); }
});
test('a wrong one costs one heart and comes back after the others; a right one brings its stars', () => {
  const g = mini(BE, { lives: 3 }); let p = m.newPlay('a', 0), t = 10;
  p = m.replied(g, p, `g:${lane(g, p, t, 'are')}:6`, t, 'mia'); assert.equal(m.livesLeft(g, p, 0), 2); assert.equal(m.scoreOf(p), 0); assert.deepEqual(p.a[0].w, ['are']);
  assert.ok(m.momentOf(g, p, t + 0.5).ended); assert.equal(m.momentOf(g, p, t + 0.5).i, 0); assert.match(m.kindOf('track').plate(at(g, p, t + 0.5)), /^The answer is “She is ill\.”$/);
  t += 12; assert.equal(at(g, p, t).i, 1, 'the others come first');
  p = m.replied(g, p, `g:${lane(g, p, t, 'are')}:6`, t, 'mia'); assert.equal(m.scoreOf(p), 26); assert.equal(p.a[1].r, 1);
  t += 12; p = m.replied(g, p, 'g:' + lane(g, p, t, 'am') + ':0', t); t += 12; assert.equal(at(g, p, t).i, 3); p = m.replied(g, p, 'g:' + lane(g, p, t, 'is') + ':0', t);
  t += 12; const c = at(g, p, t); assert.equal(c.i, 0, 'the wrong one comes back'); assert.ok(!c.ended); assert.equal(p.d, undefined);
  p = m.replied(g, p, 'g:' + lane(g, p, t, 'is') + ':4', t); assert.ok(p.d, 'over when all are right'); assert.equal(m.rightCount(p), 4); assert.equal(p.a[0].b, 4, 'the stars of the lost run are not counted'); assert.equal(m.resultOf(g, p).missed.length, 1);
});
test('a closed track costs no heart, and three wrong answers end the question, not the game; hearts are only about the answers', () => {
  const g = mini([BE[3], BE[0]], {}); let p = m.newPlay('a', 0);
  p = m.replied(g, p, 'g:' + lane(g, p, 9, null) + ':5', 9); assert.equal(m.livesLeft(g, p, 0), 3); assert.equal(p.d, undefined); assert.match(m.kindOf('track').plate(at(g, p, 9.3)), /track is closed/); assert.equal(at(g, p, 15).i, 1);
  p = m.replied(g, p, 'a:am', 15); assert.ok(!p.d); for (let n = 0, t = 30; n < 9 && !p.a[1].x; n++, t += 15) p = m.replied(g, p, at(g, p, t).i === 1 ? 'a:am' : 'g:' + lane(g, p, t, null) + ':0', t);
  assert.equal(p.a[1].n, 3); assert.ok(p.a[1].x); assert.ok(!p.d, 'the other question is still there');
});
test('two screens at the same gate settle it once', () => {
  const g = mini(BE, { lives: 3 }), p = m.newPlay('a', 0), l = lane(g, p, 9, 'are'), r = lane(g, p, 9, 'is');
  const one = m.replied(g, p, `g:${l}:3`, 9, 'mia'), two = m.replied(g, p, `g:${l}:3`, 9.2, 'leo'), both = m.mergePlays(p, two, one);
  assert.equal(m.livesLeft(g, both, 0), 2, 'one mistake costs one heart'); assert.equal(both.a[0].w.length, 1);
  const good = m.mergePlays(p, m.replied(g, p, `g:${r}:3`, 9.2, 'leo'), m.replied(g, p, `g:${r}:3`, 9, 'mia')); assert.equal(m.scoreOf(good), 23);
});
test('fewer questions, the same ones on every screen; a streak is a little quicker', () => {
  const g = mini(m.setGame(m.MINI_SETS.find((s) => s.id === 'track-be')).items, { rounds: 5 });
  assert.equal(m.linesIn(g, 'x').length, 5); assert.deepEqual(m.linesIn(g, 'x'), m.linesIn(g, 'x')); assert.ok(new Set(seeds.map((s) => m.linesIn(g, s).map((i) => i.c).join())).size > 5);
  let p = m.newPlay('a', 0), t = 9; for (let k = 0; k < 3; k++, t += 12) { const c = at(g, p, t); p = m.replied(g, p, 'a:' + m.questionOf(m.linesIn(g, m.seedOf(p))[c.i]).right, t); }
  assert.equal(m.streakTo(p, -1), 3); assert.match(m.kindOf('track').facts(at(g, p, t))[0].text, /3 in a row/);
  const quick = m.legOf(g, p, m.linesIn(g, m.seedOf(p))[3], 3, t), first = m.legOf(g, m.newPlay('a', 0), m.linesIn(g, m.seedOf(p))[3], 3, t); assert.ok(quick.v > first.v);
});
test('on paper: answers to circle, and the key', () => {
  const { blocks, count, answers } = m.minigameOnPaper({ mini: mini() }, 2); assert.equal(count, 4); assert.deepEqual(answers.map((a) => [a.n, a.text]), [[3, 'is'], [4, 'are'], [5, 'am'], [6, 'is']]);
  assert.equal(blocks[0].runs[0].t, 'Circle the right answer.'); assert.deepEqual([...blocks[1].runs.at(-1).options].sort(), ['am', 'are', 'is']); assert.equal(blocks[4].runs.at(-1).options.length, 2);
});

/** The whole game in the simple look with nothing drawn: the play, the clock and the keys, as MiniPlayer keeps them. step: seconds between two pictures.
 * press: which key, asked every tenth of a second between the pictures. Gives what was judged at each gate. */
async function run(seed, step, press) {
  const { outputFiles: [o] } = drawn ??= await build({ stdin: { contents: "export { track } from './src/minigames/flat/track.ts';", resolveDir: '.', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
  globalThis.document ??= { createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 10 }) }) }) };
  const { track } = await import('data:text/javascript;base64,' + Buffer.from(o.text).toString('base64')), any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 1 : any()), apply: any, set: () => true });
  const g = mini([['station', 'Trains stop here.'], ['ticket', 'You need one.'], ['coffee', 'You drink it.']].map(([w, c]) => ({ w, c }))), judged = []; let p = m.newPlay(seed, 0), now = 0, hits = [], key = '', mark = '';
  const c = () => { const x = at(g, p, now); return x && !x.ended ? x : null; }, line = (x) => m.linesIn(g, m.seedOf(p))[x.i], gates = (x) => m.gatesOf(g, line(x), m.keyOf(m.seedOf(p), x.i, x.from)), gateAt = (x) => x.from + m.legOf(g, p, line(x), x.i, x.from).gate;
  const world = track(new Proxy({ w: 1000, h: 750, tall: false, all: { l: 0, t: 0, r: 1000, b: 750 }, fit: () => ({ size: 30 }), api: { game: g, seed: m.seedOf(p), calm: false, me: 'me', now: () => ({ play: p, game: g, g: now, ended: m.momentOf(g, p, now)?.ended }), mine: () => true, rival: () => null, tally() {}, sound() {}, say() {}, hits: (h) => { hits = h; }, zones: () => ({ field: { x: 0, y: 0.1, w: 1, h: 0.3 } }),
    steer: (v) => { if (c()) { p = m.steered(p, v, now, 'me'); follow(); } }, reply: (v) => { const x = c(); if (!x) return; judged.push({ said: gates(x)[Number(v.split(':')[1])].w, right: line(x).w }); p = m.replied(g, p, v, now, 'me', []); follow(); } } }, { get: (s, k) => (k in s ? s[k] : any()) }));
  function follow() { const q = m.momentOf(g, p, now); if (!q) return; const is = m.markOf(p, q.i), k = `${q.i}:${q.from}`, was = k === key && mark; mark = JSON.stringify(is); if (k !== key) { key = k; world.load(q.i, q.from, is); } world.steer(p.m ?? null); if (was && was !== mark) world.change(is, JSON.parse(was)); }
  follow();
  for (let n = 0; m.momentOf(g, p, now) && now < 300; n++) {
    const next = now + step * (0.7 + 0.6 * Math.abs(Math.sin(n * 7 + step)));
    for (let k = now + 0.1; k < next; k += 0.1) { now = k; follow(); const x = c(), to = x && press({ x, now, gate: gateAt(x), lane: (w) => String(gates(x).findIndex((a) => a.w === w) + 1), right: line(x).w, asked: hits.length > 0 }); if (to) world.key(to); }
    now = next; world.tick(Math.min(step, 0.1), now); follow();
  }
  assert.ok(now < 300, `${seed}, ${step} s: the run never ends`); return judged;
}
let drawn;
test('on a slow machine a key counts for the gate it was pressed for, and one after the gate for the next', async () => {
  for (const step of [0.2, 0.35, 0.5, 1.2]) for (const seed of seeds.slice(0, 25)) {
    // Pressed as soon as the answers are seen: right each time, and nothing is asked twice.
    const good = await run(seed, step, (s) => (s.asked ? s.lane(s.right) : '')); assert.deepEqual(good.map((x) => x.said === x.right), [true, true, true], `${seed}, ${step} s`);
    // On a wrong track at the gate, and then the right key before the picture that shows it: the gate was the wrong one.
    let late = 0, first = true; const slips = await run(seed, step, (s) => { if (s.x.i !== 0 || !first) return s.asked ? s.lane(s.right) : ''; if (s.now < s.gate) return s.asked ? s.lane(s.right === 'ticket' ? 'coffee' : 'ticket') : ''; late++; first = false; return s.lane(s.right); });
    if (late) assert.ok(slips[0].said !== slips[0].right, `${seed}, ${step} s: a key after the gate changed it`);
  }
});
