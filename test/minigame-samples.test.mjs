// The sample words a new minigame opens with: which lines are still samples, and what clears them (src/minigames/samples.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
// The question itself is a window of the app; here it is only counted.
const quiet = { name: 'ask', setup(b) { b.onResolve({ filter: /lib\/ask$/ }, () => ({ path: 'ask', namespace: 'ask' })); b.onLoad({ filter: /.*/, namespace: 'ask' }, () => ({ contents: 'export const ask = async (t) => { globalThis.asked = t; return false; };' })); } };
const load = async (file) => { const out = await build({ entryPoints: [file], bundle: true, format: 'esm', write: false, platform: 'node', jsx: 'automatic', plugins: [quiet] }); return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64')); };
const { withSamples, isSample, samplesLeft, cleared, theirs, namedBySamples, sureOfSamples, typedOver } = await load('src/minigames/samples.ts');
const LINES = [{ w: 'nurse', c: 'works in a hospital' }, { w: 'chef', c: 'cooks' }], fresh = () => withSamples('maze', 'Jobs', LINES);

test('A new game has every line as a sample, and an older game has none', () => {
  assert.equal(samplesLeft(fresh()), 2);
  const { sample: _, ...older } = fresh(); assert.equal(samplesLeft(older), 0); assert.equal(isSample(older, older.items[0]), false);
});
test('A line the teacher changed is theirs; clearing keeps it, and only it', () => {
  const g = fresh(); g.items[0] = { w: 'nurse', c: 'my own clue' }; assert.equal(samplesLeft(g), 1);
  const after = cleared(g); assert.deepEqual(after.items, [{ w: 'nurse', c: 'my own clue' }]); assert.equal(after.sample, undefined);
  assert(cleared(fresh()).items.every((i) => !i.w && !i.c)); assert.equal(theirs(fresh()).items.length, 2);
});
test('A word typed over a sample loses the sample’s clue; one put right keeps it', () => {
  const g = fresh(), [was] = g.items;
  assert.equal(typedOver(g, was, { ...was, w: 'baker' }).c, ''); assert.equal(typedOver(g, was, { ...was, w: 'nurses' }).c, was.c);
  // The same first letter, and a word taken out letter by letter.
  assert.equal(typedOver(g, was, { ...was, w: 'n' }).c, ''); let now = was; for (const w of ['nurs', 'nur', 'nu', 'n', '', 'b']) now = typedOver(g, now, { ...now, w }); assert.equal(now.c, '');
  assert.equal(typedOver(g, was, { w: 'baker', c: 'bakes' }).c, 'bakes'); assert.equal(typedOver(theirs(g), was, { ...was, w: 'baker' }).c, was.c);
});
test('The name goes with the samples, unless the teacher gave it', () => {
  assert.equal(namedBySamples(fresh(), 'Jobs'), true); assert.equal(namedBySamples(fresh(), 'Jobs (2)'), true); assert.equal(namedBySamples(fresh(), 'Unit 3'), false);
});
test('A game with no samples left is shared without a question', async () => { assert.equal(await sureOfSamples(theirs(fresh()), 'Share'), true); assert.equal(globalThis.asked, undefined); });
test('With samples left it asks, and no means no', async () => { assert.equal(await sureOfSamples(fresh(), 'Share'), false); assert.match(globalThis.asked, /still has the sample words/); });
