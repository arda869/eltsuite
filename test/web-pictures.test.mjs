import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
// Find a picture: Wikimedia Commons and the stock libraries in one list (src/lib/webPictures.ts).
const out = await build({ entryPoints: ['src/lib/webPictures.ts'], bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'alone', setup(b) { b.onResolve({ filter: /PictureSearch$|\.\/stock$/ }, (a) => ({ path: a.path, namespace: 'none' })); b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const COMMONS = globalThis.COMMONS_, STOCK = globalThis.STOCK_;' })); } }] });
const list = (k, n) => Array.from({ length: n }, (_, i) => ({ id: k + i }));
const asked = [];
const source = (k, pages) => ({ search: async (q, page) => (asked.push(k + page), { pics: list(k + page + '-', 2), more: page < pages }), failed: () => k + ' is away', notAdded: () => '', get: async () => k });
globalThis.STOCK_ = source('s', 1); globalThis.COMMONS_ = source('c', 3);
const { inTurn, askAll, webPictures } = await import('data:text/javascript,' + encodeURIComponent(out.outputFiles[0].text));

test('the lists take turns, and the longer one ends the list', () => {
  assert.deepEqual(inTurn([[1, 2, 3], ['a']]), [1, 'a', 2, 3]);
  assert.deepEqual(inTurn([[], ['a']]), ['a']);
  assert.deepEqual(inTurn([]), []);
});
test('Show more asks only the one that has more', async () => {
  const w = webPictures(true);
  assert.deepEqual((await w.search('x', 1, 'all')).pics.map((p) => p.id), ['s1-0', 'c1-0', 's1-1', 'c1-1']);
  assert.equal((await w.search('x', 2, 'all')).more, true);
  assert.equal((await w.search('x', 3, 'all')).more, false);
  assert.deepEqual(asked, ['s1', 'c1', 'c2', 'c3']);
  assert.equal(await w.get({ copy: {} }), 's'); assert.equal(await w.get({}), 'c');
});
test('with no stock library, only Wikimedia Commons is asked', async () => { asked.length = 0; await webPictures(false).search('x', 1, 'all'); assert.deepEqual(asked, ['c1']); });
test('one that fails or is slow is left out and named; all failing fails', async () => {
  const ok = { ask: async () => ({ pics: [], more: false }), failed: () => '' }, no = { ask: async () => { throw Error('x'); }, failed: () => 'away' }, slow = { ask: () => new Promise(() => {}), failed: () => 'slow' };
  assert.deepEqual((await askAll([ok, no])).notes, ['away']);
  assert.deepEqual((await askAll([ok, slow], 20)).notes, ['slow']);
  await assert.rejects(askAll([no, no]));
});
