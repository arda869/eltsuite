// Something written without a connection waits in the browser, and nobody waits with it (src/lib/onItsWay.ts).
// Run with: node --test test/on-its-way.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { onItsWay } from '../src/lib/onItsWay.ts';

const never = () => new Promise(() => {});
const online = (on) => Object.defineProperty(globalThis, 'navigator', { value: { onLine: on }, configurable: true });

test('with a connection it waits for the answer, and a refusal is heard at once', async () => {
  online(true);
  await onItsWay(Promise.resolve());
  const late = [];
  await assert.rejects(() => onItsWay(Promise.reject(Error('no')), (e) => late.push(e)), /no/);
  assert.equal(late.length, 0);
});

test('without a connection it is on its way, and a later refusal still reaches the sender', async () => {
  online(false);
  await onItsWay(never());
  let refuse; const late = [];
  await onItsWay(new Promise((_, no) => { refuse = no; }), (e) => late.push(e.message));
  refuse(Error('taken out of the group')); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(late, ['taken out of the group']);
});

test('a connection that only looks alive lets go after a few seconds', async () => {
  online(true);
  await onItsWay(never(), undefined, 20);
});
