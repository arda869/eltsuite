// Dense, worked out before the page is laid out: columns share the width unevenly, and lines sit closer, only when
// that saves paper. Run with: node --test test/dense-plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: [new URL('../src/lib/densePlan.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm' });
const { planPages, planDense } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

const size = { cols: 2, first: 1000, later: 1000, part: 100 };
const same = (h, more = {}) => ({ h: [h, h, h, h], gap: 0, ...more });

test('An empty lesson has no pages', () => assert.deepEqual(planPages([], size), { splits: [], pages: 0, end: 0 }));

test('What fits keeps even columns and its usual lines', () => {
  const units = [same(600), same(600)];
  assert.deepEqual(planPages(units, size).splits, [0]);
  const p = planDense(() => units, size, planPages);
  assert.equal(p.pages, 1); assert.equal(p.tight, 0);
});

test('One column is wider when that saves a page', () => {
  // The first two share the wider column; the third doesn’t mind the narrower one. Even columns need a second page.
  const task = (even, wider, narrower) => ({ h: [even, wider, narrower, even / 2], gap: 0, solid: true });
  const p = planPages([task(500, 440, 590), task(560, 480, 660), task(900, 800, 980)], size);
  assert.equal(p.pages, 1); assert.deepEqual(p.splits, [1]);
});

test('Lines come closer only when a page is saved, and only as much as that needs', () => {
  const at = (heights) => (t) => [same(heights[t], { solid: true }), same(heights[t], { solid: true }), same(heights[t], { solid: true }), same(heights[t], { solid: true })];
  const p = planDense(at([510, 495, 480]), size, planPages);
  assert.equal(p.pages, 1); assert.equal(p.tight, 1);
  assert.equal(planDense(at([510, 505, 480]), size, planPages).tight, 2);
  const none = planDense(at([700, 690, 680]), size, planPages);
  assert.equal(none.pages, 2); assert.equal(none.tight, 0);
});

test('A page break and a heading are kept', () => {
  assert.equal(planPages([same(100), same(100, { brk: 'page' })], size).pages, 2);
  // The heading would be alone at the foot of the first page.
  const p = planPages([same(950), same(960), same(30, { head: true }), same(200)], size);
  assert.equal(p.pages, 2);
});

test('It runs inside the printed page from its own source', () => {
  const again = new Function('return ' + planPages.toString())();
  assert.deepEqual(again([same(600), same(600)], size), planPages([same(600), same(600)], size));
});
