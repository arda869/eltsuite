// The lesson editor shows what was done to its tasks before it is kept, and places a new one with one write.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const r = await build({ entryPoints: ['src/lib/taskAhead.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { tasksAhead, placeFor } = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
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
