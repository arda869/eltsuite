// A result in words, and which numbers to look at again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); } };
const out = await build({ stdin: { contents: "export * from './src/lib/rightSay.ts';", resolveDir: process.cwd()}, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', plugins: [stub], banner: { js: "import { createRequire } from 'module'; const require = createRequire('" + import.meta.url + "');" } });
const { rightSay, lookAt: where } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));

// The numbers named, and where each one is.
const lookAt = (...a) => where(...a).map((l) => l.n).join(' and ');
const gap = (id) => ({ type: 'gap', attrs: { id } }), para = (...content) => ({ type: 'paragraph', content }), doc = (...content) => ({ type: 'doc', content }), t = (text) => ({ type: 'text', text });
const line = (...ids) => para(...ids.flatMap((id) => [gap(id), t(' and ')])), key = (...ids) => Object.fromEntries(ids.map((id) => [id, { kind: 'gap', answers: ['yes'] }]));

test('a result is said one way', () => {
  assert.deepEqual([[3, 3], [2, 2], [1, 1], [0, 1], [2, 3], [0.5, 1], [1.25, 4]].map(([a, b]) => rightSay(a, b)), ['All 3 right', 'Both right', 'Right', 'Not right', '2 of 3 right', '0.5 of 1 right', '1.3 of 4 right']);
});
test('it names one number or two, never more', () => {
  const d = doc(line('a'), line('b'), line('c'), line('d')), k = key('a', 'b', 'c', 'd');
  assert.equal(lookAt(d, k, { a: 'yes', b: 'no', c: 'yes', d: 'yes' }), '2');
  assert.equal(lookAt(d, k, { a: 'yes', c: 'yes' }), '2 and 4');
  assert.equal(lookAt(d, k, { a: 'yes' }), ''); assert.equal(lookAt(d, k, { a: 'yes', b: 'yes', c: 'yes', d: 'yes' }), '');
});
test('the numbers are the ones the task shows', () => {
  assert.equal(lookAt(doc(line('a')), key('a'), {}), '', 'the only question shows no number');
  const list = doc({ type: 'orderedList', content: [{ type: 'listItem', content: [line('a', 'b')] }, { type: 'listItem', content: [line('c')] }] });
  assert.equal(lookAt(list, key('a', 'b', 'c'), { c: 'yes' }), '1', 'two gaps in one line are one number');
  const match = doc(line('a'), { type: 'match', attrs: { id: 'm', left: ['x', 'y', 'z'], right: ['1', '2', '3'] } });
  assert.equal(lookAt(match, { ...key('a'), m: { kind: 'match', map: [0, 1, 2] } }, { a: 'yes', m: [0, 2, 1] }), '3 and 4', 'a row of a matching set has its own');
  assert.deepEqual(where(match, { ...key('a'), m: { kind: 'match', map: [0, 1, 2] } }, { a: 'yes', m: [0, 2, 1] }), [{ n: '3', id: 'm', row: 1 }, { n: '4', id: 'm', row: 2 }]);
  const parts = doc(...['a', 'b'].map((p) => ({ type: 'subTask', attrs: { id: p }, content: [{ type: 'orderedList', content: ['1', '2'].map((n) => ({ type: 'listItem', content: [line(p + n)] })) }] })));
  assert.equal(lookAt(parts, key('a1', 'a2', 'b1', 'b2'), { a1: 'yes', a2: 'yes', b1: 'yes' }), '', 'a number two parts share is not named');
});
