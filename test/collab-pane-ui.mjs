// The pane at the right of a Collab document, in a real browser with Firebase simulated (test/mock): how the text
// looks (also where a selection has several looks), a tab for the item clicked, the comments, folding it away and
// what is remembered, the version history, viewing and commenting, and a narrow window, which has none.
// Run: node test/collab-pane-ui.mjs (COLLAB_PANE_PORT to change the port, SHOTS=<folder> for pictures at 2x).
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const port = process.env.COLLAB_PANE_PORT || '5357', base = 'http://127.0.0.1:' + port, SHOTS = process.env.SHOTS;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
const until = async (f, what) => { let got; for (let i = 0; i < 100; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }), errors = [];
  const d = await ctx.newPage();
  d.setDefaultTimeout(30000); d.setDefaultNavigationTimeout(180000); d.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await d.waitForTimeout(500); await d.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  const menuPick = async (top, ...path) => {
    await d.getByRole('menuitem', { name: top, exact: true }).click();
    for (const [i, name] of path.entries()) {
      const menu = d.locator('.document-menu-popup').last();
      await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemradio', { name, exact: true })).or(menu.getByRole('menuitemcheckbox', { name, exact: true })).click();
      if (i < path.length - 1) await d.locator('.document-submenu').nth(i).waitFor();
    }
  };
  await d.goto(base + '/dev.html?seed&as=teacher');
  await d.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  await d.waitForTimeout(500);
  await d.goto(base + '/archive').catch(() => d.goto(base + '/archive'));
  await d.locator('text=+ New').first().click({ timeout: 120000 });
  await d.click('[role=menuitem]:has-text("Collab document")');
  await d.waitForURL(/\/doc\//);
  const ready = () => d.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor, null, { timeout: 120000 });
  await ready(); await d.waitForLoadState('networkidle').catch(() => {}); await d.reload(); await ready();
  await d.locator('.ProseMirror').click(); await d.waitForTimeout(1200);
  await d.evaluate(() => {
    const T = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((m) => (typeof m === 'string' ? { type: m } : m)) } : {}) }), P = (...c) => ({ type: 'paragraph', content: c });
    const L = 'Markets are places where people meet as well as shop. In many towns the weekly market is the busiest day of all, and stallholders know their regular customers by name. ';
    document.querySelector('.ProseMirror').editor.commands.setContent({ type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [T('Before you read')] },
      P(T('Look at the title. '), T('What do you expect to read about?', 'bold'), T(' Tell a partner.')),
      ...Array.from({ length: 22 }, () => P(T(L.repeat(3)))),
    ] });
  });
  const pane = d.locator('.cd-panes > .task-side'), tab = (name) => pane.getByRole('tab', { name, exact: true }), text = pane.getByRole('group', { name: 'Text settings', exact: true });
  const editor = (f, arg) => d.evaluate(`(${f})(document.querySelector('.cd-host .ProseMirror').editor, ${JSON.stringify(arg ?? null)})`);
  const box = async (l) => { const b = await l.boundingBox(); return [b.x, b.y, b.width, b.height].map((n) => Math.round(n)).join(); };
  const para = (n) => d.locator('.cd-host .ProseMirror > p').nth(n), style = (name) => text.getByRole('radio', { name, exact: true });
  const size = text.getByRole('textbox', { name: 'Font size', exact: true });

  // 1. It is there, 300 px wide, on the Text tab, and the page is in the middle of what is left.
  await menuPick('View', 'Page layout', 'Pages');
  await d.locator('.pg-paper').waitFor(); await d.waitForTimeout(600);
  await pane.waitFor();
  assert.equal(Math.round((await pane.boundingBox()).width), 300);
  assert.equal(await tab('Text').getAttribute('aria-selected'), 'true');
  const centred = async (right) => { const p = await d.locator('.pg-paper').boundingBox(), s = await d.locator('.cd-page').boundingBox(); return (Math.abs(p.x + p.width / 2 - (s.x + s.width / 2)) < 12 && p.x + p.width <= right + 1) || JSON.stringify([p, s, right]); };
  await until(async () => centred((await pane.boundingBox()).x), 'the page is centred beside the pane');
  const rulerAt = await d.locator('.pg-ruler').boundingBox(), zoomAt = await d.locator('.pg-zoom').boundingBox();
  assert.ok(rulerAt.x + rulerAt.width <= 1140 && zoomAt.x + zoomAt.width <= 1140, 'the ruler and the zoom are beside it too');

  // 2. It shows what the cursor is in, and changes it. Nothing on the page moves on a click.
  await para(1).click({ position: { x: 60, y: 8 } });
  await until(async () => (await style('Normal text').getAttribute('aria-checked')) === 'true', 'body text');
  assert.equal(await size.inputValue(), '10.5');
  await shot('pane-text');
  const still = await box(para(2));
  await d.locator('.cd-host .ProseMirror > h2').first().click(); await d.waitForTimeout(300);
  assert.equal(await box(para(2)), still, 'a click moves nothing');
  assert.equal(await style('Heading 2').getAttribute('aria-checked'), 'true');
  const big = Number(await size.inputValue());
  const real = await editor((e) => { const px = (s) => parseFloat(getComputedStyle(e.view.dom.querySelector(s)).fontSize); return (px('h2') / px('p')) * 10.5; });
  assert.ok(big > 12 && Math.abs(big - real) <= 0.5, `a heading shows its own size: ${big} for ${real}`);
  await shot('pane-heading');
  await para(1).click({ position: { x: 60, y: 8 } });
  await text.getByRole('radio', { name: 'Centre', exact: true }).click();
  await text.getByLabel('Space before, in points', { exact: true }).fill('18');
  await text.getByLabel('Indent left, in centimetres', { exact: true }).fill('2');
  const attrs = await editor((e) => e.state.doc.child(2).attrs);
  assert.deepEqual([attrs.textAlign, attrs.spaceBefore, attrs.indentPx], ['center', 18, 76]);
  await text.getByLabel('Space before, in points', { exact: true }).press('Escape');
  await until(() => editor((e) => e.view.hasFocus()), 'Escape goes back to the text');
  await text.getByRole('button', { name: 'Italic', exact: false }).click(); await d.keyboard.type('Now ');
  assert.ok(await editor((e) => /<em>Now /.test(e.getHTML())), 'the cursor stays in the text');
  await text.getByRole('checkbox', { name: 'Start on a new page', exact: true }).check();
  await until(async () => (await editor((e) => e.state.doc.child(2).attrs.breakBefore)) === true, 'page flow');
  await text.getByRole('checkbox', { name: 'Start on a new page', exact: true }).uncheck();

  // 3. A selection with several looks says so, and one change keeps the rest as it is.
  await editor((e) => { const at = []; e.state.doc.forEach((n, p) => at.push(p)); e.chain().setTextSelection({ from: at[0] + 1, to: at[3] + 40 }).run(); e.view.focus(); });
  await until(async () => (await text.getByRole('radiogroup', { name: 'Paragraph style', exact: true }).locator('[aria-checked=true]').count()) === 0, 'no one style');
  assert.equal(await size.inputValue(), ''); assert.equal(await size.getAttribute('placeholder'), '–');
  assert.equal(await text.getByLabel('Space before, in points', { exact: true }).getAttribute('placeholder'), 'Mixed');
  assert.ok(await text.getByRole('checkbox', { name: 'Keep with next', exact: true }).evaluate((x) => x.indeterminate));
  await editor((e) => { e.chain().setTextSelection({ from: e.state.doc.child(0).nodeSize + 1, to: e.state.doc.child(0).nodeSize + 12 }).setMark('fontStyle', { family: 'Arial', pt: null }).run(); const a = e.state.doc.child(0).nodeSize; e.commands.setTextSelection({ from: a + 1, to: a + 40 }); });
  await text.getByRole('button', { name: 'Increase font size', exact: true }).click();
  const fonts = await editor((e) => { const out = []; e.state.doc.child(1).descendants((n) => { if (n.isText) { const m = n.marks.find((x) => x.type.name === 'fontStyle'); out.push([m?.attrs.family ?? null, m?.attrs.pt ?? null]); } }); return out; });
  assert.deepEqual(fonts[0], ['Arial', 11]); assert.deepEqual(fonts[1], [null, 11]); assert.deepEqual(fonts.at(-1), [null, null]);
  assert.equal(await text.getByRole('button', { name: 'Font', exact: true }).innerText(), 'Mixed');

  // 4. A table opens its own tab, in the same width; the text's tab comes back with the text.
  await editor((e) => { const a = e.state.doc.child(0).nodeSize + e.state.doc.child(1).nodeSize; e.chain().focus().setTextSelection(a - 2).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); });
  const table = d.locator('.cd-host .ProseMirror table').first();
  await para(2).click({ position: { x: 60, y: 8 } });
  await until(async () => (await tab('Table').count()) === 0 && (await tab('Text').getAttribute('aria-selected')) === 'true', 'the text again');
  const flat = [await box(table), await box(para(3)), await box(pane)];
  await table.locator('td').first().click();
  await until(async () => (await tab('Table').getAttribute('aria-selected').catch(() => '')) === 'true', 'the table’s tab');
  await d.waitForTimeout(400);
  assert.deepEqual([await box(table), await box(para(3)), await box(pane)], flat, 'no change on the page, and the same pane');
  assert.equal(await d.locator('.el-win.el-sheet').count(), 0, 'nothing else stands at the right');
  await shot('pane-table');
  await tab('Text').click();
  assert.ok(await text.isVisible(), 'its words are styled on the Text tab');
  await tab('Text').press('ArrowRight');
  assert.equal(await tab('Table').getAttribute('aria-selected'), 'true', 'the arrow keys change tab');

  // 5. Folded away it stays away: a click does not open it, the table's small bar does.
  await d.locator('.cd-panes').getByRole('button', { name: 'Hide the side panel', exact: true }).click();
  await until(async () => !(await pane.isVisible()), 'folded away');
  await until(async () => centred(1440), 'the page is in the middle of the window’s room');
  await para(2).click({ position: { x: 60, y: 8 } });
  const wide = await box(table);
  await table.locator('td').first().click(); await d.waitForTimeout(500);
  assert.ok(!(await pane.isVisible()), 'a click opens nothing'); assert.equal(await box(table), wide, 'and moves nothing');
  await shot('pane-folded');
  await d.reload(); await ready(); await d.waitForTimeout(800);
  assert.ok(!(await pane.isVisible()), 'remembered on this device');
  await table.locator('td').first().click();
  await d.locator('.el-quick').getByRole('button', { name: 'Settings', exact: true }).click();
  await until(async () => (await tab('Table').getAttribute('aria-selected').catch(() => '')) === 'true', 'Settings opens it at the table');
  await menuPick('View', 'Show side panel'); await until(async () => !(await pane.isVisible()), 'the View menu folds it');
  await menuPick('View', 'Show side panel'); await until(async () => pane.isVisible(), 'and opens it');

  // The lines being read stay where they are when the page changes width.
  await para(14).scrollIntoViewIfNeeded();
  const line = para(14), was = (await line.boundingBox()).y;
  await d.locator('.cd-panes').getByRole('button', { name: 'Hide the side panel', exact: true }).click(); await d.waitForTimeout(700);
  const now = (await line.boundingBox()).y;
  assert.ok(now > 100 && now < 860 && Math.abs(now - was) < 260, `the place is kept: ${was} to ${now}`);
  await d.locator('.cd-panes').getByRole('button', { name: 'Show the side panel', exact: true }).click(); await d.waitForTimeout(700);
  assert.ok(Math.abs((await line.boundingBox()).y - was) < 24, 'and is the same with the pane back');

  // 6. A header has its tab too.
  await menuPick('Insert', 'Header and footer', 'Header');
  await until(async () => (await tab('Header').getAttribute('aria-selected').catch(() => '')) === 'true', 'the header’s tab');
  await d.getByRole('textbox', { name: 'Header', exact: true }).waitFor();
  await d.keyboard.type('Weekend market');
  await pane.getByRole('button', { name: 'Page number', exact: true }).click();
  await shot('pane-header');
  await tab('Text').click();
  await text.getByRole('radio', { name: 'Right', exact: true }).click();
  await until(async () => (await d.locator('.pg-hf-edit .ProseMirror').evaluate((el) => el.editor.getJSON().content[0].attrs.textAlign)) === 'right', 'the Text tab styles the header');
  await d.getByRole('textbox', { name: 'Header', exact: true }).click();
  await d.keyboard.press('Escape');
  await until(async () => (await tab('Header').count()) === 0, 'and goes with it');

  // 7. A comment is written and read on its words; the tab is the list of them, and a row leads to the words.
  await para(1).scrollIntoViewIfNeeded(); await para(1).click({ position: { x: 60, y: 8 } });
  await editor((e) => { const a = e.state.selection.$from.start(); e.commands.setTextSelection({ from: a + 5, to: a + 22 }); e.view.focus(); });
  await d.waitForTimeout(300);
  await menuPick('Insert', 'Comment');
  const talk = d.locator('.cx-pop');
  await talk.locator('textarea').fill('Could this be simpler?'); await talk.getByRole('button', { name: 'Send', exact: true }).click();
  await d.keyboard.press('Escape'); await tab('Comments (1)').click();
  await pane.locator('.cx-row', { hasText: 'Could this be simpler?' }).waitFor();
  await shot('pane-comments');
  await tab('Text').click();
  const before = await box(para(3));
  await d.locator('.cd-host .cm-mark').first().click();
  await talk.filter({ hasText: 'Could this be simpler?' }).waitFor(); assert.equal(await tab('Text').getAttribute('aria-selected'), 'true', 'clicking the words opens the comment there, and the pane stays as it was');
  assert.equal(await box(para(3)), before);
  await d.keyboard.press('Escape'); await until(async () => (await talk.count()) === 0, 'Esc closes it');
  const list = d.getByRole('button', { name: 'Comments and suggestions', exact: true });
  await list.click(); await pane.locator('.cx-row-go').click(); await talk.waitFor(); await d.keyboard.press('Escape');
  await list.click();
  assert.equal(await tab('Text').getAttribute('aria-selected'), 'true', 'the button puts them away');

  // 8. Version history takes the pane until it is closed.
  await menuPick('File', 'Version history…');
  const versions = d.getByRole('dialog', { name: 'Version history', exact: true });
  await versions.waitFor();
  assert.ok(await versions.evaluate((el) => !!el.closest('.cd-panes > .task-side')) && !(await tab('Text').isVisible()));
  assert.ok(await versions.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'it fits the pane');
  await shot('pane-versions');
  await versions.getByRole('button', { name: 'Close version history', exact: true }).click();
  assert.ok(await text.isVisible());

  // 9. In a smaller window, and with a page zoomed wider than its room scrolls all the way out from behind the pane.
  await d.setViewportSize({ width: 1180, height: 800 }); await d.waitForTimeout(400);
  assert.ok(await pane.isVisible());
  await until(async () => centred((await pane.boundingBox()).x), 'centred in a smaller window');

  // What opens from the toolbar and the menus lies over the pane and the tabs: every row and button of it can be pressed.
  const onTop = (popup) => popup.evaluate((el) => [...el.querySelectorAll('button, [role=menuitem], [role=menuitemradio]')].map((b) => b.getBoundingClientRect()).filter((r) => r.width && r.top >= 0 && r.bottom <= innerHeight).filter((r) => !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))).length);
  await d.locator('.cd-pagebar').getByRole('button', { name: 'Word count', exact: true }).click();
  const count = d.getByRole('dialog', { name: 'Word count' }).or(d.locator('.cd-wc')).first(); await count.waitFor();
  assert.ok(await count.evaluate((el) => { const r = el.getBoundingClientRect(); return [0.05, 0.5, 0.95].every((x) => el.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height / 2))); }), 'the word count is over the pane');
  await d.keyboard.press('Escape');
  await d.locator('.cd-pagebar').getByRole('button', { name: 'Emoji', exact: true }).click();
  const icons = d.getByRole('dialog', { name: 'Emoji' }); await icons.waitFor();
  assert.equal(await onTop(icons), 0, 'every icon can be pressed'); await d.keyboard.press('Escape');

  const zoomTo = async (name) => { await d.getByRole('button', { name: 'Zoom percentage', exact: true }).click(); await d.getByRole('option', { name, exact: true }).click(); };
  await zoomTo('150%');
  await d.waitForTimeout(400);
  await d.mouse.move(500, 500); await d.mouse.wheel(4000, 0); await d.waitForTimeout(400);
  const paper = await d.locator('.pg-paper').boundingBox(), left = (await pane.boundingBox()).x;
  assert.ok(paper.width > 1000 && paper.x + paper.width <= left + 1, `its right edge can be reached: ${paper.x + paper.width} of ${left}`);
  const bars = await Promise.all(['.dp-bar', '.cd-pagebar', '.dn'].map(async (x) => Math.round((await d.locator(x).boundingBox()).x)));
  assert.ok(bars[0] === 0 && bars[1] <= 12 && bars[2] < 60, 'the bars and the tabs stay: ' + bars);
  await shot('pane-zoomed');
  await d.mouse.wheel(-4000, 0);
  await zoomTo('Fill width');

  // 10. Dark.
  await d.setViewportSize({ width: 1440, height: 900 });
  await d.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await para(1).scrollIntoViewIfNeeded(); await para(1).click({ position: { x: 60, y: 8 } });
  await shot('pane-dark');
  const ink = await pane.evaluate((el) => { const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).reduce((a, b) => a + Number(b), 0); const l = el.querySelector('.el-label'); return lum(getComputedStyle(l).color) - lum(getComputedStyle(el).backgroundColor); });
  assert.ok(ink > 150, 'light words on a dark pane: ' + ink);
  await d.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  // 11. Viewing and commenting have no styling; the comments still open in the pane.
  const mode = async (to) => { await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: new RegExp('^' + to) }).first().click(); };
  await mode('Viewing');
  await until(async () => !(await pane.isVisible()), 'no pane while viewing');
  assert.equal(await text.count(), 0);
  await d.getByRole('button', { name: 'Comments and suggestions', exact: true }).click();
  await pane.getByText('Could this be simpler?').waitFor();
  assert.equal(await text.count(), 0);
  await d.locator('.cd-panes').getByRole('button', { name: 'Hide the side panel', exact: true }).click();
  await until(async () => !(await pane.isVisible()), 'folded again');
  await mode('Editing');
  await until(async () => text.isVisible(), 'and back');

  // 12. A narrow window has no pane: the comments and settings open over the page, as before.
  await d.setViewportSize({ width: 900, height: 800 });
  await until(async () => (await pane.count()) === 0, 'no docked pane');
  assert.equal(await d.locator('.panel-toggle').count(), 0);
  // The tabs start folded, so they cover no text, and a menu opens over them when they are out.
  const tabsAt = await d.locator('.dn').boundingBox(), textAt = await para(1).boundingBox();
  assert.ok(!tabsAt || tabsAt.x + tabsAt.width <= textAt.x, 'the tabs don’t cover the text');
  await menuPick('View', 'Show tabs and outline'); await d.locator('.dn').waitFor();
  await d.getByRole('menuitem', { name: 'File', exact: true }).click(); await d.locator('.document-menu-popup').last().waitFor();
  assert.equal(await onTop(d.locator('.document-menu-popup').last()), 0, 'every row of the menu can be pressed');
  await d.keyboard.press('Escape'); await menuPick('View', 'Show tabs and outline');
  await d.getByRole('button', { name: 'Comments and suggestions', exact: true }).click();
  await d.locator('.cd-main > .cd-side').getByText('Could this be simpler?').waitFor();

  assert.deepEqual(errors, []);
  console.log('PASS the pane at the right of a document: text, mixed selections, a tab for what is clicked, comments, versions, folding, viewing, dark and narrow');
} finally {
  await browser?.close();
  try { process.kill(-server.pid); } catch { /* already gone */ }
}
