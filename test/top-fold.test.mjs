// Folding the title and menus (src/lib/topFold.ts, src/collab/barBottom.ts). Run: node --test test/top-fold.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const load = async (file) => { const b = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'node', define: { 'import.meta.env': '{}' }, plugins: [{ name: 'react', setup(x) { x.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'r' })); x.onLoad({ filter: /.*/, namespace: 'r' }, () => ({ contents: 'export const useSyncExternalStore = () => {};' })); } }] }); return import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64')); };

test('a height kept as a sum comes to its pixels, part of the way too', async () => {
  const { pixelsOf } = await load('src/collab/barBottom.ts');
  assert.equal(pixelsOf('calc(52px + 48px)'), 100);
  assert.equal(pixelsOf('calc(calc(52px + -20.5px) + 48px)'), 79.5);
  assert.equal(pixelsOf('calc(calc(70px + -70px) + 44px)'), 44);
  assert.equal(pixelsOf(''), 0);
});

test('only a press moves it, and pressing twice leaves it as it was', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const dataset = {}, kept = {};
  globalThis.document = { documentElement: { dataset } };
  globalThis.window = globalThis;
  globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  const { setTopFolded } = await load('src/lib/topFold.ts');
  assert.deepEqual(dataset, {}, 'a page that opens doesn’t move');
  setTopFolded(true);
  assert.deepEqual(dataset, { topMoving: '', topFolded: '' });
  t.mock.timers.tick(100); setTopFolded(false); t.mock.timers.tick(200);
  assert.deepEqual(dataset, { topMoving: '' }, 'the second move is still on its way');
  t.mock.timers.tick(100);
  assert.deepEqual(dataset, {}); assert.equal(kept['ll.topFolded'], '0');
});

test('the bar slides in the times of the motion system, and is never cut off with display: none', () => {
  const css = readFileSync('src/identity.css', 'utf8');
  assert.match(css, /data-top-moving\] \{ transition: --top-lift var\(--t-pane\) var\(--e-move\); \}/);
  assert.doesNotMatch(css, /data-top-folded\][^{]*\{[^}]*display: none/);
});
