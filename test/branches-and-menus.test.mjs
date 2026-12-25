import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/components/placeMenu.ts'; export * from './src/editor/diagramTree.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false });
const target = new URL('./.branches-and-menus.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const { placeAtPointer, placeByButton, POINTER_GAP, parentsOf, layoutOf, endOfBranch } = await import(target.href);
await unlink(target);

const win = { w: 1000, h: 800 };
const menu = { width: 200, height: 300 };

test('a right-click menu opens 4 px right of and below the pointer', () => {
  assert.equal(POINTER_GAP, 4);
  assert.deepEqual(placeAtPointer({ x: 100, y: 100 }, menu, win), { left: 104, top: 104 });
});

test('the menu flips only at the window edge', () => {
  assert.deepEqual(placeAtPointer({ x: 900, y: 100 }, menu, win), { left: 696, top: 104 });
  assert.deepEqual(placeAtPointer({ x: 100, y: 700 }, menu, win), { left: 104, top: 396 });
  // Just enough room below: it doesn't flip.
  assert.equal(placeAtPointer({ x: 100, y: 488 }, menu, win).top, 492);
  // No room either way: it stays 8 px inside the window.
  assert.equal(placeAtPointer({ x: 100, y: 150 }, { width: 200, height: 780 }, win).top, 12);
});

test('a button’s menu opens above it, below when there is no room, and is always whole', () => {
  const by = (top, right = 900) => ({ left: right - 40, right, top, bottom: top + 28 });
  assert.deepEqual(placeByButton(by(500), menu, win), { left: 700, top: 194 });
  assert.deepEqual(placeByButton(by(100), menu, win), { left: 700, top: 134 });
  assert.deepEqual(placeByButton(by(200, 60), menu, { w: 390, h: 480 }), { left: 8, top: 8 });
});

const cells = (pairs) => pairs.map(([id, parent]) => ({ id, parent }));

test('boxes without a known parent hang from the middle, and loops are cut', () => {
  assert.deepEqual(parentsOf(cells([['a', null], ['b', null], ['c', 'nope']])), [null, 0, 0]);
  assert.deepEqual(parentsOf(cells([['a', null], ['b', 'c'], ['c', 'b']])).slice(0, 1), [null]);
  const loop = parentsOf(cells([['a', null], ['b', 'c'], ['c', 'b']]));
  assert.ok(loop.every((p, i) => p === null || p !== i));
});

test('one level of branches keeps the simple layout', () => {
  const lay = layoutOf('mind', cells([['a', null], ['b', null], ['c', null]]));
  assert.equal(lay.deep, false);
});

test('a tree puts each level on its own row, and a box spans the boxes under it', () => {
  const lay = layoutOf('tree', cells([['r', null], ['a', 'r'], ['b', 'r'], ['a1', 'a'], ['a2', 'a']]));
  assert.equal(lay.deep, true);
  assert.equal(lay.rows, 3);
  assert.equal(lay.cols, 3);
  assert.deepEqual(lay.places[0], { row: 1, col: 1, rowSpan: 1, colSpan: 3, side: 0 });
  assert.deepEqual(lay.places[1], { row: 2, col: 1, rowSpan: 1, colSpan: 2, side: 0 });
  assert.deepEqual(lay.places[3], { row: 3, col: 1, rowSpan: 1, colSpan: 1, side: 0 });
  assert.deepEqual(lay.places[4], { row: 3, col: 2, rowSpan: 1, colSpan: 1, side: 0 });
});

test('a mind map splits its branches right and left, each level a column further out', () => {
  const lay = layoutOf('mind', cells([['m', null], ['a', 'm'], ['b', 'm'], ['a1', 'a'], ['b1', 'b']]));
  assert.equal(lay.deep, true);
  const centre = lay.places[0].col;
  assert.equal(lay.places[1].side, 1);
  assert.equal(lay.places[2].side, -1);
  assert.equal(lay.places[3].col, centre + 2);
  assert.equal(lay.places[4].col, centre - 2);
  assert.equal(lay.places[0].rowSpan, lay.rows);
});

test('a new box goes after the end of its branch', () => {
  const list = cells([['r', null], ['a', 'r'], ['a1', 'a'], ['b', 'r']]);
  assert.equal(endOfBranch(list, 1), 2);
  assert.equal(endOfBranch(list, 3), 3);
});

test('every branch of a big mind map has a place of its own', () => {
  const flat = (n) => layoutOf('mind', cells([['m', null], ...Array.from({ length: n }, (_, i) => ['b' + i, null])]));
  assert.equal(flat(8).deep, false, 'eight still stand round the middle');
  for (const n of [9, 12, 39]) {
    const lay = flat(n);
    assert.equal(lay.deep, true);
    assert.equal(new Set(lay.places.map((p) => `${p.row},${p.col}`)).size, n + 1, `${n} branches, ${n + 1} places`);
    assert.equal(lay.cols, 3);
  }
});
