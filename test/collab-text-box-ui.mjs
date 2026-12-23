// Borders and shading in a Collab document, in a real browser: the pane, neighbours in one box, a box across two pages,
// Viewing, print and Word. Run: node test/collab-text-box-ui.mjs
import assert from 'node:assert/strict';
import { withDocument, until, P, H, LONG } from './collab-text-kit.mjs';

await withDocument(async ({ d, editor, text, set, at, menu, shot, print, word, css }) => {
  await set([H(2, 'Remember'), P('We use the present perfect for news.'), P('We use the past simple with a finished time.'), P(LONG), P('A line under this one.'), P(LONG.repeat(14)), P(LONG.repeat(9), { keepLines: false }), P('The end.')]);
  await menu('View', 'Page layout', 'Pages'); await d.locator('.pg-paper').waitFor();
  const choose = async (label, name) => { await text.getByLabel(label, { exact: true }).click(); await d.getByRole('option', { name, exact: true }).click(); };
  const box = (words) => d.evaluate((w) => { const p = [...document.querySelectorAll('.cd-host p')].find((x) => x.textContent.startsWith(w)), c = getComputedStyle(p), r = p.getBoundingClientRect(); return { t: c.borderTopStyle, b: c.borderBottomStyle, l: c.borderLeftStyle, bg: c.backgroundColor, top: r.top, bottom: r.bottom, left: r.left }; }, words);
  const section = text.getByRole('region', { name: 'Borders and shading' });

  // 1. A box round two paragraphs is one box, and there is nothing between them.
  await editor((e) => { let from = 0, to = 0; e.state.doc.forEach((n, off, i) => { if (i === 1) from = off + 1; if (i === 2) to = off + n.nodeSize - 1; }); e.chain().setTextSelection({ from, to }).focus().run(); });
  await choose('Line', 'Solid'); await section.getByRole('radio', { name: 'Blue', exact: true }).first().click(); await choose('Thickness', '1.5 pt'); await section.getByRole('radio', { name: 'Blue', exact: true }).last().click();
  await until(async () => { const [a, b] = [await box('We use the present'), await box('We use the past')]; return (a.t === 'solid' && a.b === 'none' && b.t === 'none' && b.b === 'solid' && Math.abs(a.bottom - b.top) < 0.6 && a.bg === 'rgb(223, 232, 245)') || { a, b }; }, 'one box');
  assert.equal(await css('.cd-host p[data-box]', 'borderLeftColor'), 'rgb(47, 95, 168)');
  // One step of Undo takes back the shading only.
  await editor((e) => e.commands.undo()); await until(async () => { const a = await box('We use the present'); return (a.bg === 'rgba(0, 0, 0, 0)' && a.l === 'solid') || a; }, 'undo'); await editor((e) => e.commands.redo());

  // 2. One side only.
  await at('A line under'); await section.getByRole('radio', { name: 'Bottom side', exact: true }).click(); await choose('Line', 'Double');
  await until(async () => { const a = await box('A line under'); return (a.b === 'double' && a.t === 'none' && a.l === 'none') || a; }, 'a line under');
  await shot('box-pane');

  // 3. A box that goes on to the next page is open between them, and no colour falls on the desk.
  await editor((e) => { let pos = 0; e.state.doc.forEach((n, off) => { if (n.attrs.keepLines === false) pos = off + 5; }); e.chain().setTextSelection(pos).focus().run(); });
  await section.getByRole('radio', { name: 'All sides', exact: true }).click(); await choose('Line', 'Solid'); await section.getByRole('radio', { name: 'Yellow', exact: true }).click();
  await d.locator('.cd-host .pg-split-box').waitFor();
  const gap = await d.evaluate(() => { const p = document.querySelector('.cd-host .pg-split-box'); p.scrollIntoView({ block: 'center' }); const b = [...document.querySelectorAll('.pg-break')].map((x) => x.getBoundingClientRect()).find((r) => { const q = p.getBoundingClientRect(); return r.top > q.top && r.top < q.bottom; }); return b && { over: document.elementsFromPoint(b.left + 200, b.top + 12).includes(p) }; });
  assert.deepEqual(gap, { over: false }, 'the box is not between the pages');
  await shot('box-pages');

  // 4. The same for someone reading, on paper and in Word.
  const parts = (sel, page = d) => page.evaluate((s) => [...document.querySelectorAll(s)].slice(0, 3).map((p) => { const c = getComputedStyle(p); return [c.borderTopStyle, c.borderBottomStyle, c.backgroundColor].join(); }), sel);
  const want = ['solid,none,rgb(223, 232, 245)', 'none,solid,rgb(223, 232, 245)'];
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Viewing/ }).click(); await d.locator('.cd-view p').first().waitFor();
  assert.deepEqual((await parts('.cd-view p')).slice(0, 2), want); await d.evaluate(() => window.scrollTo(0, 0)); await shot('box-viewing');
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Editing/ }).click(); await d.locator('.cd-host .ProseMirror').waitFor();
  const w = await print(); assert.deepEqual((await parts('p', w)).slice(0, 2), want); await shot('box-print', w); await w.close();
  const docx = await (await word()).file('word/document.xml').async('string');
  assert.match(docx, /<w:pBdr><w:top w:val="single" w:color="2f5fa8" w:sz="12" w:space="4"\/>/); assert.match(docx, /w:fill="dfe8f5"/); assert.match(docx, /<w:bottom w:val="double"/);

  // 5. Taking it away leaves the words as they were.
  await at('A line under'); await section.getByRole('button', { name: 'Remove borders and shading' }).click();
  await until(async () => (await box('A line under')).b === 'none', 'gone');
  console.log('Borders and shading: pass');
});
