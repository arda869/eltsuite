import test from 'node:test';
import assert from 'node:assert/strict';
import { changeOf } from '../src/messages/motion/still.ts';

const now = 1_000_000, m = (id, at, more = {}) => ({ id, by: 'a', name: 'A', role: 'teacher', text: id, at, ...more });
const one = m('1', now - 60_000), two = m('2', now - 50_000);

test('only what has just come is new', () => {
  const c = changeOf([one, two], [one, two, m('3', now - 200)], now);
  assert.deepEqual(c.fresh.map((x) => x.id), ['3']);
  assert.equal(changeOf([one, two], [one, two, m('3', now - 30_000)], now), null, 'sent while nobody was looking');
  assert.equal(changeOf([one, two], [m('0', now - 90_000), one, two], now), null, 'earlier messages that load');
});
test('a tick, a heard mark or an edit is not a movement of the chat', () => {
  assert.equal(changeOf([one, two], [one, { ...two, waiting: true }], now), null);
  assert.equal(changeOf([one, two], [one, { ...two, text: 'b', edited: now }], now), null);
});
test('taken back, brought back, and the first and last reaction', () => {
  const gone = { ...two, deleted: true };
  assert.deepEqual(changeOf([one, two], [one, gone], now).gone, [gone]);
  assert.deepEqual(changeOf([one, gone], [one, two], now).back, [two]);
  const liked = { ...two, reactions: { love: ['b'] } }, more = { ...two, reactions: { love: ['b', 'c'] } };
  assert.equal(changeOf([one, two], [one, liked], now).marks, true);
  assert.equal(changeOf([one, liked], [one, more], now), null);
  assert.equal(changeOf([one, liked], [one, { ...two, reactions: { love: [] } }], now).marks, true);
});
