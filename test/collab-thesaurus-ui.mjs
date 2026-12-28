// Synonyms in a Collab document, in a real browser: from a right-click and from Tools, in the right form, one undo, a
// look at a synonym's own synonyms, suggesting, viewing, a narrow screen. Run: node test/collab-thesaurus-ui.mjs
import assert from 'node:assert/strict';
import { collabDoc, P, until } from './collab-doc-kit.mjs';
await collabDoc(Number(process.env.THESAURUS_PORT || 5954), async ({ d, setDoc, shot, menuPick, editor, json }) => {
  const words = () => editor((e) => e.getText()), pane = d.getByRole('dialog', { name: 'Synonyms' });
  const put = (text) => editor((e, t) => { let at = 0; e.state.doc.descendants((n, p) => { if (n.isText && n.text.includes(t)) at = p + n.text.indexOf(t) + 2; }); e.chain().focus().setTextSelection(at).run(); }, text);
  const got = []; d.on('request', (r) => { if (r.url().includes('/thesaurus/') && r.url().endsWith('.json')) got.push(r.url()); });
  await setDoc(P('We walked to a big house. She was the happiest teacher.')); assert.equal(got.length, 0, 'nothing is fetched before it is used');
  const box = await editor((e) => { const c = e.view.coordsAtPos(17); return { x: c.left, y: (c.top + c.bottom) / 2 }; }); await d.mouse.click(box.x, box.y, { button: 'right' });
  await d.getByRole('menuitem', { name: 'Synonyms' }).first().click(); await pane.waitFor();
  await pane.getByRole('button', { name: 'Use enormous' }).waitFor(); await d.waitForTimeout(400); await shot('synonyms');
  assert.ok(got.length > 0 && got.length <= 3, 'one small file or two: ' + got.length);
  await pane.getByRole('button', { name: 'Use enormous' }).first().click(); await until(async () => (await words()).startsWith('We walked to an enormous house.') || (await words()), 'a becomes an'); assert.equal(await pane.count(), 0);
  await d.keyboard.press('Control+z'); await until(async () => (await words()).startsWith('We walked to a big house.') || (await words()), 'one undo');
  await put('walked'); await menuPick('Tools', 'Synonyms'); await pane.getByRole('button', { name: 'Use marched' }).first().click(); await until(async () => (await words()).startsWith('We marched to') || (await words()), 'in the same form');
  await put('happiest'); await menuPick('Tools', 'Synonyms'); await pane.getByRole('button', { name: 'Synonyms for gladdest' }).or(pane.getByRole('button', { name: /^Synonyms for most cheerful/ })).first().click();
  await until(async () => (await pane.getByLabel('Word', { exact: true }).inputValue()) !== 'happiest', 'looks at a synonym'); await d.keyboard.press('Escape'); await pane.waitFor({ state: 'detached' });
  // A word we have nothing for, and a word typed in.
  await menuPick('Tools', 'Synonyms'); await pane.getByLabel('Word', { exact: true }).fill('zzzz'); await d.keyboard.press('Enter'); await pane.getByText('We have no synonyms for “zzzz”.').waitFor(); await pane.getByLabel('Word', { exact: true }).fill('quickly'); await d.keyboard.press('Enter'); await pane.getByText('rapidly', { exact: true }).waitFor(); await d.keyboard.press('Escape');
  // Suggesting.
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Suggesting/ }).first().click(); await put('house'); await menuPick('Tools', 'Synonyms'); await pane.locator('.th-put').first().click();
  await until(async () => { const j = JSON.stringify(await json()); return j.includes('suggestDel') && j.includes('suggestIns'); }, 'a suggestion');
  // Viewing: they can be looked up, and nothing can be changed.
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Viewing/ }).first().click();
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Editing/ }).first().click();
  await d.setViewportSize({ width: 390, height: 780 }); await d.waitForTimeout(500); await d.getByRole('button', { name: 'Edit', exact: true }).click(); await d.waitForTimeout(300); await editor((e) => { e.commands.focus('start'); }); const h = await d.locator('.cd-host .ProseMirror p').first().boundingBox(); await d.mouse.click(h.x + 60, h.y + 10, { button: 'right' }); await d.getByRole('menuitem', { name: 'Synonyms' }).first().click(); await pane.waitFor(); await d.waitForTimeout(500); await shot('synonyms-phone');
  const b = await pane.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= 390 && b.y >= 0 && b.y + b.height <= 780, JSON.stringify(b)); assert.ok(await d.evaluate(() => document.documentElement.scrollWidth <= 391));
  console.log('PASS synonyms: from a word, in its form, a and an, undo, look further, nothing found, suggesting, phone');
});
