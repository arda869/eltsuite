// Numbered lists with levels, bullets and numbered headings in a Collab document, in a real browser: the pane and menu,
// Tab and Shift+Tab, going on, the contents and outline, Viewing, print and Word. Run: node test/collab-text-numbering-ui.mjs
import assert from 'node:assert/strict';
import { withDocument, until, P, H, LONG } from './collab-text-kit.mjs';

await withDocument(async ({ d, editor, text, set, at, menu, shot, print, word }) => {
  const LI = (t, ...more) => ({ type: 'listItem', content: [P(t), ...more] }), OL = (attrs, ...content) => ({ type: 'orderedList', attrs, content });
  await set([H(1, 'Before you read'), P('Do these first.'), OL({}, LI('Look at the picture'), LI('Name three things'), LI('Say where you see them')), H(2, 'New words'), P(LONG), OL({}, LI('Match the words'), LI('Check with a partner')), H(1, 'While you read'), H(2, 'Reading for detail'), { type: 'bulletList', attrs: {}, content: [LI('pens'), LI('paper')] }, P('The end.')]);
  await menu('View', 'Page layout', 'Pages'); await d.locator('.pg-paper').waitFor();
  const nums = (sel) => d.evaluate((s) => [...document.querySelectorAll('.cd-host ' + s)].map((x) => x.getAttribute('data-num')), sel);
  const choose = async (label, name) => { await text.getByLabel(label, { exact: true }).click(); await d.getByRole('option', { name, exact: true }).click(); };

  // 1. An ordinary list keeps the browser's numbers; a scheme gives every level its own, and Tab moves an item.
  assert.deepEqual(await nums('li[data-num]'), []);
  await at('Name three'); await choose('Numbers', '1, 1.1, 1.1.1 (levels)');
  await until(async () => (await nums('li')).slice(0, 3).join() === '1.,2.,3.' || nums('li'), 'the scheme');
  await at('Name three'); await d.keyboard.press('Tab'); await until(async () => (await nums('li')).slice(0, 3).join() === '1.,1.1,2.' || nums('li'), 'Tab goes in');
  await at('Say where'); await d.keyboard.press('Tab'); await d.keyboard.press('Tab');
  await until(async () => (await nums('li')).slice(0, 3).join() === '1.,1.1,1.1.1' || nums('li'), 'and in again');
  await d.keyboard.press('Shift+Tab'); await until(async () => (await nums('li')).slice(0, 3).join() === '1.,1.1,1.2' || nums('li'), 'Shift+Tab comes out');
  // The first item can go no deeper: the cursor stays in the text.
  await at('Look at'); await d.keyboard.press('Tab'); assert.ok(await d.evaluate(() => document.activeElement.classList.contains('ProseMirror')));

  // 2. The second list goes on from the first, or starts again where the teacher says.
  await at('Match the'); await menu('Format', 'Bullets and numbering', 'Continue numbering');
  await until(async () => (await nums('li')).slice(3, 5).join() === '2.,3.' || nums('li'), 'going on');
  await text.getByRole('checkbox', { name: 'Continue from the previous list' }).click();
  await text.getByLabel('First number', { exact: true }).fill('7'); await d.keyboard.press('Enter');
  await until(async () => (await nums('li')).slice(3, 5).join() === '7.,8.' || nums('li'), 'start at 7');

  // 3. Bullets.
  await at('pens'); await text.getByRole('radio', { name: 'Tick', exact: true }).click();
  await until(async () => (await nums('ul li')).join() === '✓,✓' || nums('ul li'), 'ticks');
  await shot('numbering-lists');

  // 4. Numbered headings, in the page, the outline and the contents. Tab at the start of one changes its level.
  await at('Reading for'); await choose('Number the headings', '1, 1.1, 1.1.1');
  await until(async () => (await nums(':is(h1,h2,h3)')).join() === '1,1.1,2,2.1' || nums(':is(h1,h2,h3)'), 'headings');
  await at('Reading for'); await d.keyboard.press('Tab'); await until(async () => (await nums(':is(h1,h2,h3)')).join() === '1,1.1,2,2.1.1' || nums(':is(h1,h2,h3)'), 'Tab: a level down');
  await d.keyboard.press('Shift+Tab');
  await editor((e) => { e.chain().setTextSelection(1).focus().run(); }); await d.keyboard.press('Enter'); await editor((e) => { e.chain().setTextSelection(1).setParagraph().insertContent({ type: 'toc' }).run(); });
  await until(async () => { const l = await d.locator('.cd-host .doc-toc-num').allTextContents(); return l.join() === '1,1.1,2,2.1' || l; }, 'the contents');
  await until(async () => { const l = await d.locator('.dn-num').allTextContents(); return l.slice(0, 4).join() === '1,1.1,2,2.1' || l; }, 'the outline');
  await at('While you'); await text.getByRole('checkbox', { name: 'Number this heading' }).click();
  await until(async () => (await nums(':is(h1,h2,h3)')).join() === '1,1.1,,1.2' || nums(':is(h1,h2,h3)'), 'one left out');
  await text.getByRole('checkbox', { name: 'Number this heading' }).click();
  await text.getByLabel('Start again at', { exact: true }).fill('5'); await d.keyboard.press('Enter');
  await until(async () => (await nums(':is(h1,h2,h3)')).join() === '1,1.1,5,5.1' || nums(':is(h1,h2,h3)'), 'again at 5');
  await shot('numbering-headings');

  // 5. The same numbers for someone reading.
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Viewing/ }).click();
  await d.locator('.cd-view h3 .num').first().waitFor();
  assert.deepEqual(await d.locator('.cd-view .task-body :is(h2,h3,h4) > .num').allTextContents(), ['1', '1.1', '5', '5.1']);
  assert.deepEqual(await d.evaluate(() => [...document.querySelectorAll('.cd-view li:not(nav li)')].map((x) => x.getAttribute('data-num'))), ['1.', '1.1', '1.2', '7.', '8.', '✓', '✓']);
  await shot('numbering-viewing');
  await d.locator('.cd-mode button, .cd-mode select').first().click(); await d.getByRole('option', { name: /Editing/ }).click(); await d.locator('.cd-host .ProseMirror').waitFor();

  // 6. On paper, and as real numbers in Word.
  const w = await print();
  assert.deepEqual(await w.locator('li > .num').allTextContents(), ['1.', '1.1', '1.2', '7.', '8.', '✓', '✓']);
  assert.deepEqual(await w.locator(':is(h1,h2,h3) > .num').allTextContents(), ['1', '1.1', '5', '5.1']);
  await shot('numbering-print', w); await w.close();
  const zip = await word(), numbering = await zip.file('word/numbering.xml').async('string'), docx = await zip.file('word/document.xml').async('string');
  assert.match(numbering, /w:lvlText w:val="%1\.%2"/); assert.match(numbering, /w:lvlText w:val="✓"/); assert.match(numbering, /w:start w:val="7"/); assert.match(numbering, /w:start w:val="5"/);
  assert.match(docx, /<w:ilvl w:val="1"\/>/); assert.ok(!docx.includes('>1.1 <'), 'the numbers are Word’s, not typed');
  console.log('Numbering: pass');
});
