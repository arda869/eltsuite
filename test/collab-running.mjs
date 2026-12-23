// Headers and footers: fields are filled in on each page, the first and even pages can differ, a tall
// header takes room from the text, and an older document's plain words are read and moved to shared
// text once, even when two people do it at the same moment.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as Y from 'yjs';
await build({ stdin: { contents: "export * from './src/collab/documentLayout.ts'; export * from './src/collab/running.ts'; export * from './src/collab/runningStore.ts'; export * from './src/collab/pagination.ts';", resolveDir: process.cwd() }, bundle: true, outfile: 'node_modules/.cache/collab-running-test.mjs', format: 'esm', platform: 'node', packages: 'external', logLevel: 'silent' });
const L = await import(new URL('../node_modules/.cache/collab-running-test.mjs', import.meta.url));
const ctx = { title: 'Hotel dialogue', author: 'A teacher', date: '1 May 2027' };
const text = (layout, part, page, pages) => { const j = L.runningIn(layout)[L.keyFor(layout, part, page)]; return j ? L.runText(L.fillRunning(j, layout, page, pages, ctx)) : ''; };
const alignOf = (layout, part, page) => L.runningIn(layout)[L.keyFor(layout, part, page)].content[0].attrs.textAlign;

// An older document, kept as plain words in its settings.
const layout = { ...L.LAYOUT_DEFAULT, paged: true, header: '{title} · Unit 4', footer: 'Page {page} of {pages}', footerAlign: 'left', headerAlign: 'right', pageNumbers: true, numberStyle: 'n', numberAlign: 'left', firstDifferent: true, headerFirst: 'Cover', footerFirst: '' };
assert.equal(text(layout, 'header', 1, 5), 'Hotel dialogue · Unit 4');
assert.equal(alignOf(layout, 'header', 1), 'right');
assert.equal(text(layout, 'footer', 1, 5), 'Page 2 of 5 · 2', 'the footer’s words and the page number share a place');
assert.equal(alignOf(layout, 'footer', 1), 'left');
assert.equal(text(layout, 'header', 0, 5), 'Cover', 'the first page has its own header');
const css = L.marginBoxesCss(layout, ctx);
assert.ok(css.includes('@top-right { content: "Hotel dialogue · Unit 4"'), 'header placed right in print');
assert.ok(css.includes('"Page " counter(page) " of " counter(pages)'), 'fields become page counters in print');
assert.ok(/@top-right \{[^}]*9pt[^}]*#66615b/.test(css), 'an older header keeps its size and colour');
// Several places in one line: left, centre and right by tabs.
const spread = { ...L.LAYOUT_DEFAULT, footer: 'Seminar', footerAlign: 'left', pageNumbers: true, numberStyle: 'of', numberAlign: 'right' };
assert.equal(text(spread, 'footer', 2, 4), 'Seminar\t\t3 of 4');
assert.deepEqual(L.tabCells(L.runningIn(spread).footer.content[0]).map((c) => c.content.length), [1, 0, 3]);
assert.ok(!L.anyRunning(L.runningIn(L.LAYOUT_DEFAULT)) || L.LAYOUT_DEFAULT.pageNumbers, 'a new document has no header');

// Numbers: formats, where they start, and which pages are even.
assert.deepEqual([1, 4, 9, 14, 40].map((n) => L.formatNumber(n, 'i')), ['i', 'iv', 'ix', 'xiv', 'xl']);
assert.deepEqual([1, 26, 27].map((n) => L.formatNumber(n, 'A')), ['A', 'Z', 'AA']);
const rich = { ...L.LAYOUT_DEFAULT, hfRich: true, evenDifferent: true, firstDifferent: true, pageNumberStart: 1 };
assert.deepEqual([0, 1, 2, 3].map((p) => L.slotFor(rich, 'header', p)), ['headerFirst', 'headerEven', 'header', 'headerEven']);
assert.equal(L.slotFor({ ...rich, firstDifferent: false, pageNumberStart: 2 }, 'footer', 0), 'footerEven', 'even and odd follow the printed number');
assert.equal(L.keyFor(rich, 'header', 2, { header: 'k3', footer: '' }), 'k3:header', 'a section can have its own');
assert.ok(L.marginBoxesCss({ ...rich, running: { headerEven: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Even' }] }] } } }).includes('@page :left { @top-left { content: "Even"'));

// Page numbers on and off: “Page 2 of 5” goes as a whole, the words beside it stay.
const numbered = L.withPageNumber({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Seminar' }] }] });
assert.equal(numbered.content.length, 2);
assert.ok(L.hasField(numbered, 'page'));
assert.equal(L.withPageNumber(numbered), numbered, 'a second number is never added');
const off = L.withoutPageNumber({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Seminar · Page ' }, L.field('page'), { type: 'text', text: ' of ' }, L.field('pages')] }] });
assert.equal(L.runText(off), 'Seminar');

// Room: a header taller than the margin pushes the text down; a page never disappears under it.
assert.deepEqual(L.roomFor(rich, 1123, 20, 0), { top: 96, bottom: 96 });
assert.equal(L.roomFor(rich, 1123, 100, 0).top, 48 + 100 + L.RUN_GAP);
assert.ok(L.roomFor(rich, 1123, 5000, 5000).top + L.roomFor(rich, 1123, 5000, 5000).bottom < 1123);
const gaps = Array.from({ length: 30 }, (_, i) => ({ end: (i + 1) * 100 - 10, start: (i + 1) * 100, ok: true }));
const cuts = L.paginate(1990, (page) => (page === 0 ? 500 : 900), gaps);
assert.deepEqual(cuts.map((c) => c.start), [500, 1400], 'each page has its own room');

// Moving older words into shared text: the same on every device, once.
const made = () => { const d = new Y.Doc(); const m = d.getMap('layout'); d.transact(() => { for (const [k, v] of Object.entries(layout)) m.set(k, v); }); return d; };
const a = made(), b = new Y.Doc();
Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
const before = L.readRunning(a, L.layoutOf(a));
L.ensureRich(a); L.ensureRich(b);
Y.applyUpdate(a, Y.encodeStateAsUpdate(b)); Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
for (const d of [a, b]) {
  const l = L.layoutOf(d);
  assert.equal(l.hfRich, true);
  assert.equal(l.header, layout.header, 'the old words are left where they were');
  for (const [part, page] of [['header', 0], ['header', 1], ['footer', 1]]) assert.equal(text(l, part, page, 5), text({ ...layout, running: before }, part, page, 5), `${part} on page ${page + 1} says the same, once`);
  assert.equal(L.headerDistance(l), L.headerDistance(layout), 'and is in the same place');
}
assert.deepEqual(L.fieldMarks(L.layoutOf(a).running.footer.content[0].content.find((n) => n.type === 'runField')).map((m) => m.type), ['fontStyle', 'textColor'], 'a field keeps its look in shared text');
// Restoring a version puts its headers back, and takes away ones it did not have.
L.replaceRunning(a, { footer: before.footer });
assert.deepEqual(Object.keys(L.storedRunning(a)), ['footer']);
console.log('collab running heads: ok');
