// What the text features become in a Word file, and that a file opened again has them back: styles, numbers, borders,
// captions, cross-references, notes, contents, the index and the page's extras. Run: node test/collab-text-word-ui.mjs
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withDocument, P, H, T, LONG } from './collab-text-kit.mjs';

const li = (t, attrs, ...more) => ({ type: 'listItem', content: [P(t, attrs), ...more] }), xref = (target, show, last) => ({ type: 'crossRef', attrs: { target, show, last } });
const table = { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [P('Tea')] }] }] };
await withDocument(async ({ d, base }) => {
  const doc = { type: 'doc', content: [
    P('Town life', { pstyle: 'title' }), P('A reading', { pstyle: 'subtitle' }), { type: 'toc', attrs: { pages: true } }, H(1, 'At the market', { anchor: 'h1' }),
    P([T('See '), xref('t1', 'num'), T(' and '), xref('h1', 'text'), T(', page '), xref('h2', 'page'), T(', item '), xref('i1', 'num'), T(' and note '), xref('n1', 'num'), T('.')]),
    P('Prices', { cap: 'Table', anchor: 't1', pstyle: 'caption', keepNext: true }), table, P('Say it like this', { pstyle: 's-say' }), P('In a box', { box: { t: { w: 1, c: '#a4473b', s: 'solid' }, b: { w: 1, c: '#a4473b', s: 'solid' }, fill: '#fbf1c9', pad: 6 } }),
    { type: 'orderedList', attrs: { scheme: 'legal', listType: '1', start: 1 }, content: [li('one', {}), li('two', {}, { type: 'orderedList', attrs: { listType: '1', start: 1 }, content: [li('two one', { anchor: 'i1' })] })] },
    { type: 'bulletList', attrs: { bullet: 'tick' }, content: [li('done', {})] },
    P([T('Stallholders'), { type: 'indexEntry', attrs: { term: 'stallholder', sub: 'weekly' } }, T(' meet'), { type: 'footnote', attrs: { text: 'A foot', kind: 'foot', id: 'n1' } }, T(' here'), { type: 'footnote', attrs: { text: 'An end', kind: 'end' } }, T('.')]),
    P(LONG, { noLines: true }), P(LONG.repeat(20)), H(2, 'After', { anchor: 'h2' }), P('“Quite.”', { pstyle: 'quote' }), { type: 'toc', attrs: { of: 'Table', pages: true } }, { type: 'toc', attrs: { of: 'index' } },
  ] };
  const got = await d.evaluate(async ([doc, root]) => {
    const [{ docxBlob, EXPORT_DEFAULT }, { LAYOUT_DEFAULT }, { docxToHtml }] = await Promise.all(['src/collab/export.ts', 'src/collab/documentLayout.ts', 'src/lib/docxImport.ts'].map((f) => import(`${root}/${f}`)));
    const layout = { ...LAYOUT_DEFAULT, paged: true, pt: 11, headNumbers: 'legal', watermark: { text: 'Draft' }, pageBorder: { line: 'dashed', pt: 1.5, color: '#2f5fa8' }, lineNumbers: { every: 5, each: 'doc' }, hyphenate: true, language: 'tr', styles: { title: { color: '#2f5fa8' }, 's-say': { name: 'Say it', italic: true, left: 40, color: '#3f7d54' } } };
    const blob = await docxBlob(doc, 'Test', { ...EXPORT_DEFAULT, layout }), back = await docxToHtml(blob, 'Test.docx');
    return { file: [...new Uint8Array(await blob.arrayBuffer())], back };
  }, [doc, base]);
  const { default: JSZip } = await import('jszip'), xml = await (await JSZip.loadAsync(Buffer.from(got.file))).file('word/document.xml').async('string'), num = (words) => /<w:numId w:val="(\d+)"/.exec(xml.split('</w:p>').find((p) => p.includes(`>${words}<`)))[1];
  assert.equal(num('two one'), num('two'), 'one set of numbers for every level of a list');
  if (process.env.SHOTS) await writeFile(process.env.SHOTS + '/text.docx', Buffer.from(got.file));
  const { html, lost, start: { layout } } = got.back;
  const read = await d.evaluate((h) => { const b = new DOMParser().parseFromString(h, 'text/html').body, one = (s) => { const e = b.querySelector(s); return e && { text: e.textContent, ...Object.fromEntries([...e.attributes].map((a) => [a.name, a.value])) }; };
    return { title: one('[data-pstyle=title]'), sub: one('[data-pstyle=subtitle]'), own: one('[data-pstyle^=s-]'), quote: one('[data-pstyle=quote]'), cap: one('[data-cap-kind]'), h: [...b.querySelectorAll('h1,h2')].map((x) => x.textContent), refs: [...b.querySelectorAll('[data-xref]')].map((x) => [x.dataset.show, x.textContent, b.querySelector(`[data-anchor="${x.dataset.target}"], [data-id="${x.dataset.target}"], [id="${x.dataset.target}"]`)?.textContent]), tocs: [...b.querySelectorAll('nav')].map((x) => [x.dataset.of ?? 'headings', x.dataset.pages]), box: one('[data-box]'), ol: one('ol'), ul: one('ul'), ix: one('[data-index-entry]'), notes: [...b.querySelectorAll('sup[data-footnote]')].map((x) => [x.dataset.text, x.dataset.kind ?? 'foot']), quiet: one('[data-no-lines]')?.text?.slice(0, 7), contents: b.textContent.includes('Contents') }; }, html);
  console.log(JSON.stringify({ read, layout, lost }, null, 1));
  assert.equal(read.title.text, 'Town life'); assert.equal(read.sub.text, 'A reading'); assert.equal(read.own.text, 'Say it like this'); assert.equal(read.quote.text, '“Quite.”'); assert.deepEqual([read.cap['data-cap-kind'], read.cap.text], ['Table', 'Prices']);
  assert.deepEqual(read.h, ['At the market', 'After']); assert.equal(layout.headNumbers, 'legal');
  assert.deepEqual(read.refs, [['num', 'Table 1', 'Prices'], ['text', 'At the market', 'At the market'], ['page', '2', 'After'], ['num', '2.1', 'two one'], ['num', '1', '']]);
  assert.deepEqual(read.tocs, [['headings', 'true'], ['Table', 'true'], ['index', 'true']]); assert.equal(read.contents, false);
  assert.equal(JSON.parse(read.box['data-box']).fill, '#fbf1c9'); assert.equal(read.ol['data-scheme'], 'legal'); assert.equal(read.ul['data-bullet'], 'tick'); assert.deepEqual([read.ix['data-term'], read.ix['data-sub']], ['stallholder', 'weekly']); assert.deepEqual(read.notes, [['A foot', 'foot'], ['An end', 'end']]); assert.equal(read.quiet, 'Markets');
  assert.deepEqual([layout.watermark, layout.pageBorder, layout.lineNumbers, layout.hyphenate, layout.language], [{ text: 'Draft' }, { line: 'dashed', pt: 1.5, color: '#2f5fa8' }, { every: 5, each: 'doc' }, true, 'tr']);
  const own = Object.entries(layout.styles).find(([k]) => k.startsWith('s-'))[1]; assert.deepEqual([own.name, own.italic, own.left, own.color], ['Say it', true, 40, '#3f7d54']); assert.equal(layout.styles.title.color, '#2f5fa8');
  assert.deepEqual(lost, []);
  console.log('To Word and back: pass');
});
