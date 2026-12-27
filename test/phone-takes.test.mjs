// A voice recorded on a phone: how its length is said, and how often it is written down (src/media/phone/takes.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { clock, everyMs, spoken } from '../src/media/phone/takeTimes.ts';

test('a length in a sentence and on the clock', () => {
  assert.deepEqual([0, 1.9, 42, 60, 61, 125, 3600].map(spoken), ['0 seconds', '1 second', '42 seconds', '1 minute', '1 minute 1 second', '2 minutes 5 seconds', '60 minutes']);
  assert.deepEqual([0, 9.9, 42, 125].map(clock), ['0:00', '0:09', '0:42', '2:05']);
});
test('a longer take is written less often, and never less than every 15 seconds', () => {
  const steps = [0, 1e6, 5e6, 2e7, 1e9].map(everyMs);
  assert.deepEqual(steps, [...steps].sort((a, b) => a - b)); assert.equal(steps[0], 2000); assert.equal(steps.at(-1), 15_000);
});
