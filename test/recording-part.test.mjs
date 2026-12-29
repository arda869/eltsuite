// A part of a recording: where a question’s answer is said, and how a part is chosen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const out = await build({ stdin: { contents: "export * from './src/lib/recordingPart.ts'; export { splitKey, mergeKey } from './src/lib/questions.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm' });
const { clock, covered, heardOf, inside, mergeKey, moved, pressed, secondsOf, soundsIn, spanOf, splitKey } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const said = ['One.', 'Two.', 'Three.', 'Four.'].map((text, i) => ({ text, i, a: i * 4, b: i * 4 + 4 }));

test('where the answer is said goes into the answer key, never into the learners’ task', () => {
  const heard = { media: 'm1', a: 4, b: 8 }, task = { type: 'doc', content: [
    { type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'g1', answers: ['x'], heard } }, { type: 'gap', attrs: { id: 'g2', answers: ['y'], heard: null } }] },
    { type: 'match', attrs: { id: 'm', pairs: [{ left: 'a', right: 'b' }], extras: [], heard } }, { type: 'order', attrs: { id: 'o', sentence: 'We went home.', heard } }] };
  const { content, key } = splitKey(task);
  assert.ok(!JSON.stringify(content).includes('heard'));
  assert.deepEqual([key.g1.heard, key.g2.heard, key.m.heard, key.o.heard], [heard, undefined, heard, heard]);
  const back = mergeKey(content, key);
  assert.deepEqual(back.content[0].content[0].attrs.heard, heard); assert.deepEqual(back.content[2].attrs.heard, heard);
});
test('only a real part of a recording is kept', () => {
  assert.equal(heardOf({ media: '', a: 1, b: 3 }), null); assert.equal(heardOf({ media: 'x', a: 3, b: 3.1 }), null); assert.equal(spanOf({ a: -1, b: 4 }), null); assert.equal(spanOf('x'), null);
  assert.deepEqual(spanOf({ a: 1.23456, b: 9 }), { a: 1.23, b: 9 });
});
test('a sentence is a part, and another one makes the part longer', () => {
  const one = pressed(said, null, 1, 16); assert.deepEqual(one, { a: 4, b: 8 });
  const two = pressed(said, one, 2, 15); assert.deepEqual(two, { a: 4, b: 12 }); assert.deepEqual(covered(said, two), [1, 2]);
  assert.deepEqual(pressed(said, two, 1, 16), { a: 4, b: 8 }, 'one inside: only that one');
  assert.deepEqual(pressed(said, two, 3, 15), { a: 4, b: 15 }, 'never past the end');
  assert.equal(covered(said, null), null); assert.equal(covered(said, { a: 3.5, b: 4.5 }), null);
});
test('the start and the end stay apart and in the recording', () => {
  const at = { a: 4, b: 8 };
  assert.deepEqual(moved(at, 'a', 9, 16), { a: 7.5, b: 8 }); assert.deepEqual(moved(at, 'a', -2, 16), { a: 0, b: 8 }); assert.deepEqual(moved(at, 'b', 40, 16), { a: 4, b: 16 }); assert.deepEqual(moved(at, 'b', 1, 16), { a: 4, b: 4.5 });
  assert.deepEqual(inside(at, { a: 6, b: 20 }), { a: 6, b: 8 }); assert.equal(inside(at, { a: 8, b: 20 }), null); assert.deepEqual(inside(at), at);
});
test('times as they are written', () => {
  assert.deepEqual(['1:05', '65.5', '1:05,5', '0:07'].map(secondsOf), [65, 65.5, 65.5, 7]); assert.deepEqual(['1:75', 'x', ''].map(secondsOf), [null, null, null]);
  assert.deepEqual([65, 65.52, 59.99, 0].map(clock), ['1:05', '1:05.5', '1:00', '0:00']);
});
test('the recordings of a task, without its videos', () => {
  assert.deepEqual(soundsIn({ type: 'doc', content: [{ type: 'media', attrs: { media: 'a', title: 'A' } }, { type: 'paragraph', content: [{ type: 'inlineMedia', attrs: { media: 'a' } }, { type: 'inlineMedia', attrs: { media: 'v', kind: 'video' } }] }] }), [{ media: 'a', title: 'A' }]);
});
