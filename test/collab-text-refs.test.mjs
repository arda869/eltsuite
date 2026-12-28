// What a Collab document's cross-references, notes, lists and index say (src/collab/refs.ts), as pure logic. The browser
// check is test/collab-text-refs-ui.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({ stdin: { contents: "export * from './src/collab/refs.ts'; export { preparePaper, refHtml, listHtml, endsHtml, capHtml } from './src/collab/word/paper.ts';", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', packages: 'external', loader: { '.css': 'empty' }, jsx: 'automatic', write: false });
const target = new URL('./.collab-text-refs.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const R = await import(target.href);
await unlink(target);

const T = (text) => ({ type: 'text', text }), P = (text, attrs = {}) => ({ type: 'paragraph', attrs, content: [T(text)] }), H = (level, text, attrs = {}) => ({ type: 'heading', attrs: { level, ...attrs }, content: [T(text)] }), DOC = (...content) => ({ type: 'doc', content });
const X = (target, show = 'num', last = '') => ({ type: 'crossRef', attrs: { target, show, last } }), F = (text, kind = 'foot', id = '') => ({ type: 'footnote', attrs: { text, kind, id } }), E = (term, sub = '') => ({ type: 'indexEntry', attrs: { term, sub } });
const say = (refs, id, show) => R.refText(refs.byId.get(id), show, () => '4');

test('captions count apart for each kind, and a reference follows its caption', () => {
  const a = P('Prices', { cap: 'Table', anchor: 'a' }), b = P('A market', { cap: 'Figure' }), c = P('Times', { cap: 'Table', anchor: 'c' });
  const refs = R.refData(DOC(a, b, c)), swapped = R.refData(DOC(c, a));
  assert.deepEqual([...refs.caps.values()], ['Table 1', 'Figure 1', 'Table 2']);
  assert.deepEqual([say(refs, 'c', 'num'), say(refs, 'c', 'text'), say(refs, 'c', 'both'), say(refs, 'c', 'page')], ['Table 2', 'Times', 'Table 2. Times', '4']);
  assert.equal(say(swapped, 'c', 'num'), 'Table 1');
});
test('a reference whose target is gone says so', () => {
  const doc = DOC(P('x')); assert.equal(say(R.refData(doc), 'a', 'num'), null);
  R.preparePaper(doc); assert.equal(R.refHtml(X('a')), '[missing reference]');
});
test('headings, items in lists and bookmarks', () => {
  const LI = (t, attrs, ...more) => ({ type: 'listItem', content: [P(t, attrs), ...more] }), doc = DOC(H(1, 'One'), H(2, 'Two', { anchor: 'h' }), { type: 'orderedList', attrs: { scheme: 'outline' }, content: [LI('a', {}), LI('b', {}, { type: 'orderedList', attrs: {}, content: [LI('deep', { anchor: 'i' })] })] }, { type: 'paragraph', content: [{ type: 'bookmark', attrs: { id: 'bm', label: 'Here' } }] });
  const refs = R.refData(doc, 'legal');
  assert.deepEqual([say(refs, 'h', 'num'), say(refs, 'h', 'both'), say(refs, 'i', 'num'), say(refs, 'bm', 'text')], ['1.1', '1.1 Two', '2a', 'Here']);
  assert.equal(say(R.refData(doc, null), 'h', 'num'), 'Two', 'a heading without a number gives its words');
});
test('footnotes and endnotes are numbered apart; an older footnote is a footnote', () => {
  const refs = R.refData(DOC({ type: 'paragraph', content: [F('one'), F('source', 'end'), { type: 'footnote', attrs: { text: 'old' } }, F('source 2', 'end', 'e')] }));
  assert.deepEqual([refs.foot.map((n) => n.label), refs.end.map((n) => n.label)], [['1', '2'], ['i', 'ii']]); assert.equal(say(refs, 'e', 'num'), 'ii');
});
test('the index: sorted, words under words, the same word once, page numbers as ranges', () => {
  const refs = R.refData(DOC({ type: 'paragraph', content: [E('market'), E('Élan'), E('apple', 'green'), E('Market'), E('apple'), E('  ')] })), index = R.indexLines(refs.entries);
  assert.deepEqual(index.map((g) => [g.letter, g.lines.map((l) => [l.term, l.nodes.length, l.subs.map((s) => s.term)])]), [['A', [['apple', 1, ['green']]]], ['E', [['Élan', 1, []]]], ['M', [['market', 2, []]]]]);
  assert.equal(R.pageList([4, 1, 5, 6, 1, 9, 10], (p) => String(p + 1)), '2, 5–7, 10, 11');
});
test('on paper: older contents as they were; new ones and references leave a place for each page number', () => {
  const h = H(1, 'One <b>', { anchor: 'h' }), toc = { type: 'toc', attrs: {} }, paged = { type: 'toc', attrs: { pages: true } }, x = X('h', 'page'), doc = DOC(toc, h, { type: 'paragraph', content: [x, F('n', 'end')] });
  R.preparePaper(doc); assert.equal(R.listHtml(toc), '<nav class="toc"><p class="toc-h"><b>Contents</b></p><p class="toc-l1" style="margin:0 0 1.5mm 0mm">One &lt;b&gt;</p></nav>');
  assert.match(R.refHtml(x), /data-pages-for="k0"/); assert.match(R.endsHtml(), /<sup>i<\/sup> n/);
  R.preparePaper(DOC(paged, h)); assert.match(R.listHtml(paged), /toc-row.*data-pages-for="k0">0</);
});
