// Each person's own colour in a Collab document: in the list of who wrote what, on their cursor and in their circle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['src/collab/people.ts'], bundle: true, write: false, format: 'esm' });
const { colorOf, coloursOf } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const light = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const people = (n) => Array.from({ length: n }, (_, i) => 'person' + i);
const as = (who) => Object.fromEntries(Object.entries(who).map(([k, color]) => [k, { color }]));

test('one person alone has the colour they always have', () => assert.deepEqual(coloursOf({ ana: undefined }), { ana: colorOf('ana') }));

test('two people with the same colour, or two browns, get two colours, the same on every page', () => {
  for (const [a, b] of [['#9a5b2e', '#9a5b2e'], ['#9a5b2e', '#8a6a4a'], ['#3d6fb6', '#4a55a8']]) {
    const c = coloursOf(as({ ana: a, ben: b }));
    assert.equal(c.ana, a, 'the first keeps theirs'); assert.notEqual(c.ben, a); assert.notEqual(c.ben, b);
    assert.deepEqual(coloursOf(as({ ben: b, ana: a })), c, 'in whatever order they are read');
    assert.deepEqual(coloursOf(as(c)), c, 'and they stay when they are saved');
  }
});

test('somebody new never changes the colour of the people already there', () => {
  let who = {};
  for (const id of people(40).reverse()) { const next = coloursOf({ ...as(who), [id]: undefined }); for (const k in who) assert.equal(next[k], who[k], `${id} changed ${k}`); who = next; }
  assert.equal(new Set(Object.values(who)).size, 40, 'forty people, forty colours');
});

test('a colour saved by an older page that we don’t know is replaced', () => assert.equal(coloursOf(as({ ana: 'red' })).ana, colorOf('ana')));

test('the colours added for a large class are dark enough for a white name', () => {
  const ten = new Set(people(200).map(colorOf));
  for (const c of Object.values(coloursOf(Object.fromEntries(people(50).map((p) => [p, undefined]))))) if (!ten.has(c)) assert.ok(1.05 / (light(c) + 0.05) >= 4.5, c);
});
