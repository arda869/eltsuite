// The phone's short vibrations (src/lib/buzz.ts): one place for them, never too many, off when they are turned off, and
// nothing that tells a learner in an exam whether an answer is right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';

const out = await build({ stdin: { contents: `export * from './src/lib/buzz.ts'; export { isSure, letGo } from './src/lib/touch.ts'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const code = out.outputFiles[0].text, need = (await import('node:module')).createRequire(import.meta.url);

/** A device: a phone unless it says otherwise. `t` is its clock. */
function device({ coarse = true, vibrates = true, active = true, app = null } = {}) {
  const d = { t: 1000, felt: [], kept: {}, due: [] };
  const window = { addEventListener() {}, matchMedia: (q) => ({ matches: q === '(pointer: coarse)' && coarse }), setTimeout: (f, ms) => d.due.push({ f, at: d.t + ms }), clearTimeout: (id) => { if (d.due[id - 1]) d.due[id - 1].f = null; } };
  const navigator = { userActivation: { hasBeenActive: active }, ...(vibrates ? { vibrate: (p) => (d.felt.push(p), true) } : {}) };
  const store = { getItem: (k) => d.kept[k] ?? null, setItem: (k, v) => { d.kept[k] = v; }, removeItem: (k) => { delete d.kept[k]; } };
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', 'window', 'navigator', 'localStorage', 'performance', 'globalThis', code)(mod, mod.exports, need, window, navigator, store, { now: () => d.t }, { Capacitor: app });
  d.pass = (ms) => { d.t += ms; for (const x of d.due) if (x.f && x.at <= d.t) { const { f } = x; x.f = null; f(); } };
  return Object.assign(d, mod.exports);
}

test('each kind has its own short pattern', () => {
  const d = device();
  for (const k of ['tick', 'pick', 'done', 'no']) { d.buzz(k); d.pass(500); }
  assert.deepEqual(d.felt, [d.PATTERN.tick, d.PATTERN.pick, d.PATTERN.done, d.PATTERN.no]);
  for (const p of Object.values(d.PATTERN)) assert.ok(p.reduce((a, b) => a + b) <= 100, 'none is longer than a tenth of a second');
});
test('no more than one in 80 ms: ticks are left out, an answer waits', () => {
  const d = device();
  for (let i = 0; i < 40; i++) { d.buzz('tick'); d.pass(10); } // 400 ms of ticks
  assert.ok(d.felt.length <= 5 && d.felt.length >= 4, String(d.felt.length));
  d.pass(500); d.felt.length = 0;
  d.buzz('tick'); d.pass(5); d.buzz('done'); assert.equal(d.felt.length, 1);
  d.pass(200); assert.deepEqual(d.felt, [d.PATTERN.tick, d.PATTERN.done]);
});
test('turned off, nothing vibrates, not even what was waiting; it stays off on this device', () => {
  const d = device();
  assert.equal(d.buzzOn(), true, 'on at first');
  d.buzz('tick'); d.buzz('no'); d.setBuzz(false); d.pass(300); assert.equal(d.felt.length, 1);
  for (const k of ['tick', 'pick', 'done', 'no']) { d.buzz(k); d.pass(300); }
  assert.equal(d.felt.length, 1); assert.equal(d.kept['ll.vibration'], 'off');
  d.setBuzz(true); d.buzz('pick'); assert.equal(d.felt.length, 2);
});
test('a computer, a phone that can’t, and a page nobody has touched yet: nothing, and no error', () => {
  for (const [what, can] of [[{ coarse: false }, false], [{ vibrates: false }, false], [{ active: false }, true]]) {
    const d = device(what); assert.equal(d.canBuzz(), can); d.buzz('done'); d.pass(300); assert.deepEqual(d.felt, []);
  }
});
test('in the iPhone app its own plugin does it; without the plugin nothing is offered', () => {
  const said = [], Haptics = { impact: async (o) => said.push(o.style), notification: async (o) => said.push(o.type) };
  const d = device({ vibrates: false, app: { isNativePlatform: () => true, Plugins: { Haptics } } });
  assert.ok(d.canBuzz()); for (const k of ['tick', 'pick', 'done', 'no']) { d.buzz(k); d.pass(500); }
  assert.deepEqual(said, ['LIGHT', 'MEDIUM', 'SUCCESS', 'WARNING']);
  assert.equal(device({ vibrates: false, app: { isNativePlatform: () => true, Plugins: {} } }).canBuzz(), false);
  const bad = device({ vibrates: false, app: { isNativePlatform: () => true, Plugins: { Haptics: { impact: () => { throw Error('no'); } } } } }); bad.buzz('tick');
});
test('Check: an exam says nothing, right or wrong, and work with no score to tell always feels the same', () => {
  const { afterCheck } = device();
  for (const score of [0, 1, 3]) {
    assert.equal(afterCheck({ exam: true, score, total: 3 }), null);
    assert.equal(afterCheck({ exam: true, told: false, score, total: 3 }), null);
    assert.equal(afterCheck({ told: false, score, total: 3 }), 'done');
  }
  assert.equal(afterCheck({ score: 3, total: 3 }), 'done'); assert.equal(afterCheck({ score: 2, total: 3 }), 'no'); assert.equal(afterCheck({ score: 0, total: 0 }), 'done');
});
test('zoom ticks once as it comes to a limit, and not while it stays there', () => {
  const d = device();
  assert.equal(d.within(2, 3, 1, 4), 3); assert.equal(d.felt.length, 0);
  assert.equal(d.within(3, 4.4, 1, 4), 4); assert.equal(d.felt.length, 1); d.pass(300);
  assert.equal(d.within(4, 4.4, 1, 4), 4); assert.equal(d.felt.length, 1);
  assert.equal(d.within(1.2, 0.8, 1, 4), 1); assert.equal(d.felt.length, 2);
});
test('a swipe passes its point where letting go does it, and a finger that shakes there passes once', () => {
  const d = device();
  for (const [at, size] of [[98, 390], [110, 1000]]) { assert.ok(d.isSure(at, size, false)); assert.ok(d.isSure(-at, size, false)); assert.equal(d.letGo(at, 0, size), 1); }
  assert.equal(d.isSure(96, 390, false), false); assert.equal(d.isSure(92, 390, true), true); assert.equal(d.isSure(84, 390, true), false);
});
test('nothing else vibrates, and no pattern is written anywhere else', () => {
  const files = readdirSync('src', { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => 'src/' + String(f).replaceAll('\\', '/'));
  const found = files.filter((f) => f !== 'src/lib/buzz.ts' && /\.\s*vibrate\b|\[\s*['"]vibrate|Plugins\??\.\s*Haptics/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(found, [], 'use buzz() from src/lib/buzz.ts');
});
