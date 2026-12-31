// What a finger means (src/lib/touch.ts): which way it goes, when it lets go, and what two fingers do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: `export * from './src/lib/touch.ts'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'error' });
const mod = { exports: {} }; new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(mod, mod.exports, (await import('node:module')).createRequire(import.meta.url));
const m = mod.exports;

test('the direction is known only after a little way, and a slope is a scroll', () => {
  assert.equal(m.heading(5, 3), null);
  assert.equal(m.heading(-14, 3), 'x'); assert.equal(m.heading(14, 12), 'y'); assert.equal(m.heading(2, -30), 'y');
});
test('the edges of the screen are the phone’s', () => {
  assert.ok(m.atEdge(23, 390)); assert.ok(m.atEdge(370, 390)); assert.ok(!m.atEdge(24, 390)); assert.ok(!m.atEdge(366, 390));
});
test('it goes on after a quarter of the way or a flick, and comes back when the finger turns back', () => {
  assert.equal(m.letGo(100, 0, 390), 1); assert.equal(m.letGo(-100, 0, 390), -1); assert.equal(m.letGo(60, 0, 390), 0);
  assert.equal(m.letGo(-40, -0.6, 390), -1); assert.equal(m.letGo(12, 0.9, 390), 0);
  assert.equal(m.letGo(150, -0.4, 390), 0, 'turned back'); assert.equal(m.letGo(0, 0, 390), 0);
  assert.equal(m.letGo(115, 0, 1000), 1, 'a wide screen asks for no more than a phone');
});
test('nothing that way gives only a little, and less the further it goes', () => {
  assert.equal(m.held(90, true, 390), 90); assert.equal(m.held(0, false, 390), 0);
  const by = [40, 80, 160, 320, 5000].map((d) => -m.held(-d, false, 390));
  assert.ok(by[0] < 20 && by[0] > 10, `${by[0]}`); assert.ok(by.at(-1) < 390 / 6, 'there is a limit');
  for (let i = 1; i < 4; i++) assert.ok(by[i] > by[i - 1] && by[i] < by[i - 1] * 2, `${by}`);
  assert.ok(m.held(5000, false, 9000) < 80, 'however large it is');
});
test('speed is that of the last moment, not of the whole way', () => {
  const trail = [{ t: 0, d: 0 }, { t: 200, d: 100 }, { t: 280, d: 100 }, { t: 300, d: 100 }];
  assert.equal(m.speedOf(trail, 300), 0); assert.equal(m.speedOf([{ t: 0, d: 0 }, { t: 50, d: 40 }], 50), 0.8); assert.equal(m.speedOf([], 5), 0);
});
test('two fingers apart make it larger about the point between them; one that is left only moves', () => {
  assert.deepEqual(m.pinchStep([{ x: 100, y: 100 }, { x: 200, y: 100 }], [{ x: 50, y: 110 }, { x: 250, y: 110 }]), { scale: 2, x: 150, y: 110, dx: 0, dy: 10 });
  assert.deepEqual(m.pinchStep([{ x: 10, y: 10 }], [{ x: 14, y: 7 }]), { scale: 1, x: 14, y: 7, dx: 4, dy: -3 });
});
