// The numbers of a Collab document's lists and headings (src/collab/numbering.ts), as pure logic. The browser check is
// test/collab-text-numbering-ui.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/collab/numbering.ts'; export { preparePaper, listTag, markHtml } from './src/collab/word/paper.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' }, write: false });
const target = new URL('./.collab-text-numbering.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const N = await import(target.href);
await unlink(target);

const P = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }), LI = (t, ...more) => ({ type: 'listItem', content: [P(t), ...more] });
const OL = (attrs, ...items) => ({ type: 'orderedList', attrs, content: items }), H = (level, attrs = {}) => ({ type: 'heading', attrs: { level, ...attrs }, content: [{ type: 'text', text: 'x' }] }), DOC = (...content) => ({ type: 'doc', content });
const labels = (doc, head) => [...N.numberJson(doc, head).items.values()].map((i) => i.label), heads = (doc, s) => [...N.numberJson(doc, s).heads.values()].map((h) => h.label);

test('levels: 1, 1.1, 1.1.1 and 1, a, i and A, 1, a', () => {
  const tree = (scheme) => DOC(OL({ scheme }, LI('one', OL({}, LI('a', OL({}, LI('deep'), LI('deeper'))), LI('b'))), LI('two', OL({}, LI('c')))));
  assert.deepEqual(labels(tree('legal')).sort(), ['1.', '1.1', '1.1.1', '1.1.2', '1.2', '2.', '2.1'].sort());
  assert.deepEqual(labels(tree('outline')).sort(), ['1.', 'a.', 'i.', 'ii.', 'b.', '2.', 'a.'].sort());
  assert.deepEqual(labels(tree('upper')).sort(), ['A.', '1.', 'a.', 'b.', '2.', 'B.', '1.'].sort());
});
test('a list starts where it says, and one that goes on follows the list before at its level', () => {
  const a = OL({ start: 4 }, LI('x'), LI('y')), b = OL({ follow: true }, LI('z')), c = OL({}, LI('new')), n = N.numberJson(DOC(a, P('between'), b, c), null);
  assert.deepEqual([...n.lists.values()].map((l) => [l.start, l.drawn]), [[4, false], [6, true], [1, false]]);
  assert.equal(n.lists.get(a).run, n.lists.get(b).run); assert.notEqual(n.lists.get(b).run, n.lists.get(c).run);
  assert.equal(N.numberJson(DOC(OL({ follow: true }, LI('first'))), null).lists.values().next().value.start, 1, 'nothing before: from 1');
});
test('headings: the highest level used is the first; restart, leave out, and each tab from the beginning', () => {
  assert.deepEqual(heads(DOC(H(2), H(3), H(3), H(2), H(4)), 'legal'), ['1', '1.1', '1.2', '2', '2.1.1']);
  assert.deepEqual(heads(DOC(H(1), H(2), H(1, { headNum: 'off' }), H(1, { headNum: '5' }), H(2)), 'unit'), ['Unit 1', '1.1', 'Unit 5', '5.1']);
  assert.deepEqual(heads(DOC(H(1), H(2), H(3)), 'outline'), ['I.', 'A.', '1.']);
  assert.deepEqual(heads(DOC(H(1, { tabTitle: true }), H(1), H(1, { tabTitle: true }), H(1)), 'legal'), ['1', '1']);
  assert.deepEqual(heads(DOC(H(1), { type: 'docPageBreak', attrs: { tabStart: true } }, H(1)), 'legal'), ['1', '1'], 'also without its name as a heading');
  assert.deepEqual(heads(DOC(H(1), { type: 'docPageBreak' }, H(1)), 'legal'), ['1', '2'], 'a page break in the text changes nothing');
  assert.deepEqual(heads(DOC(H(1)), null), [], 'none unless the document asks'); assert.deepEqual(heads(DOC(H(1)), 'nonsense'), []);
});
test('an older list prints with the tag it always had', () => {
  const plain = OL({}, LI('x')), bullets = { type: 'bulletList', attrs: {}, content: [LI('x')] }, tick = { type: 'bulletList', attrs: { bullet: 'tick' }, content: [LI('x')] }, legal = OL({ scheme: 'legal' }, LI('x'));
  N.preparePaper(DOC(plain, bullets, tick, legal));
  assert.equal(N.listTag(plain), '<ol>'); assert.equal(N.listTag(bullets), '<ul>'); assert.equal(N.markHtml(plain.content[0]), '');
  assert.equal(N.listTag(tick), '<ul class="num-own">'); assert.equal(N.markHtml(tick.content[0]), '<span class="num">✓</span>');
  assert.match(N.listTag(legal), /^<ol class="num-own"/); assert.equal(N.markHtml(legal.content[0]), '<span class="num">1.</span>');
  assert.equal(N.listTag({ type: 'bulletList', attrs: { bullet: '"><script>' } }), '<ul>');
});
