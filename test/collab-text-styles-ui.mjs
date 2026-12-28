// Paragraph styles in a Collab document, in a real browser: Title to Heading 6, the teacher's own, changing one for
// every paragraph, Undo, deleting one, Viewing, print and Word. Run: node test/collab-text-styles-ui.mjs
import assert from 'node:assert/strict';
import { withDocument, until, P, H, T, LONG } from './collab-text-kit.mjs';

await withDocument(async ({ d, editor, text, set, at, css, menu, shot, print, word }) => {
  await set([P('Market day'), P('A reading lesson for B1'), H(1, 'Before you read'), P(LONG), H(2, 'New words'), P('stall: a table where things are sold'), P('bargain: something you buy cheaply'), H(3, 'Practice'), P(LONG), P('Quotation from a stallholder')]);
  // 0. A document that never had a font saved is in one font everywhere: the font box, the page as it opens, and print.
  const look = (page, root) => page.evaluate((r) => Object.fromEntries(['h1', 'h2', 'h3', 'p'].map((t) => { const s = getComputedStyle([...document.querySelectorAll(r + ' ' + t)].find((e) => !e.matches('.doc-title'))); return [t, [s.fontFamily.split(',')[0].replace(/["']/g, ''), s.fontWeight].join(' ')]; })), root);
  const onPage = await look(d, '.cd-host .ProseMirror'); assert.match(onPage.p, /^Fraunces/);
  await text.getByRole('combobox', { name: 'Font', exact: true }).or(text.getByRole('button', { name: /^Font\b/ })).filter({ hasText: 'Fraunces' }).first().waitFor();
  const flat = await print(); assert.deepEqual(await look(flat, 'body'), onPage, 'print has the page’s font, and headings as heavy as on the page'); await flat.close();
  await menu('View', 'Page layout', 'Pages'); await d.locator('.pg-paper').waitFor();
  const radio = (name) => text.getByRole('radio', { name, exact: true }), key = () => editor((e) => { const n = e.state.selection.$from.parent; return [n.type.name, n.attrs.level ?? null, n.attrs.pstyle]; });

  // 1. The short list, the rest behind “More styles”, and the style of the text always in sight.
  await at('Market day'); await radio('Title').click();
  assert.deepEqual(await key(), ['paragraph', null, 'title']);
  assert.equal(await radio('Subtitle').count(), 0);
  await text.getByRole('button', { name: 'More styles' }).click();
  await at('A reading'); await radio('Subtitle').click();
  await at('Quotation'); await radio('Quote').click();
  await at('Practice'); await radio('Heading 5').click(); assert.deepEqual(await key(), ['heading', 5, null]);
  await radio('Heading 3').click();
  await shot('styles-pane-all');
  await text.getByRole('button', { name: 'Fewer styles' }).click();
  await at('Quotation'); await until(async () => (await radio('Quote').count()) === 1, 'the current style shows');
  const [title, body] = [parseFloat(await css('.cd-host p[data-pstyle=title]', 'fontSize')), parseFloat(await css('.cd-host .ProseMirror > p:last-child', 'fontSize'))];
  assert.ok(Math.abs(title / body - 2.4) < 0.05, `a title is large: ${title} ${body}`);
  // After a title comes ordinary writing. (The wait: changes made within half a second are one step to undo.)
  await d.waitForTimeout(700);
  await editor((e) => { e.chain().setTextSelection(1 + 'Market day'.length).focus().run(); }); await d.keyboard.press('Enter'); await d.keyboard.type('x');
  assert.deepEqual(await key(), ['paragraph', null, null]);
  await d.keyboard.press('Control+z'); await editor((e) => { if (e.state.doc.child(1).textContent !== 'A reading lesson for B1') e.commands.undo(); });

  // 2. A style of the teacher's own, made from a paragraph and used on another.
  await at('stall:', 5); await d.keyboard.press('Control+b'); await at('stall:');
  await text.getByRole('button', { name: 'Make a new style…' }).click();
  const box = d.getByRole('dialog').last(); await box.getByRole('textbox').fill('Title');
  await box.getByText('This document already has a style with that name').waitFor().catch(async () => { await box.getByRole('button', { name: 'Make style' }).click(); await box.getByText('This document already has a style with that name').waitFor(); });
  await box.getByRole('textbox').fill('New word'); await box.getByRole('button', { name: 'Make style' }).click();
  await radio('New word').waitFor(); await until(async () => (await radio('New word').getAttribute('aria-checked')) === 'true', 'the paragraph has it');
  await at('bargain:'); await menu('Format', 'Paragraph styles', 'New word');
  const own = await editor((e) => { const l = []; e.state.doc.descendants((n) => { if (n.attrs.pstyle?.startsWith('s-')) l.push(n.textContent.slice(0, 5)); }); return l; });
  assert.deepEqual(own, ['stall', 'barga']);

  // 3. Changing it changes both, by one step to undo.
  await text.getByRole('button', { name: 'Change New word' }).click();
  const left = await d.locator('.cd-host p[data-pstyle^=s-]').first().boundingBox();
  await text.getByLabel('Style size, in points').fill('16'); await text.getByRole('group', { name: 'Style of the words' }).getByRole('button', { name: 'Italic' }).click();
  await text.getByRole('radiogroup', { name: 'Colour', exact: true }).getByRole('radio', { name: 'Blue', exact: true }).click();
  const looks = () => d.evaluate(() => [...document.querySelectorAll('.cd-host p[data-pstyle^=s-]')].map((p) => { const c = getComputedStyle(p); return [Math.round(parseFloat(c.fontSize) * 0.75), c.fontStyle, c.color].join(); }));
  await until(async () => { const l = await looks(); return l.length === 2 && l[0] === '16,italic,rgb(47, 95, 168)' && l[1] === l[0] || l; }, 'both changed');
  assert.ok(left); await shot('styles-change');
  await editor((e) => e.commands.focus()); await d.waitForTimeout(800); await d.keyboard.press('Control+z');
  await until(async () => { const l = await looks(); return l[0].startsWith('16,italic') && !l[0].includes('47, 95') || l; }, 'one undo takes back the colour only');
  await d.keyboard.press('Control+y'); await until(async () => (await looks())[1].includes('47, 95') || (await looks()), 'and redo');
  await text.getByRole('button', { name: 'Back to the styles' }).click();

  // 4. Update to match: a heading changed by hand becomes the look of every heading of its kind, and Viewing shows it.
  await at('New words', 9); await editor((e) => e.chain().setMark('textColor', { color: 'red' }).setTextAlign('center').run());
  await text.getByRole('button', { name: 'Update Heading 2 to match' }).click(); await d.getByRole('button', { name: 'Got it' }).click();
  assert.deepEqual(await editor((e) => { let h; e.state.doc.descendants((n) => { if (n.type.name === 'heading' && n.attrs.level === 2) h = n; }); return [h.attrs.textAlign ?? null, h.firstChild.marks.length]; }), [null, 0], 'the style leads now');
  assert.deepEqual([await css('.cd-host h2', 'color'), await css('.cd-host h2', 'textAlign')], ['rgb(164, 71, 59)', 'center']);
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Viewing/ }).click();
  await d.locator('.cd-view h3[data-level="2"]').waitFor();
  assert.deepEqual([await css('.cd-view h3[data-level="2"]', 'color'), Math.round(parseFloat(await css('.cd-view p[data-pstyle=title]', 'fontSize')))], ['rgb(164, 71, 59)', Math.round(title)]);
  await shot('styles-viewing');
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Editing/ }).click();
  await d.locator('.cd-host .ProseMirror').waitFor();

  // 5. On paper and in Word as on the page.
  const w = await print();
  assert.deepEqual(await w.evaluate(() => { const c = (s) => getComputedStyle(document.querySelector(s)); return [c('p[data-pstyle^=s-]').fontStyle, c('h2').color, Math.round(parseFloat(c('p[data-pstyle=title]').fontSize) / parseFloat(c('body').fontSize) * 10)]; }), ['italic', 'rgb(164, 71, 59)', 24]);
  await w.close();
  const zip = await word(), styles = await zip.file('word/styles.xml').async('string'), docx = await zip.file('word/document.xml').async('string');
  assert.match(styles, /w:styleId="Title"/); assert.match(styles, /w:name w:val="New word"/); assert.match(docx, /<w:pStyle w:val="Title"\/>/); assert.match(docx, /<w:pStyle w:val="Owns/);

  // 6. Deleting one says what happens to its text; the text stays as Normal text, and Undo brings the style back.
  await at('stall:'); await text.getByRole('button', { name: 'Change New word' }).click(); await text.getByRole('button', { name: 'Delete style…' }).click();
  await d.getByText('Text that uses it stays, but its style changes to Normal text. You can undo this.').waitFor(); await shot('styles-delete'); await d.getByRole('button', { name: 'Delete style', exact: true }).click();
  await until(async () => (await radio('Normal text').getAttribute('aria-checked').catch(() => '')) === 'true', 'Normal text');
  assert.equal(await css('.cd-host p[data-pstyle^=s-]', 'fontStyle'), 'normal');
  await d.waitForTimeout(800); await editor((e) => e.commands.focus()); await d.keyboard.press('Control+z');
  await radio('New word').waitFor();
  console.log('Paragraph styles: pass');
});
