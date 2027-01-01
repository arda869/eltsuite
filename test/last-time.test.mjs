// The last lesson taught in a class, and the notes its teacher wrote in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: ['src/lib/lastTime.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
const { keptBefore, lastTime, notesFrom } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const t = (ms) => ({ toMillis: () => ms }), HOUR = 36e5, start = 1e12, items = [{ id: 'a', title: 'Food' }], live = (more) => ({ itemId: 'a', taskId: 'two', teacherUid: 'me', teacherName: 'Arda', startedAt: t(start), updatedAt: t(start + HOUR), ...more });

test('the last lesson and where it stopped', () => {
  assert.deepEqual(lastTime(live(), false, items, 'me'), { item: items[0], taskId: 'two', at: start, by: '' });
  assert.equal(lastTime(live({ teacherUid: 'other', teacherName: 'Deniz' }), false, items, 'me').by, 'Deniz');
  assert.equal(lastTime(live({ startedAt: undefined }), false, items).at, start + HOUR);
});
test('nothing while a lesson is on, when there was none, when it is deleted, or when it was only opened for a moment', () => {
  assert.equal(lastTime(live(), true, items), null); assert.equal(lastTime(null, false, items), null); assert.equal(lastTime(live({ itemId: 'gone' }), false, items), null);
  assert.equal(lastTime(live({ updatedAt: t(start + 20_000) }), false, items), null); assert.equal(lastTime({ itemId: 'a', taskId: '' }, false, items), null);
});
test('a lesson started by mistake keeps the one really taught before it', () => {
  const taught = live(), before = keptBefore(taught), both = [...items, { id: 'b', title: 'Travel' }], slip = { itemId: 'b', taskId: 'x', teacherUid: 'me', teacherName: 'Arda', startedAt: t(start + 2 * HOUR), updatedAt: t(start + 2 * HOUR + 5000), before };
  assert.deepEqual(lastTime(slip, false, both, 'me'), { item: both[0], taskId: 'two', at: start, by: '' }); assert.equal(lastTime(slip, true, both, 'me'), null);
  assert.deepEqual(keptBefore(slip), before, 'a second slip keeps it too'); assert.equal(lastTime({ ...slip, updatedAt: t(start + 3 * HOUR) }, false, both, 'me').item.id, 'b', 'one really taught takes its place');
  assert.equal(keptBefore(null), null);
});
test('only notes from that lesson, oldest first', () => {
  const n = (id, at, more) => ({ id, itemId: 'a', text: ` ${id} `, at, ...more });
  assert.deepEqual(notesFrom([n('late', start + 9), n('stamp', t(start + 5)), n('before', start - 1), n('other', start + 1, { itemId: 'b' }), n('empty', start + 1, { text: ' ' }), n('none', null)], { item: items[0], at: start }), [{ id: 'stamp', text: 'stamp' }, { id: 'late', text: 'late' }]);
});
