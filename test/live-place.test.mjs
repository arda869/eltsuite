// A learner who reloads in a live lesson is back in their task (src/lib/livePlace.ts). Run: node --test test/live-place.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/lib/livePlace.ts'], bundle: true, write: false, format: 'esm' });
const { keepPlace, keptPlace } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
test('the task is kept for that learner and lesson until the lesson ends, or six hours', () => {
  const kept = new Map(); globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) };
  const now = 1e12, hour = 36e5;
  keepPlace('mia', 'lesson', 'task-3', now);
  assert.equal(keptPlace('mia', 'lesson', now + hour), 'task-3');
  assert.equal(keptPlace('leo', 'lesson', now), ''); assert.equal(keptPlace('mia', 'other', now), ''); assert.equal(keptPlace(undefined, 'lesson', now), '');
  assert.equal(keptPlace('mia', 'lesson', now + 7 * hour), '');
  keepPlace('mia', 'other', '', now); assert.equal(keptPlace('mia', 'lesson', now), 'task-3', 'opening a lesson that isn’t live keeps the live one’s place');
  keepPlace('mia', 'lesson', '', now); assert.equal(keptPlace('mia', 'lesson', now), '');
  keepPlace('leo', 'lesson', 'task-1', now); keepPlace('mia', 'lesson', 'task-3', now); assert.equal(keptPlace('leo', 'lesson', now), 'task-1', 'two learners on one computer');
  kept.set('ll.livePlace:mia', '{'); assert.equal(keptPlace('mia', 'lesson', now), '');
});
