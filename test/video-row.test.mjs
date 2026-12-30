import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const out = await build({ entryPoints: [new URL('../src/video/phone/row.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm' });
const { reshape, takeOut, reorder, placeAt, toRow, putAt, pauseInRow, rowOf } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const clip = (id, at, long, x = {}) => ({ id, asset: id, at, in: 0, out: long, gain: 1, speed: 1, opacity: 1, fit: 'contain', x: .5, y: .5, scale: 1, fadeIn: 0, fadeOut: 0, ...x });
const project = () => ({ version: 1, title: 'x', width: 1280, height: 720, background: '#ffffff', tracks: [
  { id: 'w', name: 'Captions', kind: 'caption', mute: false, hidden: false, clips: [clip('hello', 5, 1, { text: 'Hello' })] },
  { id: 'v', name: 'Video 1', kind: 'video', mute: false, hidden: false, clips: [clip('a', 0, 4), clip('b', 4, 3), clip('c', 7, 2)] },
  { id: 's', name: 'Sound 1', kind: 'audio', mute: false, hidden: false, clips: [clip('song', 0, 9)] },
] });
const on = (p, id) => Object.fromEntries(p.tracks.find((t) => t.id === id).clips.map((c) => [c.id, c.at]));

test('a row stays together as its clips change, and words go with their clip', () => {
  const p = project();
  let q = reshape(p, 'a', { out: 2 });
  assert.deepEqual(on(q, 'v'), { a: 0, b: 2, c: 5 }); assert.deepEqual(on(q, 'w'), { hello: 3 }); assert.deepEqual(on(q, 's'), { song: 0 });
  q = reshape(p, 'b', { in: 0.5 }); // the words stay over the same moment of it
  assert.deepEqual(on(q, 'v'), { a: 0, b: 4, c: 6.5 }); assert.deepEqual(on(q, 'w'), { hello: 4.5 });
  q = reshape(p, 'b', { speed: 0.5 });
  assert.deepEqual(on(q, 'v'), { a: 0, b: 4, c: 10 }); assert.deepEqual(on(q, 'w'), { hello: 6 });
  assert.deepEqual(on(takeOut(p, 'a'), 'v'), { b: 0, c: 3 });
});
test('a clip carried to another place', () => {
  const p = project(), row = rowOf(p);
  assert.equal(row.id, 'v');
  assert.equal(placeAt(row, 'b', 0.5), 0); assert.equal(placeAt(row, 'b', 4.5), 1); assert.equal(placeAt(row, 'b', 8.5), 2);
  const q = reorder(p, 'b', 0);
  assert.deepEqual(on(q, 'v'), { b: 0, a: 3, c: 7 }); assert.deepEqual(on(q, 'w'), { hello: 1 });
  assert.deepEqual(on(reorder(p, 'a', 2), 'v'), { b: 0, c: 3, a: 5 });
  assert.equal(reorder(p, 'b', 1), p);
});
test('what is added has a place: the end of the row, or room on a track', () => {
  assert.deepEqual(on(toRow(project(), [clip('d', 0, 5), clip('e', 0, 1)]), 'v'), { a: 0, b: 4, c: 7, d: 9, e: 14 });
  const free = putAt(project(), 'caption', clip('bye', 6, 2, { text: 'Bye' }));
  assert.equal(free.tracks.length, 3);
  const over = putAt(project(), 'audio', clip('bell', 2, 1));
  assert.equal(over.tracks.length, 4); assert.equal(over.tracks[3].name, 'Sound 2');
});
test('a pause for a question is a clip of the row', () => {
  const { project: q, id } = pauseInRow(project(), 2, 'still'), v = q.tracks.find((t) => t.id === 'v').clips.map((c) => [c.at, c.out - c.in]).sort((a, b) => a[0] - b[0]);
  assert.deepEqual(v, [[0, 2], [2, 3], [5, 2], [7, 3], [10, 2]]);
  assert.ok(q.tracks[0].clips.some((c) => c.id === id && c.at === 2)); assert.equal(q.tracks.length, 3);
});
