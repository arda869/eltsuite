// A matching never gives its answers away: on screen, on paper, in its key and on slides no option stands straight across from
// its pair, and a learner's list is the same each time (matchOptions in src/lib/questions.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { withoutDesk } from '../scripts/device-layer.mjs';

// Two files may differ only in the case of their first letter (PageExtras.tsx, pageExtras.ts): each import gets its own.
const exact = { name: 'exact', setup(b) { b.onResolve({ filter: /^\.\.?\// }, (a) => { const at = resolve(a.resolveDir, a.path); const path = ['.ts', '.tsx'].map((x) => at + x).find(existsSync); return path && { path }; }); } };
const built = await build({ stdin: { contents: "export * from './src/lib/questions.ts'; export * from './src/lib/keptPlaces.ts'; export { flattenTask } from './src/lib/worksheet.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, jsx: 'automatic', loader: { '.css': 'text', '.svg': 'text', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl' }, define: { 'import.meta.env': '{}' }, plugins: [withoutDesk(), exact], logLevel: 'error' });
const target = new URL('./.matching-mixed.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const m = await import(target.href).finally(() => unlink(target));
const doc = (...content) => ({ type: 'doc', content }), ids = Array.from({ length: 300 }, (_, i) => 'q' + (i * 7919).toString(36));
const pairsOf = (...words) => words.map((w) => ({ left: w, right: w.toUpperCase() }));

test('no option is straight across from its pair, and the key still finds each one', () => {
  for (const n of [2, 3, 4, 6]) for (const extras of [[], ['Fox']]) for (const id of ids) {
    const pairs = pairsOf(...['cow', 'pig', 'sheep', 'hen', 'duck', 'goat'].slice(0, n)), { content, key } = m.splitKey(doc({ type: 'match', attrs: { id, pairs, extras } })), { right } = content.content[0].attrs;
    assert.ok(key[id].map.every((at, i) => at !== i), `${id}: ${right}`); pairs.forEach((p, i) => assert.equal(right[key[id].map[i]], p.right)); assert.equal(right.length, n + extras.length);
    assert.deepEqual(m.matchOptions(pairs.map((p) => p.right), extras, id), right, 'another order the second time');
  }
});
test('one pair, the same word twice and a pair half written', () => {
  for (const id of ids) {
    assert.deepEqual(m.matchOptions(['A'], [], id), ['A']); assert.deepEqual(m.matchOptions(['A', 'A'], [], id), ['A', 'A']);
    const two = m.matchOptions(['A', 'B', 'A', 'B'], [], id); assert.ok(two.every((x, i) => x !== ['A', 'B', 'A', 'B'][i]), String(two));
    const half = m.matchOptions(['', 'B', 'C'], [], id); assert.equal(half.length, 2); assert.notEqual(half[1], 'B');
  }
});
test('written one pair at a time and saved after each, it is mixed for learners too', () => {
  for (const id of ids.slice(0, 100)) {
    let saved, key; const all = pairsOf('one', 'two', 'three');
    for (const n of [1, 2, 3]) ({ content: saved, key } = m.splitKey(doc({ type: 'match', attrs: { id, pairs: all.slice(0, n), extras: [] } }), false, saved));
    const { left, right } = m.shownContent(saved).content[0].attrs; assert.ok(left.every((l, i) => right[i] !== l.toUpperCase()), String(right)); assert.deepEqual(m.shownKey(key)[id].map.map((i) => right[i]), ['ONE', 'TWO', 'THREE']);
  }
});
test('paper and its key have the same letters as the screen', () => {
  for (const id of ids.slice(0, 100)) {
    const node = { type: 'match', attrs: { id, pairs: [...pairsOf('cow', 'pig'), { left: '', right: '' }, ...pairsOf('sheep')], extras: [] } }, screen = m.splitKey(doc(node)).content.content[0].attrs.right;
    const made = JSON.stringify(m.flattenTask({ id: 't', kind: 'task', title: 'Animals', instructions: '', content: doc(node) })); assert.ok(made.includes(JSON.stringify(screen)), `${id}: ${screen}`);
  }
});
