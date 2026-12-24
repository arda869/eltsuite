// A watermark, a page border, line numbers and hyphens in a Collab document, in a real browser: Page setup, the Pages
// view, Viewing, print, columns, the PDF and the Word file. Run: node test/collab-text-page-ui.mjs
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { withDocument, until, P, H, LONG } from './collab-text-kit.mjs';

const SHOTS = process.env.SHOTS;
await withDocument(async ({ d, editor, set, at, menu, shot, print, word, pane }) => {
  await set([H(1, 'At the market'), P(LONG.repeat(5)), P('A short line.'), { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [P('In a table')] }] }] }, P('One line that is left out.'), ...Array.from({ length: 9 }, () => P(LONG.repeat(3)))]);
  await menu('View', 'Page layout', 'Pages'); await d.locator('.pg-paper').waitFor(); await d.waitForTimeout(500);
  const sheets = () => d.locator('.pg-sheet').count(), before = await sheets();
  assert.equal(await d.locator('.pg-extras, .pg-ln').count(), 0, 'an older page has nothing extra');
  const setup = d.getByRole('dialog', { name: 'Page setup' }), apply = async () => { await setup.getByRole('button', { name: 'Apply page setup' }).click(); await setup.waitFor({ state: 'detached' }); };
  const choose = async (label, option) => { await setup.getByLabel(label, { exact: true }).click(); await d.getByRole('option', { name: option, exact: true }).click(); };

  // 1. Words behind the text, and a border. The window keeps its size.
  await menu('File', 'Page setup…'); await setup.waitFor(); await d.waitForTimeout(600); const size = await setup.boundingBox();
  await setup.getByRole('tab', { name: /Watermark and border/ }).click();
  await setup.getByRole('radio', { name: 'Text' }).check(); await setup.getByRole('button', { name: 'Do not copy' }).click();
  await choose('Page border', 'Double line'); await setup.locator('.ps-mini svg text').last().waitFor(); await shot('page-setup-marks');
  assert.deepEqual(await setup.boundingBox(), size);
  await setup.getByRole('tab', { name: /Lines and language/ }).click();
  await choose('Line numbers', 'From 1 on each page'); await shot('page-setup-lines'); assert.deepEqual(await setup.boundingBox(), size);
  await apply();
  assert.equal(await d.locator('.pg-sheet .pg-extras text').count(), before); assert.equal(await d.locator('.pg-sheet .pg-extras').first().locator('rect').count(), 2); assert.equal(await sheets(), before, 'nothing moves');

  // 2. Every line has its number; a table has none, and a paragraph can be left out.
  const numbers = () => d.locator('.pg-ln').allTextContents(), restarts = (list) => list.filter((n) => n === '1').length;
  await until(async () => restarts(await numbers()) === before || (await numbers()).join(' '), 'from 1 on each page');
  const all = (await numbers()).length; await at('left out'); await pane.getByRole('checkbox', { name: 'Leave out of the line numbers' }).click();
  await until(async () => (await numbers()).length === all - 1 || numbers(), 'one fewer'); await d.evaluate(() => scrollTo(0, 0)); await shot('page-extras');
  const screen = await numbers();
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Viewing/ }).click(); await d.locator('.cd-view').waitFor();
  await until(async () => (await numbers()).join() === screen.join() || [(await numbers()).join(' '), screen.join(' ')], 'the same when reading');
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Editing/ }).click(); await d.locator('.cd-host .ProseMirror').waitFor();

  // 3. On paper: the same numbers, the watermark on every page, nothing off its page.
  let w = await print(); const paper = await w.evaluate(() => ({ marks: document.querySelectorAll('.pgx > .pg-extras text').length, pages: document.querySelectorAll('.pgx').length, n: [...document.querySelectorAll('.pg-ln')].map((x) => x.textContent), off: [...document.querySelectorAll('.pgx')].filter((p) => [...p.querySelectorAll('.pg-ln')].some((x) => { const a = x.getBoundingClientRect(), b = p.getBoundingClientRect(); return a.left < b.left || a.bottom > b.bottom; })).length }));
  assert.equal(paper.marks, paper.pages); assert.equal(paper.off, 0); assert.equal(restarts(paper.n), paper.pages);
  assert.equal(paper.n.length, screen.length, 'as many lines as on screen (a table is a little taller on paper, so a page may end sooner)'); await shot('page-print', w); if (SHOTS) await w.pdf({ path: SHOTS + '/page-print.pdf', preferCSSPageSize: true, printBackground: true }).catch(() => {}); await w.close();

  // 4. In the Word file, as Word keeps them.
  const zip = await word(), xml = await zip.file('word/document.xml').async('string'), heads = (await Promise.all(Object.keys(zip.files).filter((f) => /header\d+\.xml$/.test(f)).map((f) => zip.file(f).async('string')))).join('');
  assert.match(xml, /<w:lnNumType [^>]*w:countBy="1"/); assert.match(xml, /w:restart="newPage"/); assert.match(xml, /<w:pgBorders [^>]*w:offsetFrom="page"/); assert.match(xml, /w:top w:val="double"/); assert.match(xml, /suppressLineNumbers/); assert.match(heads, /PowerPlusWaterMarkObject\d+.*string="Do not copy"/);
  if (SHOTS) await writeFile(SHOTS + '/page.docx', await zip.generateAsync({ type: 'nodebuffer' }));

  // 5. In columns, through the document, every five lines.
  await menu('File', 'Page setup…'); await setup.getByRole('tab', { name: /Lines and language/ }).click(); await choose('Line numbers', 'Through the document'); await choose('Which line numbers show', 'Every 5 lines');
  await setup.getByRole('tab', { name: /Text, header/ }).click(); await choose('Document columns', '2'); await apply();
  await until(async () => (await numbers()).slice(0, 3).join() === '5,10,15' || numbers(), 'every five'); await shot('page-columns');
  // On screen too, a page fills its columns one after the other, and nothing stands between two pages.
  const seen = () => d.evaluate(() => {
    const paper = document.querySelector('.pg-paper').getBoundingClientRect(), sheets = [...document.querySelectorAll('.pg-sheet')].map((x) => x.getBoundingClientRect()), lines = [];
    for (const el of document.querySelectorAll('.cd-host .ProseMirror :is(p, h1)')) { const r = document.createRange(); r.selectNodeContents(el); for (const q of r.getClientRects()) if (q.width > 1 && q.height > 4) lines.push({ page: sheets.findIndex((x) => q.top >= x.top && q.bottom <= x.bottom), col: q.left > paper.left + paper.width / 2 ? 1 : 0, y: q.top }); }
    return { pages: sheets.length, lost: lines.filter((l) => l.page < 0).length, cols: sheets.map((_, i) => new Set(lines.filter((l) => l.page === i).map((l) => l.col)).size), back: lines.filter((l, i) => i && (l.page * 2 + l.col < lines[i - 1].page * 2 + lines[i - 1].col)).length };
  });
  let look = await seen(); assert.equal(look.lost, 0, 'no line between two pages'); assert.equal(look.back, 0, 'the columns are in reading order'); assert.ok(look.pages > 1 && look.cols.slice(0, -1).every((n) => n === 2), `each page but the last has two columns: ${look.cols}`);
  assert.equal(await d.evaluate(() => /pg-col/.test(JSON.stringify(document.querySelector('.cd-host .ProseMirror').editor.getJSON()))), false, 'the document itself doesn’t change');
  // A long list breaks between its items, and a section with columns of its own fills its pages the same way.
  const before2 = await editor((e) => e.getJSON().content), more = (n) => Array.from({ length: n }, () => P(LONG.repeat(3)));
  await d.evaluate(() => scrollTo(0, 900));
  await set([...more(6), { type: 'bulletList', content: Array.from({ length: 30 }, () => ({ type: 'listItem', content: [P(LONG)] })) }, { type: 'docSection', attrs: { columns: 3, newPage: false }, content: more(24) }]);
  await until(async () => (await seen()).lost === 0 || seen(), 'a list and a section in columns');
  await set(before2); await until(async () => (await seen()).lost === 0 || seen(), 'the first text again');
  w = await print(); const cols = await w.evaluate(() => ({ n: [...document.querySelectorAll('.pg-ln')].map((x) => Number(x.textContent)), lefts: new Set([...document.querySelectorAll('.pg-ln')].map((x) => Math.round(x.getBoundingClientRect().left / 50))).size }));
  assert.deepEqual(cols.n, cols.n.map((_, i) => (i + 1) * 5)); assert.equal(cols.lefts, 2); await shot('page-columns-print', w); await w.close();

  // 6. Pageless: the numbers go straight on; pages' own things wait. Undo takes the last change back.
  await menu('View', 'Page layout', 'Pageless'); await until(async () => (await d.locator('.pg-flow .pg-ln').count()) > 5 || 'none', 'numbers when pageless'); assert.equal(await d.locator('.pg-extras').count(), 0); await shot('page-pageless');
  await d.setViewportSize({ width: 390, height: 844 }); await d.waitForTimeout(700); assert.ok(await d.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scrolling on a phone'); await shot('page-phone');
  console.log('Watermark, border and line numbers: pass');
});
