// The phone's Back closes what is open over the page, one at a time, and never leaves a step that does nothing (src/lib/backStep.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: [new URL('../src/lib/backStep.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'node', external: ['react'] });
const { moved } = await import('data:text/javascript,' + encodeURIComponent(out.outputFiles[0].text.replace(/from\s*["']react["']/g, `from "${import.meta.resolve('react')}"`)));

test('Back closes the top one, and the next Back the one under it', () => {
  assert.deepEqual(moved(2, 1, 2), { close: [2], on: false });
  assert.deepEqual(moved(1, 0, 1), { close: [1], on: false });
});
test('a step whose window was closed with its button is passed over, to the page before', () => {
  assert.deepEqual(moved(1, 0, 0), { close: [], on: true });
  assert.deepEqual(moved(2, 1, 0), { close: [], on: true });
});
test('one still open is closed, also when the one over it left its step', () => {
  assert.deepEqual(moved(2, 1, 1), { close: [1], on: false });
  assert.deepEqual(moved(3, 0, 2), { close: [2, 1], on: false });
});
test('Forward opens and closes nothing', () => {
  assert.deepEqual(moved(0, 1, 0), { close: [], on: false });
  assert.deepEqual(moved(1, 2, 1), { close: [], on: false });
});
