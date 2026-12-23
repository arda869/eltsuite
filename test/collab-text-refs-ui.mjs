// Captions, cross-references, notes, contents with page numbers and an index in a Collab document, in a real browser:
// writing them, Viewing, print, the PDF and Word. Run: node test/collab-text-refs-ui.mjs
import assert from 'node:assert/strict';
import { withDocument, until, P, H, T, LONG } from './collab-text-kit.mjs';

const cell = (t, type = 'tableCell') => ({ type, content: [P(t)] }), table = (a, b) => ({ type: 'table', content: [{ type: 'tableRow', content: [cell(a, 'tableHeader'), cell(b, 'tableHeader')] }, { type: 'tableRow', content: [cell('Tea'), cell('2')] }] });
await withDocument(async ({ d, editor, text, set, at, menu, shot, print, word }) => {
  await set([P('The contents go here.'), H(1, 'At the market'), P('See the prices below.'), table('Drink', 'Price'), P(LONG.repeat(6)), P(LONG.repeat(12)), P('Times are later.'), table('Day', 'Time'), P(LONG.repeat(10)), H(1, 'After the market'), P('The stallholders went home.')]);
  await menu('View', 'Page layout', 'Pages'); await d.locator('.pg-paper').waitFor();
  const caps = () => d.evaluate(() => [...document.querySelectorAll('.cd-host [data-cap-label]')].map((p) => p.getAttribute('data-cap-label') + p.textContent)), refs = () => d.locator('.cd-host .doc-xref').allTextContents();
  const caption = async (n, words) => { await d.locator('.cd-host table').nth(n).locator('td').first().click(); await menu('Insert', 'References', 'Caption'); await d.keyboard.type(words); };

  // 1. A caption goes above its table, and says which table it is.
  await caption(1, 'Opening times'); assert.deepEqual(await caps(), ['Table 1. Opening times']);
  assert.equal(await d.evaluate(() => document.querySelector('.cd-host [data-cap-label]').nextElementSibling.querySelector('th, table')?.textContent.slice(0, 3)), 'Day');

  // 2. A cross-reference to it, and it follows when a table comes before.
  await at('below.'); await menu('Insert', 'References', 'Cross-reference…');
  const dialog = d.getByRole('dialog', { name: 'Cross-reference' });
  await dialog.getByRole('radio', { name: 'Table 1. Opening times' }).click(); await dialog.getByText('It says “Table 1”').waitFor(); await shot('refs-dialog');
  await dialog.getByRole('button', { name: 'Add cross-reference' }).click(); await dialog.waitFor({ state: 'detached' });
  await until(async () => (await refs()).join() === 'Table 1' || refs(), 'the reference');
  await caption(0, 'Prices'); await until(async () => (await refs()).join() === 'Table 2' || refs(), 'it follows');
  assert.deepEqual(await caps(), ['Table 1. Prices', 'Table 2. Opening times']);
  await d.locator('.cd-host .doc-xref').click(); await text.waitFor({ state: 'detached' }).catch(() => {});
  const pane = d.locator('.cd-panes > .task-side'); await pane.getByRole('region', { name: 'Cross-reference' }).waitFor();
  await pane.getByLabel('Show', { exact: true }).click(); await d.getByRole('option', { name: 'Page number', exact: true }).click();
  await until(async () => (await refs()).join() === '2' || refs(), 'its page'); await shot('refs-pane');

  // 3. An endnote and a footnote, numbered apart, and the endnote after the text.
  await at('went home', 9); await d.keyboard.press('ArrowRight'); await menu('Insert', 'Endnote'); await d.getByRole('textbox', { name: 'Endnote text' }).fill('From a talk with stallholders.'); await d.keyboard.press('Control+Enter');
  await at('See the', 3); await d.keyboard.press('ArrowRight'); await menu('Insert', 'Footnote'); await d.getByRole('textbox', { name: 'Footnote text' }).fill('In euros.'); await d.keyboard.press('Control+Enter');
  await until(async () => (await d.locator('.doc-ends').innerText().catch(() => '')).replace(/\s+/g, ' ') === 'Endnotes i From a talk with stallholders.' || d.locator('.doc-ends').innerText(), 'endnotes');

  // 4. Contents and a list of tables with page numbers, and an index.
  await at('The contents'); await menu('Insert', 'Table of contents');
  const toc = d.locator('.cd-host nav.doc-toc').first(); await until(async () => { const t = (await toc.innerText()).replace(/\s+/g, ' '); return /At the market.* 1 After the market.* 3/.test(t) || t; }, 'contents with pages');
  await at('stallholders went'); await menu('Insert', 'References', 'Index entry'); await pane.getByRole('region', { name: 'Index entry' }).waitFor(); assert.equal(await pane.getByLabel('Word in the index').inputValue(), 'stallholders');
  await at('The stallholders'); await menu('Insert', 'References', 'Index');
  const index = d.locator('.cd-host nav.doc-toc[aria-label=Index]'); await until(async () => { const t = (await index.innerText()).replace(/\s+/g, ' '); return /stallholders (page )?3/.test(t) || t; }, 'the index');
  await index.scrollIntoViewIfNeeded(); await shot('refs-index');

  // 5. Someone reading: the same words, that go where they point, and no index marks.
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Viewing/ }).click();
  const view = d.locator('.cd-view'); await view.locator('nav.doc-toc').first().waitFor();
  await until(async () => (await view.locator('.doc-xref').allTextContents()).join() === '2' || view.locator('.doc-xref').allTextContents(), 'the page, read');
  assert.equal(await view.locator('.doc-ix').count(), 0); assert.equal(await view.locator('.doc-ends li').count(), 1);
  await view.getByRole('button', { name: 'Footnote 1' }).click(); await view.getByText('In euros.').waitFor(); await d.evaluate(() => scrollTo(0, 0)); await shot('refs-viewing'); await d.keyboard.press('Escape');
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Editing/ }).click(); await d.locator('.cd-host .ProseMirror').waitFor();

  // 6. On paper the numbers are the pages they print on.
  const w = await print(), paper = await w.evaluate(() => { const pages = [...document.querySelectorAll('.pgx')], shown = (t) => pages.findIndex((p) => { const box = p.getBoundingClientRect(); return [...p.querySelectorAll('h1, [data-cap-kind]')].some((x) => { const r = x.getBoundingClientRect(); return x.textContent.includes(t) && r.top >= box.top + 40 && r.bottom <= box.bottom - 40; }); }) + 1; return { pages: pages.length, holes: [...new Set([...document.querySelectorAll('.pg-no')].map((x) => x.parentElement.textContent))], after: shown('After the market'), times: shown('Opening times') }; });
  assert.ok(paper.pages >= 3, JSON.stringify(paper)); assert.ok(paper.holes.includes('After the market' + paper.after), JSON.stringify(paper)); assert.ok(paper.holes.some((h) => h.includes(`${paper.times}`) && h.includes('the prices')), JSON.stringify(paper));
  await shot('refs-print', w); await w.close();
  const zip = await word(), docx = await zip.file('word/document.xml').async('string');
  const xml = docx.replace(/&quot;/g, '"');
  for (const re of [/SEQ Table/, new RegExp(`PAGEREF _Ref\\w+ \\\\h "><w:r><w:t[^>]*>${paper.times}<`), /TOC \\o "1-3" \\h \\z \\u/, /XE "stallholders"/, /INDEX/]) assert.ok(re.test(xml), `in the Word file: ${re}`);
  const [, ref] = /PAGEREF (_Ref\w+)/.exec(docx); assert.ok(docx.includes(`w:name="${ref}"`), 'the place it points to is in the file');

  // 7. Its target deleted, it says so; Undo brings it back.
  await editor((e) => { let from = -1, to = -1; e.state.doc.descendants((n, p) => { if (n.textContent === 'Opening times' && n.type.name === 'paragraph') { from = p; to = p + n.nodeSize; } }); e.view.dispatch(e.state.tr.delete(from, to)); });
  await until(async () => (await refs()).join() === 'Missing reference' || refs(), 'gone'); await d.locator('.cd-host .doc-xref').click(); await pane.getByText('“Table 1” is no longer in the document').waitFor(); await shot('refs-missing');
  await editor((e) => e.commands.undo()); await until(async () => (await refs()).join() === '2' || refs(), 'back');
  console.log('References, notes and index: pass');
});
