// Minigames on a phone: what can be worked out without one (src/minigames/phone, pace.ts, the plans).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const from = async (contents) => { const b = await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'browser', logLevel: 'error', loader: { '.webp': 'text', '.css': 'empty' }, external: ['firebase/*'] }); return import(`data:text/javascript;base64,${Buffer.from(b.outputFiles[0].text).toString('base64')}`); };
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)) };
const { overBox } = await from("export { overBox } from './src/minigames/phone/grow.ts'");
const { freeSpot } = await from("export * from './src/minigames/phone/spot.ts'");
const kept = await from("export * from './src/minigames/phone/kept.ts'");
const { Pace, DEEP, FLAT } = await from("export * from './src/minigames/pace.ts'");
const { playShape, shapeOf, prizeShape, MINI_GAMES } = await from("export { playShape } from './src/minigames/playPlan.ts'; export { shapeOf } from './src/minigames/shape.ts'; export { prizeShape } from './src/minigames/prizePlan.ts'; export { MINI_GAMES } from './src/minigames/model.ts'");

test('a picture grows from exactly where it stands, in its own proportions', () => {
  for (const [box, W, H] of [[{ left: 20, top: 200, width: 350, height: 260 }, 390, 844], [{ left: 400, top: 60, width: 300, height: 300 }, 844, 390], [{ left: 12, top: 400, width: 170, height: 170 }, 360, 640]]) {
    const o = overBox(box, W, H), left = o.x + o.across * o.k, top = o.y + o.down * o.k;
    assert.ok(Math.abs(left - box.left) < 0.01 && Math.abs(top - box.top) < 0.01, 'its corner is the picture’s corner');
    assert.ok(Math.abs(W * o.k - 2 * o.across * o.k - box.width) < 0.01 && Math.abs(H * o.k - 2 * o.down * o.k - box.height) < 0.01, 'and it is as large');
    assert.ok(o.k <= 1);
  }
});

test('the finger stands where nothing is, stays there, moves away from what comes, and isn’t there when there is no room', () => {
  const taken = [{ x: 0, y: 0, w: 390, h: 220 }, { x: 0, y: 500, w: 390, h: 344 }], at = freeSpot(390, 844, 168, 132, taken);
  assert.ok(at && at.y >= 228 && at.y + 132 <= 492);
  assert.deepEqual(freeSpot(390, 844, 168, 132, taken, at), at, 'nothing came: it stays');
  const next = freeSpot(390, 844, 168, 132, [...taken, { x: at.x, y: at.y, w: 60, h: 40 }], at);
  assert.ok(next === null || next.x !== at.x || next.y !== at.y);
  assert.equal(freeSpot(390, 844, 168, 132, [{ x: 0, y: 0, w: 390, h: 844 }]), null);
});

test('this phone remembers which games were shown and the best score of each, apart for each person', () => {
  assert.ok(kept.firstTime('maze')); kept.wasShown('maze'); kept.wasShown('maze');
  assert.ok(!kept.firstTime('maze') && kept.firstTime('track')); assert.equal(store.get('mini-shown'), '["maze"]');
  const game = { game: 'maze', title: 'A', items: [{ w: 'a', c: 'b' }], settings: { time: 0, lives: 3 } }, k = kept.gameKey(game, 'mia');
  assert.equal(kept.bestOf(k), undefined); kept.keepBest(k, 40); kept.keepBest(k, 20); assert.equal(kept.bestOf(k), 40);
  assert.equal(kept.gameKey({ ...game, title: 'B' }, 'mia'), k, 'another title is the same game'); assert.notEqual(kept.gameKey(game, 'leo'), k); assert.notEqual(kept.gameKey({ ...game, items: [{ w: 'a', c: 'c' }] }, 'mia'), k);
  for (let i = 0; i < 230; i++) kept.keepBest('g' + i, i, 1e13 + i);
  assert.equal(Object.keys(JSON.parse(store.get('mini-bests'))).length, 200); assert.equal(kept.bestOf('g229'), 229); assert.equal(kept.bestOf('g0'), undefined);
  assert.ok(!store.get('mini-bests').includes('mia'), 'nobody’s name is in it');
  store.set('mini-bests', '"broken"'); assert.equal(kept.bestOf(k), undefined); kept.keepBest(k, 5); store.set('mini-shown', '{'); assert.ok(kept.firstTime('maze'));
});

const run = (p, gap, n) => { let steps = 0; for (let i = 0; i < n; i++) if (p.frame(typeof gap === 'function' ? gap(i) : gap)) steps++; return steps; };
test('a phone that keeps up is left alone, and a slow one goes down in small steps', () => {
  assert.equal(run(new Pace(DEEP, 0), 1 / 60, 600), 0);
  assert.equal(run(new Pace(DEEP, 0), (i) => (i % 12 ? 1 / 60 : 0.2), 600), 0, 'a stumble now and then is not a slow phone');
  assert.equal(run(new Pace(DEEP, 0), (i) => 1 / 30 + (i % 3) * 0.0005, 600), 0, 'steady at 30: the phone saves its battery');
  const slow = new Pace(DEEP, 0); assert.equal(run(slow, (i) => (i % 2 ? 0.03 : 0.04), 8 + 24), 1); assert.equal(slow.at, 1);
  run(slow, 0.05, 2000); assert.equal(slow.at, DEEP.length - 1, 'it stops at the lightest');
  const very = new Pace(FLAT, 0); run(very, 0.3, 14); assert.equal(very.at, 2, 'a very slow one takes two steps, and doesn’t wait for a whole second of pictures');
  assert.equal(new Pace(DEEP).at, DEEP.length - 1, 'the next game starts where the last one settled');
  for (const l of [DEEP, FLAT]) l.slice(1).forEach((x, i) => assert.ok(x.ratio <= l[i].ratio && x.ratio >= l[i].ratio * 0.75, 'no step is a jump'));
});

const SIZES = [[360, 640], [390, 844], [430, 932], [844, 390]], NONE = { top: 0, right: 0, bottom: 0, left: 0 }, NOTCH = { top: 47, right: 0, bottom: 34, left: 0 };
const inside = (b, w, h) => b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5;
test('as an app every game has its one button in a corner, its question at the top, and everything on the screen', () => {
  assert.equal(MINI_GAMES.length, 18); let seen = 0;
  for (const [w, h] of SIZES) for (const safe of [NONE, w < h ? NOTCH : { top: 0, right: 47, bottom: 21, left: 47 }]) for (const { k } of MINI_GAMES) {
    if (['sort', 'ladder', 'double'].includes(k)) continue;
    const s = playShape(k, w, h, safe, { pic: false, asking: false, look: 'young', app: true }), what = `${k} at ${w}x${h}`;
    for (const name of ['clue', 'mid', 'right', 'panel']) { const b = s.play[name]; if (name === 'clue' || name === 'mid') assert.ok(b, what); seen++; if (b && typeof b.x === 'number' && typeof b.w === 'number' && typeof b.h === 'number') assert.ok(inside(b, w, h), `${what}: ${name} ${JSON.stringify(b)}`); }
  }
  assert.ok(seen > 400);
  for (const [w, h] of SIZES) { const s = shapeOf(w, h, 0, NONE, { app: true, upright: true }); assert.ok(s.frame.h > 150 && s.frame.w > 200, `Speed sort at ${w}x${h}`); }
});
