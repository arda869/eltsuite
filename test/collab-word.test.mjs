// Collab's Word features (SOW-010 5.01): page breaks, find and replace, the accessibility check and
// line focus, as pure logic. The browser journey is test/collab-word-ui.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

const built = await build({
  stdin: { contents: "export * from './src/collab/pagination.ts'; export * from './src/collab/findText.ts'; export * from './src/collab/accessibilityCheck.ts'; export * from './src/collab/lineFocusCore.ts';", resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false,
});
const target = new URL('./.collab-word.mjs', import.meta.url);
await writeFile(target, built.outputFiles[0].text);
const W = await import(target.href);
await unlink(target);

// ------------------------------------------------------------------ page breaks
test('a paragraph keeps its lines together and headings keep with the next paragraph by default', () => {
  assert.deepEqual(W.flowOf('paragraph', {}), { keepNext: false, keepLines: true, widowControl: true, breakBefore: false });
  assert.equal(W.flowOf('heading', {}).keepNext, true);
  assert.equal(W.flowOf('heading', { keepNext: false }).keepNext, false);
  assert.equal(W.flowOf('paragraph', { keepLines: false }).keepLines, false);
  assert.equal(W.flowOf('paragraph', null).breakBefore, false, 'older documents have no settings and keep the defaults');
});

test('pages break at the last good place that fits', () => {
  // Three blocks of 400px on pages that hold 1000px: the third goes to page two.
  const gaps = [{ end: 400, start: 410, ok: true }, { end: 810, start: 820, ok: true }];
  assert.deepEqual(W.paginate(1220, 1000, gaps).map((c) => [c.end, c.start]), [[810, 820]]);
});

test('keep with next moves a heading to the next page with its exercise', () => {
  // Text to 900, a heading 900–940 that keeps with next, the exercise 950–1200.
  const gaps = [{ end: 900, start: 905, ok: true }, { end: 940, start: 950, ok: false }];
  const cuts = W.paginate(1200, 1000, gaps);
  assert.equal(cuts[0].end, 900, 'the page ends before the heading, not between it and its exercise');
  assert.equal(cuts[0].start, 905);
});

test('instructions stay with their exercise', () => {
  assert.equal(W.leadsExercise('paragraph', {}, 'Match the words to their meanings.', 'table'), true);
  assert.equal(W.leadsExercise('paragraph', {}, 'Match the words.', 'bulletList'), true);
  assert.equal(W.leadsExercise('paragraph', {}, 'Match the words.', 'paragraph'), false, 'text before more text is not an instruction');
  assert.equal(W.leadsExercise('paragraph', { keepNext: false }, 'Match the words.', 'table'), false, 'the teacher can turn it off');
  assert.equal(W.leadsExercise('paragraph', {}, 'x'.repeat(W.INSTRUCTION_MAX + 1), 'table'), false, 'a long paragraph is not an instruction');
  assert.equal(W.leadsExercise('paragraph', {}, '   ', 'table'), false);
});

test('a table heading row repeats on the next page and the page holds less after it', () => {
  // A table from 0: heading row 0–30, then rows of 50. Page room 300.
  const repeat = { top: 0, height: 30 };
  const gaps = [{ end: 30, start: 30, ok: false }];
  for (let i = 0; i < 9; i++) gaps.push({ end: 80 + i * 50, start: 80 + i * 50, ok: true, repeat });
  const cuts = W.paginate(530, 300, gaps);
  assert.equal(cuts[0].end, 280);
  assert.deepEqual(cuts[0].repeat, repeat);
  // Page two starts at 280 and holds 300 − 30 for the repeated heading: up to 530.
  assert.equal(cuts.length, 1);
  assert.equal(W.pageCount(cuts), 2);
});

test('a page break before starts a new page, but never adds an empty one', () => {
  const gaps = [{ end: 100, start: 110, ok: true, forced: true }];
  assert.deepEqual(W.paginate(200, 1000, gaps).map((c) => c.end), [100]);
  // The forced break sits right at the top of the second page: no empty page.
  const g2 = [{ end: 990, start: 1000, ok: true }, { end: 1000, start: 1000, ok: true, forced: true }];
  assert.equal(W.paginate(1500, 1000, g2).length, 1);
});

test('something taller than a page is cut where the page is full', () => {
  assert.deepEqual(W.paginate(2500, 1000, []).map((c) => c.end), [1000, 2000]);
});

test('widow and orphan control keeps two lines at each end of a split paragraph', () => {
  const lines = [0, 1, 2, 3, 4].map((i) => ({ top: i * 20, bottom: i * 20 + 18 }));
  const open = W.lineGaps(lines, W.flowOf('paragraph', { keepLines: false }));
  assert.deepEqual(open.map((g) => g.ok), [false, true, true, false]);
  const free = W.lineGaps(lines, W.flowOf('paragraph', { keepLines: false, widowControl: false }));
  assert.deepEqual(free.map((g) => g.ok), [true, true, true, true]);
  const kept = W.lineGaps(lines, W.flowOf('paragraph', {}));
  assert.ok(kept.every((g) => !g.ok), 'keep lines together: no break inside');
});

test('rectangles on the same line make one line', () => {
  const rects = [{ top: 0, bottom: 18, width: 50 }, { top: 2, bottom: 16, width: 30 }, { top: 20, bottom: 38, width: 80 }, { top: 21, bottom: 21, width: 0 }];
  assert.deepEqual(W.linesOf(rects), [{ top: 0, bottom: 18 }, { top: 20, bottom: 38 }]);
});

// ------------------------------------------------------------------ find and replace
test('whole words: the research cases', () => {
  assert.deepEqual(W.findWholeWords('The he HE her', 'he'), [{ from: 4, to: 6 }, { from: 7, to: 9 }]);
  assert.deepEqual(W.findWholeWords('The he HE her', 'he', { matchCase: true }), [{ from: 4, to: 6 }]);
  assert.deepEqual(W.findWholeWords('The he HE her', 'he', { from: 1, to: 5 }), [], 'only matches wholly in the selection');
  assert.deepEqual(W.findWholeWords('cafe\u0301', 'café'), [{ from: 0, to: 5 }], 'an accent written either way');
  assert.throws(() => W.findWholeWords('text', ''), W.FindError);
});

test('whole words only checks the edges that are letters', () => {
  assert.deepEqual(W.findIn('The cat.\nA cat sat.', 'cat.^p', { wholeWord: true }).map((m) => m.from), [4]);
  assert.deepEqual(W.findIn('here.\nNext', '.^p', { wholeWord: true }).map((m) => m.from), [4]);
  assert.deepEqual(W.findIn('scat. cat.', 'cat.', { wholeWord: true }).map((m) => m.from), [6]);
  assert.deepEqual(W.findIn('in 1999, 21999', '^#^#^#^#', { wholeWord: true }).map((m) => m.from), [3]);
});

test('whole words keep apostrophes inside words and accents on letters', () => {
  assert.deepEqual(W.findIn("don't do it", 'don', { wholeWord: true }), []);
  assert.deepEqual(W.findIn("don't do it", 'do', { wholeWord: true }).map((m) => m.from), [6]);
  assert.deepEqual(W.findIn('résumé resume', 'resume', { wholeWord: true }).map((m) => m.from), [7]);
  assert.equal(W.findIn('Ünal ünal', 'ünal').length, 2, 'case is ignored for letters with accents too');
});

test('special characters: paragraph marks, tabs and any digit', () => {
  assert.deepEqual(W.findIn('one\ntwo', 'one^ptwo').map((m) => [m.from, m.to]), [[0, 7]]);
  assert.deepEqual(W.findIn('a\tb', '^t').map((m) => m.from), [1]);
  assert.deepEqual(W.findIn('Unit 4, page 12', '^#^#').map((m) => m.text), ['12']);
  assert.equal(W.findIn('a^b', '^^').length, 1);
  assert.equal(W.findIn('one\u0000two', 'one^ptwo').length, 0, 'never across blocks that are not side by side');
});

test('wildcards: the documented set', () => {
  const t = 'bat bet bit boat sad started loo lo';
  const words = (q) => W.findIn(t, q, { wildcards: true, matchCase: true }).map((m) => m.text);
  assert.deepEqual(words('b?t'), ['bat', 'bet', 'bit']);
  assert.deepEqual(words('b[ai]t'), ['bat', 'bit']);
  assert.deepEqual(words('b[!a]t'), ['bet', 'bit']);
  assert.deepEqual(words('<s*d>'), ['sad', 'started']);
  assert.deepEqual(words('lo{2}'), ['loo']);
  assert.deepEqual(words('<lo@>'), ['loo', 'lo']);
  assert.deepEqual(words('[a-c]at'), ['bat']);
  assert.deepEqual(W.findIn('Is it? Yes', '\\?', { wildcards: true }).map((m) => m.from), [5]);
  assert.deepEqual(words('<b?t>'), ['bat', 'bet', 'bit']);
});

test('wildcard mistakes are explained, not thrown at the teacher', () => {
  for (const bad of ['(abc', 'abc)', '[abc', 'a{x}', '@a', 'a{3,1}', '[z-a]']) assert.throws(() => W.compileFind(bad, { wildcards: true }), W.FindError, bad);
  assert.doesNotThrow(() => W.compileFind('(abc', {}), 'without wildcards a bracket is just a bracket');
});

test('replace: codes and groups', () => {
  const [m] = W.findIn('Mr Smith', '(Mr) (Smith)', { wildcards: true });
  assert.equal(W.replacementFor('\\2, \\1', m, true), 'Smith, Mr');
  assert.equal(W.replacementFor('[^&]', m, false), '[Mr Smith]');
  assert.equal(W.replacementFor('a^pb^tc^^', m), 'a\nb\tc^');
  assert.equal(W.replacementFor('\\1', m, false), '\\1', 'without wildcards a backslash is just a backslash');
});

// A small document in the editor's shape, without the editor.
const text = (t, marks = []) => ({ isText: true, isTextblock: false, isAtom: false, isLeaf: true, text: t, nodeSize: t.length, type: { name: 'text' }, marks: marks.map((name) => ({ type: { name }, attrs: {} })) });
const leaf = (name) => ({ isText: false, isTextblock: false, isAtom: true, isLeaf: true, nodeSize: 1, type: { name }, marks: [] });
function block(name, kids, textblock = true) {
  const size = kids.reduce((a, k) => a + k.nodeSize, 0) + 2;
  const node = { isText: false, isTextblock: textblock, isAtom: false, isLeaf: false, nodeSize: size, type: { name }, marks: [], kids,
    forEach(f) { let o = 0; kids.forEach((k, i) => { f(k, o, i); o += k.nodeSize; }); },
    nodesBetween(from, to, f, base = 0) { let o = 0; for (const k of kids) { const s = base + o, e = s + k.nodeSize; if (e > from && s < to) { f(k, s); if (k.kids) k.nodesBetween(from, to, f, s + 1); } o += k.nodeSize; } } };
  return node;
}
function docOf(kids) { const d = block('doc', kids, false); d.nodeSize -= 2; return d; }

test('the document as one text: positions, paragraphs, tabs and lists', () => {
  const doc = docOf([block('paragraph', [text('Hi '), text('there', ['bold']), leaf('docTab'), text('x')]), block('paragraph', [text('Next')]), block('bulletList', [block('listItem', [block('paragraph', [text('Item')])], false)], false)]);
  const flat = W.flatten(doc);
  assert.equal(flat.text, 'Hi there\tx\nNext\u0000Item');
  assert.equal(flat.start[0], 1, 'the first letter is just inside the first paragraph');
  const m = W.findInDoc(doc, 'there');
  assert.deepEqual(m.map((x) => [x.from, x.to]), [[4, 9]]);
  assert.equal(W.findInDoc(doc, 'there', { format: { bold: true } }).length, 1);
  assert.equal(W.findInDoc(doc, 'Hi', { format: { bold: true } }).length, 0, 'formatting filters');
  assert.equal(W.findInDoc(doc, 'x^pNext').length, 1);
  assert.equal(W.findInDoc(doc, 'Next^pItem').length, 0);
  assert.equal(W.findInDoc(doc, 'Hi', { scope: { from: 2, to: 20 } }).length, 0, 'only in the selection');
});

// ------------------------------------------------------------------ accessibility check
test('four document checks and a decorative picture exemption (the research case)', () => {
  const b = [{ id: 'h', kind: 'heading', level: 2 }, { id: 'p', kind: 'image' }, { id: 'd', kind: 'image', decorative: true },
    { id: 'l', kind: 'link', text: 'Click here' }, { id: 't', kind: 'table', dataTable: true }];
  const before = structuredClone(b);
  assert.deepEqual(W.reviewBlocks(b).map((x) => x.id), ['h', 'p', 'l', 't']);
  assert.deepEqual(before, b, 'the check never changes the document');
});

test('headings one level at a time pass; a skipped level suggests the right one', () => {
  assert.deepEqual(W.reviewBlocks([{ id: 'a', kind: 'heading', level: 1 }, { id: 'b', kind: 'heading', level: 2 }, { id: 'c', kind: 'heading', level: 1 }, { id: 'd', kind: 'heading', level: 2 }]), []);
  const [skip] = W.reviewBlocks([{ id: 'a', kind: 'heading', level: 1 }, { id: 'b', kind: 'heading', level: 3 }]);
  assert.equal(skip.id, 'b');
  assert.equal(skip.level, 2);
});

test('tables with heading rows or columns, small tables and clear links pass', () => {
  const ok = [{ id: 'a', kind: 'table', dataTable: true, headerRow: true }, { id: 'b', kind: 'table', dataTable: true, headerColumn: true }, { id: 'c', kind: 'table', dataTable: false },
    { id: 'd', kind: 'link', text: 'The weekend market listening' }, { id: 'e', kind: 'image', alt: 'Two learners at a market stall' }];
  assert.deepEqual(W.reviewBlocks(ok), []);
  assert.equal(W.reviewBlocks([{ id: 'x', kind: 'link', text: '  read more ' }]).length, 1);
  assert.equal(W.reviewBlocks([{ id: 'x', kind: 'image', alt: '   ' }]).length, 1, 'spaces are not a description');
});

test('a link that is only a web address doesn’t say where it goes', () => {
  for (const text of ['https://example.org/unit-4', 'http://example.org', 'www.example.org/market', ' example.org ']) assert.equal(W.reviewBlocks([{ id: 'u', kind: 'link', text, href: 'https://example.org' }]).length, 1, text);
  assert.deepEqual(W.reviewBlocks([{ id: 'v', kind: 'link', text: 'The market page on example.org', href: 'https://example.org' }]), [], 'words around an address are fine');
});

test('low contrast text, with the WCAG thresholds for normal and large text', () => {
  assert.equal(W.contrastRatio('#000', '#fff'), 21);
  assert.equal(W.contrastRatio('#ffffff', '#ffffff'), 1);
  assert.equal(W.contrastRatio('var(--accent)', '#fff'), null, 'colours we cannot read are not judged');
  const grey = { id: 'g', kind: 'text', text: 'faint', colour: '#a9a49d', background: '#ffffff' };
  assert.equal(W.reviewBlocks([grey])[0].rule, 'contrast');
  assert.equal(W.reviewBlocks([{ ...grey, colour: '#767676' }]).length, 0, '#767676 on white passes 4.5 to 1');
  assert.equal(W.reviewBlocks([{ ...grey, colour: '#949494', large: true }]).length, 0, 'large text needs 3 to 1');
  assert.equal(W.reviewBlocks([{ ...grey, colour: '#949494' }]).length, 1);
});

test('the check reads pictures, headings, tables, links and colours from the document', () => {
  const mk = (name, extra = {}) => ({ type: { name }, attrs: {}, marks: [], isText: false, isTextblock: false, childCount: 0, nodeSize: 1, textContent: '', child() {}, descendants() {}, ...extra });
  const t = (s, marks) => mk('text', { isText: true, text: s, nodeSize: s.length, textContent: s, marks: marks.map(([name, attrs = {}]) => ({ type: { name }, attrs })) });
  const cell = (name) => mk(name, { childCount: 1, child: () => mk('paragraph') });
  const row = (names) => mk('tableRow', { childCount: names.length, child: (i) => cell(names[i]) });
  const table = mk('table', { childCount: 2, child: (i) => row(i ? ['tableCell', 'tableCell'] : ['tableHeader', 'tableHeader']), nodeSize: 20 });
  const items = [[mk('picture', { attrs: { alt: '' } }), 0, null], [mk('picture', { attrs: { alt: '', decorative: true } }), 1, null], [mk('heading', { attrs: { level: 1 }, isTextblock: true, textContent: 'Unit 4' }), 2, null], [table, 10, null],
    [mk('paragraph', { isTextblock: true }), 40, null], [t('click ', [['link', { href: 'https://example.org' }]]), 41, null], [t('here', [['link', { href: 'https://example.org' }]]), 47, null], [t('pale', [['textColor', { color: 'grey' }]]), 51, null]];
  const doc = { descendants: (f) => { for (const [n, p, parent] of items) f(n, p, parent); } };
  const blocks = W.checkBlocks(doc, { colour: (k) => (k === 'grey' ? '#c9c4bd' : null), highlight: () => null, page: '#ffffff' });
  assert.deepEqual(blocks.map((b) => b.kind), ['image', 'image', 'heading', 'table', 'link', 'text']);
  assert.equal(blocks[3].headerRow, true);
  assert.equal(blocks[4].text, 'click here', 'one link across two pieces of text');
  assert.deepEqual(W.reviewBlocks(blocks).map((i) => i.rule), ['image', 'link', 'contrast']);
});

// ------------------------------------------------------------------ line focus
test('line focus fits first, last and short pages (the research cases)', () => {
  assert.deepEqual(W.focusRange(8, 0, 3), { from: 0, to: 3 });
  assert.deepEqual(W.focusRange(8, 7, 5), { from: 3, to: 8 });
  assert.deepEqual(W.focusRange(2, 1, 5), { from: 0, to: 2 });
  assert.deepEqual(W.focusRange(6, 2, 1), { from: 2, to: 3 });
  assert.throws(() => W.focusRange(5, 4, 2));
});

test('the line nearest a point', () => {
  const lines = [{ top: 0, bottom: 18 }, { top: 24, bottom: 42 }, { top: 48, bottom: 66 }];
  assert.equal(W.lineAt(lines, 30), 1);
  assert.equal(W.lineAt(lines, 45), 1);
  assert.equal(W.lineAt(lines, 400), 2);
});
