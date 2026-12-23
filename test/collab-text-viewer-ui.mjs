// The text features for people who only read or comment: contents, captions, references, notes and page extras show,
// nothing can be changed, index marks stay out of sight. Also a turned section, a picture watermark, dark and a phone.
// Run: node test/collab-text-viewer-ui.mjs
import assert from 'node:assert/strict';
import { withDocument, until, H, LONG, P, T } from './collab-text-kit.mjs';

const xref = (target, show, last) => ({ type: 'crossRef', attrs: { target, show, last } });
await withDocument(async ({ d, set, menu, shot, print, ready }) => {
  await set([
    { type: 'toc', attrs: { pages: true } }, H(1, 'At the market', { anchor: 'h1' }), P([T('See '), xref('t1', 'num'), T(', '), xref('h2', 'page'), T(' and '), xref('gone', 'text', 'an old part'), T('.')]),
    P('Prices', { cap: 'Table', anchor: 't1', pstyle: 'caption', keepNext: true }), P([T('Stallholders'), { type: 'indexEntry', attrs: { term: 'stallholder' } }, T(' meet'), { type: 'footnote', attrs: { text: 'Every Friday', kind: 'end' } }, T('.')], { box: { t: { w: 1, c: '#a4473b', s: 'solid' }, fill: '#fbf1c9', pad: 6 } }),
    P(LONG.repeat(3)), { type: 'bulletList', attrs: { bullet: 'tick' }, content: ['one', 'two'].map((t) => ({ type: 'listItem', content: [P(t)] })) }, { type: 'docSection', attrs: { orientation: 'landscape', newPage: true, columns: 1 }, content: [H(2, 'A wide part', { anchor: 'h2' }), P(LONG.repeat(5))] }, P(LONG.repeat(2)), { type: 'toc', attrs: { of: 'index', pages: true } },
  ]);
  await menu('View', 'Page layout', 'Pages'); await d.locator('.pg-paper').waitFor();
  // A picture behind the text, chosen from the one picture window.
  const setup = d.getByRole('dialog', { name: 'Page setup' });
  await menu('File', 'Page setup…'); await setup.getByRole('tab', { name: /Watermark and border/ }).click(); await setup.getByRole('radio', { name: 'Picture' }).check(); await setup.getByRole('button', { name: 'Choose a picture' }).click();
  const pictures = d.getByRole('dialog', { name: 'Watermark picture' }); await pictures.getByRole('button', { name: /^Upload From/ }).or(pictures.getByRole('tab', { name: /^Upload/ })).first().click(); await pictures.locator('input[type=file]').setInputFiles('test/fixtures/import-shapes.jpg');
  await setup.getByRole('button', { name: 'Choose another picture' }).waitFor(); await pictures.waitFor({ state: 'detached' }); await shot('viewer-picture'); await setup.getByRole('tab', { name: /Lines and language/ }).click(); await setup.getByLabel('Line numbers', { exact: true }).click(); await d.getByRole('option', { name: 'Through the document', exact: true }).click();
  await setup.getByRole('button', { name: 'Apply page setup' }).click(); await setup.waitFor({ state: 'detached' });
  await until(async () => (await d.locator('.pg-sheet .pg-extras image').count()) === await d.locator('.pg-sheet').count() || d.locator('.pg-extras').count(), 'the picture is on every page'); await shot('viewer-editing');
  const w = await print(), paper = await w.evaluate(() => [...document.querySelectorAll('.pgx')].map((p) => { const s = p.querySelector(':scope > .pg-extras'), a = p.getBoundingClientRect(), b = s?.getBoundingClientRect(); return { wide: a.width > a.height, fits: !!b && Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2, pic: !!s?.querySelector('image') }; }));
  const lefts = await w.evaluate(() => [...document.querySelectorAll('.pgx')].map((p) => new Set([...p.querySelectorAll('.pg-ln')].map((x) => Math.round(x.getBoundingClientRect().left))).size)); assert.ok(lefts.every((n) => n === 1), 'one column of line numbers on a page, beside lists too: ' + lefts);
  await shot('viewer-print', w); assert.ok(paper.some((p) => p.wide) && paper.some((p) => !p.wide), JSON.stringify(paper)); assert.ok(paper.every((p) => p.fits && p.pic), JSON.stringify(paper)); await w.close();
  await d.waitForFunction(() => document.querySelector('.save-state')?.dataset.state === 'saved'); await d.waitForTimeout(1500);

  for (const role of ['view', 'comment']) {
    await d.evaluate((role) => { const id = location.pathname.split('/').at(-1), files = JSON.parse(localStorage.getItem('mockfs')), f = files['sharedDocs/' + id]; f.owner = 'another-teacher'; f.members = { teacher1: { role, name: 'Arda', kind: 'teacher' } }; f.memberIds = ['teacher1']; localStorage.setItem('mockfs', JSON.stringify(files)); }, role);
    await d.reload(); await d.locator('.cd-view, .cd-host .ProseMirror').first().waitFor(); if (!await d.locator('.cd-view').count()) await ready(); await d.waitForTimeout(1500);
    const seen = await d.evaluate(() => { const t = document.querySelector('.cd-view') ?? document.querySelector('.cd-host .ProseMirror'); const mark = t.querySelector('.doc-ix'); return { text: t.innerText, editable: document.querySelector('.cd-host .ProseMirror')?.editor?.isEditable ?? false, mark: mark ? mark.getBoundingClientRect().width : 0, wide: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    if (role === 'view') assert.equal(seen.editable, false); else {
      // Someone who comments can put the cursor in the text, to choose words, and nothing they press changes it.
      const now = () => d.evaluate(() => JSON.stringify(document.querySelector('.cd-host .ProseMirror').editor.getJSON())), was = await now();
      await d.locator('.cd-host li p').first().click(); await d.keyboard.press('Tab'); await d.keyboard.type('new words'); await d.keyboard.press('Backspace'); await d.keyboard.press('Enter');
      await d.locator('.cd-host .ProseMirror .doc-xref').first().click(); await d.waitForTimeout(300); assert.equal(await d.locator('.cd-panes').getByRole('button', { name: /Remove|Change what/ }).count(), 0, 'no settings for a reference'); await d.keyboard.press('Delete');
      assert.equal(await now(), was, 'a commenter changes nothing');
      await d.locator('.cd-host .doc-fn').click(); assert.equal(await d.locator('.doc-fn-pop textarea').inputValue(), 'Every Friday'); await d.locator('.cd-host .doc-fn').click();
    }
    assert.equal(seen.mark, 0, role + ': the index mark is not shown');
    for (const words of ['Table 1', 'Missing reference', ...(role === 'view' ? ['Every Friday'] : []), 'stallholder', 'A wide part']) assert.ok(seen.text.includes(words), `${role}: ${words} in ${seen.text.slice(0, 700)}`);
    assert.equal(await d.getByRole('group', { name: 'Text settings', exact: true }).count(), 0, role + ' has no settings');
    await shot('viewer-' + role);
  }
  await d.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await d.waitForTimeout(400); await shot('viewer-dark');
  await d.setViewportSize({ width: 390, height: 844 }); await d.waitForTimeout(700); assert.ok(await d.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no sideways scrolling on a phone'); await shot('viewer-phone');
  console.log('Reading the text features: pass');
});
