import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({ entryPoints: ['src/lib/easier.ts'], bundle: true, write: false, platform: 'node', format: 'esm', logLevel: 'error' });
const { fewerQuestions, wantsWordBox } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

const t = (text) => ({ type: 'text', text });
const gap = (id, a, more = {}) => ({ type: 'gap', attrs: { id, answers: [a], ...more } });
const li = (...c) => ({ type: 'listItem', content: [{ type: 'paragraph', content: c }] });
const doc = (...content) => ({ type: 'doc', content });
const list = (...content) => ({ type: 'orderedList', content });

test('a list of questions keeps its first half, and its example', () => {
  const c = doc(list(li(t('I '), gap('x', 'am', { example: true })), ...['a', 'b', 'c', 'd', 'e'].map((id) => li(t(id), gap(id, id)))));
  const r = fewerQuestions(c);
  assert.deepEqual([r.kept, r.of], [3, 5]);
  assert.equal(r.content.content[0].content.length, 4);
  assert.equal(c.content[0].content.length, 6, 'the first version is not touched');
});
test('questions of their own go from the end, and an emptied list goes too', () => {
  const mcq = (id) => ({ type: 'mcq', attrs: { id, options: ['a', 'b'], correct: 0 } });
  const r = fewerQuestions(doc(mcq('1'), mcq('2'), list(li(gap('3', 'x'))), { type: 'paragraph', content: [t('The end')] }));
  assert.deepEqual(r.content.content.map((n) => n.type), ['mcq', 'mcq', 'paragraph']);
});
test('in a running text every second gap shows its word', () => {
  const r = fewerQuestions(doc({ type: 'paragraph', content: [gap('1', 'went'), t(' to '), gap('2', 'the'), t(' '), gap('3', 'shop')] }));
  assert.equal(r.gaps, true);
  assert.deepEqual(r.content.content[0].content.map((n) => n.text ?? n.attrs.id), ['1', ' to ', 'the', ' ', '3']);
});
test('a matching question keeps half its pairs', () => {
  const pairs = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => ({ left: x, right: x + x }));
  const r = fewerQuestions(doc({ type: 'match', attrs: { id: 'm', pairs, extras: [] } }));
  assert.equal(r.content.content[0].attrs.pairs.length, 3);
});
test('a matching set counts as many questions as it has pairs', () => {
  const pairs = ['a', 'b', 'c'].map((x) => ({ left: x, right: x + x }));
  const r = fewerQuestions(doc({ type: 'mcq', attrs: { id: '1' } }, { type: 'match', attrs: { id: '2', pairs } }, { type: 'order', attrs: { id: '3' } }));
  assert.deepEqual([r.kept, r.of, r.content.content.length], [4, 5, 2]);
});
test('a short task has nothing to take out', () => {
  assert.equal(fewerQuestions(doc(list(li(gap('1', 'a')), li(gap('2', 'b'))))), null);
  assert.equal(fewerQuestions(doc({ type: 'paragraph', content: [t('Read the text.')] })), null);
});
test('a word box is offered for gaps that have words and no box', () => {
  const g = { type: 'paragraph', content: [gap('1', 'a'), gap('2', 'b')] };
  assert.equal(wantsWordBox(doc(g)), true);
  assert.equal(wantsWordBox(doc({ type: 'textBox', attrs: { label: 'Word box' } }, g)), false);
  assert.equal(wantsWordBox(doc({ type: 'paragraph', content: [gap('1', ''), gap('2', '')] })), false);
});
