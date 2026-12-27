// The lesson editor shows what was done to its tasks before it is kept, and places a new one with one write.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const r = await build({ entryPoints: ['src/lib/taskAhead.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { tasksAhead, placeFor, placesFor, placesAfterMove, inTurns } = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
const t = (id, order, more) => ({ id, order, title: id, ...more }), ids = (l) => l.map((x) => x.id).join('');
const list = [t('a', 0), t('b', 1), t('c', 2)];

test('added, moved, hidden and gone show in the order they were done', () => {
  assert.equal(tasksAhead(list, []), list, 'nothing waiting: the very same list');
  const now = tasksAhead(list, [{ id: 1, add: [t('n', 0.5)] }, { id: 2, change: { c: { order: -1 }, n: { hidden: true } } }, { id: 3, gone: ['b'] }]);
  assert.equal(ids(now), 'can'); assert.equal(now[2].hidden, true); assert.equal(list[2].order, 2, 'the kept list is left alone');
});
test('a task that is in the list already isn’t there twice', () => {
  assert.equal(ids(tasksAhead([...list, t('n', 3)], [{ id: 1, add: [t('n', 3)] }])), 'abcn');
});
test('taken back: gone, then added again', () => {
  assert.equal(ids(tasksAhead(list, [{ id: 1, gone: ['b'] }, { id: 2, add: [list[1]] }])), 'abc');
});
test('a new task goes where it was asked for, and the others stay as they are', () => {
  for (const before of ['a', 'b', 'c', null]) {
    const { order, others } = placeFor(list, before); assert.deepEqual(others, {});
    assert.equal(ids(tasksAhead(list, [{ id: 1, add: [t('n', order)] }])), { a: 'nabc', b: 'anbc', c: 'abnc' }[before] ?? 'abcn');
  }
  assert.deepEqual(placeFor([], null), { order: 0, others: {} });
});
test('two tasks in the same place are numbered again', () => {
  const same = [t('a', 1), t('b', 1), t('c', 1)], { order, others } = placeFor(same, 'c');
  assert.equal(ids(tasksAhead(same, [{ id: 1, add: [t('n', order)], change: Object.fromEntries(Object.entries(others).map(([k, o]) => [k, { order: o }])) }])), 'abnc');
});

// Several at once. Task b has a version, B, that goes wherever b goes.
const many = [t('a', 0), t('b', 1, { family: 'b', variants: ['B'] }), t('B', 1, { family: 'b' }), t('h', 2, { kind: 'section' }), t('c', 3), t('d', 4)];
const moved = (which, to) => ids(tasksAhead(many, [{ id: 1, change: Object.fromEntries(Object.entries(placesAfterMove(many, which, to)).map(([k, order]) => [k, { order }])) }]));
test('several are moved together, in the order they were in, each with its versions', () => {
  assert.equal(moved(['a', 'c'], 6), 'bBhdac'); assert.equal(moved(['b', 'd'], 0), 'bBdahc');
  assert.equal(moved(['h', 'c'], 1), 'ahcbBd'); assert.equal(moved(['a', 'd'], 4), 'bBhadc', 'to between two of the others');
  assert.equal(moved(['d'], 2), 'abBdhc', 'never between a task and its version');
  assert.deepEqual(placesAfterMove(many, ['b', 'h'], 1), {}, 'put down where they were: nothing to keep');
  assert.deepEqual(Object.keys(placesAfterMove(many, ['d'], 4)).sort(), ['c', 'd'], 'only what changes place');
});
test('several new tasks go in one after another', () => {
  const { orders, others } = placesFor(list, 'b', 3); assert.deepEqual(others, {});
  assert.equal(ids(tasksAhead(list, [{ id: 1, add: orders.map((o, i) => t(String(i), o)) }])), 'a012bc');
  assert.deepEqual(placesFor(list, null, 2).orders, [3, 4]);
  const same = [t('a', 1), t('b', 1)], p = placesFor(same, 'b', 2);
  assert.equal(ids(tasksAhead(same, [{ id: 1, add: p.orders.map((o, i) => t(String(i), o)), change: Object.fromEntries(Object.entries(p.others).map(([k, order]) => [k, { order }])) }])), 'a01b');
});
test('a change is one write, unless it is more than the database takes at once', () => {
  const s = (n, more) => Array.from({ length: n }, () => ({ writes: 5, ...more }));
  assert.equal(inTurns(s(90)).length, 1); assert.deepEqual(inTurns(s(200)).map((x) => x.length), [90, 90, 20]);
  assert.deepEqual(inTurns(s(5, { size: 3_000_000 })).map((x) => x.length), [2, 2, 1]); assert.equal(inTurns([{ writes: 1, size: 9_000_000 }]).length, 1);
  assert.deepEqual(inTurns([]), []);
});
