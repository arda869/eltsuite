// Comparing two documents (src/collab/word/compare.ts): what comes out is the newer one when every suggestion is
// accepted, and has the older one's words when every suggestion is rejected. Run: node --test test/word-compare.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['src/collab/word/compare.ts'], bundle: true, write: false, format: 'esm' });
const { compareDocs, shared } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const me = { by: 'u', name: 'Ana', color: '#123456' };
const p = (text, attrs) => ({ type: 'paragraph', ...(attrs ? { attrs } : {}), ...(text ? { content: [{ type: 'text', text }] } : {}) }), doc = (...content) => ({ type: 'doc', content });
const li = (...content) => ({ type: 'listItem', content }), ul = (...content) => ({ type: 'bulletList', content }), row = (...cells) => ({ type: 'tableRow', content: cells.map((c) => ({ type: 'tableCell', content: [p(c)] })) });
// Every suggestion settled one way: words that go, and paragraphs that only held them.
const settle = (n, drop) => {
  const gone = (c) => c.marks?.some((m) => m.type === drop), content = n.content?.filter((c) => !gone(c)).map((c) => settle(c, drop)).filter((c) => c && !(c.empty));
  const emptied = n.content?.length && !content.length && n.content.some((c) => gone(c) ? c.marks.some((m) => m.attrs?.block) : true);
  return emptied ? { empty: true } : { ...n, ...(content ? { content } : {}) };
};
const text = (n) => n.text ?? (n.content ?? []).map(text).join(['paragraph', 'heading'].includes(n.type) ? '' : '|');
const check = (a, b) => { const c = compareDocs(a, b, me); assert.equal(text(settle(c.doc, 'suggestDel')), text(b), 'accepted, it is the newer one'); assert.equal(text(settle(c.doc, 'suggestIns')), text(a), 'rejected, it is the older one'); return c; };
const marks = (n) => [...(n.marks?.length ? [[n.marks.at(-1).type, n.text]] : []), ...(n.content ?? []).flatMap(marks)];

test('the same document has no differences', () => { const c = check(doc(p('One two three')), doc(p('One two three'))); assert.deepEqual([c.added, c.removed, c.other], [0, 0, 0]); });
test('a changed word is the only thing marked', () => { const c = check(doc(p('We goed to the market.')), doc(p('We went to the market.'))); assert.deepEqual(marks(c.doc), [['suggestDel', 'goed'], ['suggestIns', 'went']]); });
test('changes side by side read as one', () => { const c = check(doc(p('It was a cold day')), doc(p('It was one hot morning'))); assert.deepEqual(marks(c.doc), [['suggestDel', 'a cold day'], ['suggestIns', 'one hot morning']]); });
test('paragraphs that came, went and moved', () => { check(doc(p('First about cats and dogs'), p('Second about trains'), p('Third about the sea')), doc(p('First about cats and dogs'), p('A new one between them'), p('Third about the wide sea'), p('And an end'))); });
test('items in lists, and lists in lists', () => { check(doc(ul(li(p('Apples')), li(p('Pears and plums')), li(p('Figs')))), doc(ul(li(p('Apples')), li(p('Pears and red plums'), ul(li(p('Small ones')))), li(p('Bread')), li(p('Figs')))));  });
test('rows and cells of a table', () => { check(doc({ type: 'table', content: [row('Day', 'Task'), row('Monday', 'Read page one')] }), doc({ type: 'table', content: [row('Day', 'Task'), row('Monday', 'Read page two'), row('Friday', 'Rest')] })); });
test('a change of look keeps the newer look and is counted', () => { const c = check(doc(p('Look here')), doc({ type: 'paragraph', content: [{ type: 'text', text: 'Look here', marks: [{ type: 'bold' }] }] })); assert.deepEqual([c.added, c.removed, c.other], [0, 0, 1]); assert.equal(c.doc.content[0].content[0].marks[0].type, 'bold'); });
test('suggestions already in either are taken as accepted, and comments stay out', () => {
  const c = compareDocs(doc({ type: 'paragraph', content: [{ type: 'text', text: 'A', marks: [{ type: 'comment', attrs: { id: 'x' } }] }, { type: 'text', text: ' B', marks: [{ type: 'suggestDel', attrs: {} }] }] }), doc(p('A')), me);
  assert.equal(JSON.stringify(c.doc).includes('comment'), false); assert.deepEqual([c.added, c.removed], [0, 0]);
});
test('the originals are not changed', () => { const a = doc(p('One two')), b = doc(p('One three')), was = JSON.stringify([a, b]); compareDocs(a, b, me); assert.equal(JSON.stringify([a, b]), was); });
test('the longest shared run, against a plain check on random lists', () => {
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let k = 0; k < 400; k++) {
    const a = Array.from({ length: rnd(14) }, () => 'abcd'[rnd(4)]), b = Array.from({ length: rnd(14) }, () => 'abcd'[rnd(4)]), got = shared(a, b);
    got.forEach(([i, j], n) => { assert.equal(a[i], b[j]); if (n) assert.ok(i > got[n - 1][0] && j > got[n - 1][1]); });
    const t = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? 1 + t[i + 1][j + 1] : Math.max(t[i + 1][j], t[i][j + 1]);
    assert.equal(got.length, t[0][0], `${a.join('')} ${b.join('')}`);
  }
});
test('random documents settle to either side, and long ones are quick', () => {
  let seed = 11; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n, W = 'the a market town people walk talk read write sing old new red blue day night'.split(' ');
  const line = () => p(Array.from({ length: 2 + rnd(12) }, () => W[rnd(W.length)]).join(' '));
  for (let k = 0; k < 150; k++) {
    const a = Array.from({ length: 1 + rnd(8) }, line), b = a.flatMap((x) => { const r = rnd(6); return r === 0 ? [] : r === 1 ? [line(), x] : r === 2 ? [p(text(x).replace(/\w+/, 'other'))] : [x]; });
    check(doc(...a), doc(...(b.length ? b : [line()])));
  }
  const big = Array.from({ length: 1200 }, line), from = Date.now(); check(doc(...big), doc(...big.map((x, i) => (i % 5 ? x : line())))); assert.ok(Date.now() - from < 8000);
});
