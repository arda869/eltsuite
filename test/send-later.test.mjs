// The times offered for a message to send later, and how they are said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { forField, quickTimes, whenLine, wrongTime } from '../src/messages/later/when.ts';

const at = (y, m, d, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
test('this evening, tomorrow and Monday, each once', () => {
  const thursday = at(2027, 1, 14, 10);
  assert.deepEqual(quickTimes(thursday), [
    { label: 'This evening at 18:00', at: at(2027, 1, 14, 18) }, { label: 'Tomorrow at 8:00', at: at(2027, 1, 15, 8) }, { label: 'Monday at 8:00', at: at(2027, 1, 18, 8) }]);
  assert.deepEqual(quickTimes(at(2027, 1, 14, 17, 50)).map((t) => t.label), ['Tomorrow at 8:00', 'Monday at 8:00'], 'no evening left');
  assert.deepEqual(quickTimes(at(2027, 1, 17, 9)).map((t) => t.label), ['This evening at 18:00', 'Tomorrow at 8:00'], 'on a Sunday, tomorrow is Monday');
  assert.equal(quickTimes(at(2027, 1, 18, 7)).at(-1).at, at(2027, 1, 25, 8), 'on a Monday, the next one');
  assert.equal(quickTimes(at(2027, 3, 27, 10))[1].at, at(2027, 3, 28, 8), 'eight o’clock also when the clocks change that night');
});
test('a time is said by its day', () => {
  const now = at(2026, 12, 29, 10);
  assert.equal(whenLine(at(2026, 12, 29, 18), now), 'today at 18:00');
  assert.equal(whenLine(at(2026, 12, 30, 8), now), 'tomorrow at 8:00');
  assert.equal(whenLine(at(2027, 1, 4, 8, 5), now), 'Monday at 8:05');
  assert.equal(whenLine(at(2027, 1, 5, 8), now), '5 January 2027 at 8:00');
  assert.equal(forField(at(2027, 1, 5, 8)), '2027-01-05T08:00');
});
test('only a time to come, within a year', () => {
  const now = at(2026, 12, 29, 10);
  assert.match(wrongTime(now, now), /future/);
  assert.match(wrongTime(NaN, now), /future/);
  assert.match(wrongTime(now + 366 * 86_400_000, now), /next year/);
  assert.equal(wrongTime(now + 60_000, now), '');
});
