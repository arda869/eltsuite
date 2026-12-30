// What a page last knew is only for the person who saw it: another account on the same device starts with nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/lib/lastKnown.ts'], bundle: true, write: false, format: 'esm', platform: 'node',
  plugins: [{ name: 'fakes', setup(b) {
    b.onResolve({ filter: /\/firebase$/ }, (a) => ({ path: a.path, namespace: 'fake' }));
    b.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({ contents: 'export const auth = globalThis.__auth;' }));
  } }],
});
const auth = (globalThis.__auth = { currentUser: null });
const { lastKnown, keepKnown, allKnown, knownFor } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const signedIn = (uid) => { auth.currentUser = uid ? { uid } : null; };
// Signed in, and the pages of whoever was here before have gone (lib/auth.tsx).
const as = (uid) => { signedIn(uid); knownFor(uid ?? ''); };

test('it is there again for the same person, and gone once it may not be read', () => {
  as('a'); keepKnown('class 1', { name: 'B1' }); keepKnown('class 2', { name: 'B2' });
  assert.deepEqual(lastKnown('class 1'), { name: 'B1' });
  assert.deepEqual(allKnown('class', ['1', '2', '3']), { 1: { name: 'B1' }, 2: { name: 'B2' } });
  keepKnown('class 1', undefined);
  assert.equal(lastKnown('class 1'), undefined);
});
test('another account sees none of it, and nor does the first when they come back', () => {
  as('a'); keepKnown('chats', ['secret']);
  as('b'); assert.equal(lastKnown('chats'), undefined);
  as('a'); assert.equal(lastKnown('chats'), undefined);
});
test('signed out, nothing is kept or shown', () => {
  as('a'); keepKnown('chats', ['secret']);
  as(null); assert.equal(lastKnown('chats'), undefined);
  assert.deepEqual(keepKnown('chats', ['x']), ['x']); assert.equal(lastKnown('chats'), undefined);
});
test('it never grows past its limit: the oldest goes first', () => {
  as('c'); for (let i = 0; i < 700; i++) keepKnown('n' + i, i);
  assert.equal(lastKnown('n0'), undefined); assert.equal(lastKnown('n699'), 699);
});
test('an answer that comes late for one account is not kept for the next', () => {
  as('a'); keepKnown('chats', ['secret']);
  signedIn('b'); // a's pages are still going
  assert.equal(lastKnown('chats'), undefined);
  keepKnown('chats', ['a’s, late']); knownFor('b');
  assert.equal(lastKnown('chats'), undefined);
  keepKnown('chats', ['b’s']); assert.deepEqual(lastKnown('chats'), ['b’s']);
});
