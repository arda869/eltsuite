// A part of a recording: where a question’s answer is said, and how a part is chosen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as server from '../functions/media/recording-part.js';
const out = await build({ stdin: { contents: "export * from './src/lib/recordingPart.ts'; export { splitKey, mergeKey } from './src/lib/questions.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm' });
const { clock, covered, heardOf, inside, mergeKey, linesIn, moved, partOf, placeKey, placeOfKey, pressed, secondsOf, soundsIn, spanOf, splitKey, within } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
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
  assert.deepEqual(soundsIn({ type: 'doc', content: [{ type: 'media', attrs: { media: 'a', title: 'A' } }, { type: 'paragraph', content: [{ type: 'inlineMedia', attrs: { media: 'a' } }, { type: 'inlineMedia', attrs: { media: 'v', kind: 'video' } }] }] }), [{ media: 'a', title: 'A', part: null }]);
});
test('a part of a recording has its own name, and a video has no part', () => {
  const part = { a: 20.5, b: 65 }; assert.equal(placeKey('abc', part), 'abc~2050-6500'); assert.deepEqual(placeOfKey('abc~2050-6500'), { media: 'abc', part }); assert.deepEqual(placeOfKey('abc'), { media: 'abc', part: null });
  assert.deepEqual(partOf({ kind: 'audio', part }), part); assert.equal(partOf({ kind: 'video', part }), null); assert.equal(partOf({ kind: 'audio' }), null);
  assert.ok(within(20.5, part) && within(3, null) && !within(66, part));
  assert.equal(soundsIn({ content: [{ type: 'media', attrs: { media: 'a', part } }, { type: 'media', attrs: { media: 'a', part: { a: 70, b: 90 } } }, { type: 'media', attrs: { media: 'a', part } }] }).length, 2);
});
test('the script follows the part, on the page and from the server', () => {
  const lines = [{ t: 0, text: 'One.', who: 'A' }, { t: 4, text: 'Two.' }, { t: 8, e: 11, text: 'Three.' }, { t: 12, text: 'Four.' }], text = (l) => l.map((x) => x.text).join(' ');
  assert.equal(text(linesIn(lines, { a: 4, b: 11.5 }, 16)), 'Two. Three.'); assert.equal(linesIn(lines, null), lines); assert.equal(linesIn([{ t: null, text: 'x' }], { a: 1, b: 2 }).length, 1);
  // What the server sends and what the page then keeps are the same lines.
  const sent = server.linesIn(lines, [{ a: 4, b: 11.5 }]); assert.equal(text(sent), 'Two. Three.'); assert.deepEqual(sent.map((l) => l.e), [8, 11]); assert.equal(text(linesIn(sent, { a: 4, b: 11.5 }, 16)), 'Two. Three.');
  assert.equal(text(server.linesIn(lines, [{ a: 0, b: 3 }, { a: 12, b: 15 }])), 'One. Four.'); assert.equal(server.linesIn(lines, [null, { a: 0, b: 3 }]).length, 4);
  // One long line, partly in: its sentences that are.
  const talk = [{ t: 0, text: 'We went to the sea. It was cold and it rained. Then the sun came out at last. We were happy again there.' }];
  const some = linesIn(talk, { a: 5, b: 15 }, 20); assert.equal(some.length, 1); assert.ok(!some[0].text.includes('We went') && some[0].text.includes('Then the sun'), some[0].text);
});
