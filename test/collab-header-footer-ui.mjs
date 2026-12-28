// Headers and footers in a Collab document, in a real browser with Firebase simulated (test/mock):
// double-click a page's margin and write there, fields, first and even pages, sections, a tall header
// that pushes the text down, two people at once, undo, who can write them, an older document, and
// that Print, the PDF and the Word file all carry them.
// Run: node test/collab-header-footer-ui.mjs (COLLAB_HF_PORT to change the port).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const port = process.env.COLLAB_HF_PORT || '5349', base = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
const words = async (bytes) => {
  const pdf = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise, out = [];
  for (let i = 1; i <= pdf.numPages; i++) out.push((await (await pdf.getPage(i)).getTextContent()).items.map((t) => t.str).join(' ').replace(/\s+/g, ' '));
  return out;
};
const menuPick = async (page, top, ...path) => {
  await page.getByRole('menuitem', { name: top, exact: true }).click();
  for (const [i, name] of path.entries()) {
    const menu = page.locator('.document-menu-popup').last();
    if (i < path.length - 1) { await menu.getByRole('menuitem', { name, exact: true }).click(); await page.locator('.document-submenu').nth(i).waitFor(); }
    else await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemradio', { name, exact: true })).click();
  }
};
const clean = (t) => t.replace(/[\s\u200b]+/g, ' ').trim();
const until = async (f, what) => { let got; for (let i = 0; i < 100; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const errors = [];
  const watch = (p) => { p.setDefaultTimeout(30000); p.setDefaultNavigationTimeout(180000); p.on('pageerror', (e) => errors.push(e.message)); return p; };
  const d = watch(await ctx.newPage());
  await d.goto(base + '/dev.html?seed&as=teacher');
  await d.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  await d.waitForTimeout(500); // dev.html may still be opening its own page
  await d.goto(base + '/archive').catch(() => d.goto(base + '/archive'));
  await d.locator('text=+ New').first().click({ timeout: 120000 });
  await d.click('[role=menuitem]:has-text("Collab document")');
  await d.waitForURL(/\/doc\//);
  await d.waitForFunction(() => document.querySelector('.ProseMirror')?.editor, null, { timeout: 120000 });
  // The dev server prepares packages as pages first ask for them and reloads the page when it has: let it finish.
  await d.waitForLoadState('networkidle').catch(() => {});
  await d.reload();
  await d.waitForFunction(() => document.querySelector('.ProseMirror')?.editor, null, { timeout: 120000 });
  await d.locator('.ProseMirror').click();
  await d.waitForTimeout(1500);
  await d.evaluate(() => { const L = 'Markets are places where people meet as well as shop. In many towns the weekly market is the busiest day of all. '; document.querySelector('.ProseMirror').editor.commands.setContent({ type: 'doc', content: Array.from({ length: 32 }, () => ({ type: 'paragraph', content: [{ type: 'text', text: L.repeat(4) }] })) }); });

  // The editor hears of the browser's own cursor moves a moment later; a person never types that fast.
  const toEnd = async () => { await d.keyboard.press('ControlOrMeta+End'); await d.waitForTimeout(150); };

  // 1. A pageless document: Header explains that it needs pages, and switches and opens in one step.
  await menuPick(d, 'View', 'Page layout', 'Pageless');
  await menuPick(d, 'Insert', 'Header and footer', 'Header');
  await d.getByText('Headers and footers need pages').waitFor();
  await d.getByRole('button', { name: 'Switch to pages', exact: true }).click();
  const header = d.getByRole('textbox', { name: 'Header', exact: true }), footer = d.getByRole('textbox', { name: 'Footer', exact: true });
  await header.waitFor();
  await d.keyboard.press('Escape');
  await until(async () => (await header.count()) === 0, 'Escape goes back to the text');
  assert.ok(await d.evaluate(() => document.activeElement === document.querySelector('.ProseMirror')), 'the text has the cursor again');

  // 2. One click in the margin does nothing; a double-click writes there, with the text dimmed.
  const zone = async (page, side) => { const z = d.locator('.pg-running').nth(page).locator('.pg-run-zone.' + side); await z.scrollIntoViewIfNeeded(); const b = await z.boundingBox(); return [b.x + b.width / 2, b.y + (side === 'top' ? b.height - 20 : 20)]; };
  const paragraph = async (n) => { const p = d.locator('.pg-text .ProseMirror > p').nth(n); await p.scrollIntoViewIfNeeded(); const b = await p.boundingBox(); return [b.x + 80, b.y + b.height / 2]; };
  const top = await zone(0, 'top');
  await d.mouse.click(...top); await d.waitForTimeout(700);
  assert.equal(await header.count(), 0, 'a single click opens nothing');
  await d.mouse.dblclick(...top);
  await header.waitFor();
  assert.equal(await d.locator('.pg-run-tag').innerText(), 'Header');
  await until(() => d.evaluate(() => Number(getComputedStyle(document.querySelector('.pg-text')).opacity) < 0.6), 'the text dims');
  assert.equal(await d.locator('.pg-run-quick button').count(), 2, 'two quick buttons beside the header');

  // 3. Left, centre and right by Tab, with the document's own toolbar, on every page as you type.
  await d.keyboard.type('Unit 4'); await d.keyboard.press('Tab');
  await d.locator('.cd-pagebar').getByRole('button', { name: /^Bold/ }).click();
  await d.keyboard.type('Weekend market'); await d.keyboard.press('Tab');
  await d.locator('.pg-run-quick').getByRole('button', { name: 'Options', exact: true }).click();
  const pane = d.getByLabel('Header and footer options', { exact: true });
  await pane.getByRole('button', { name: 'Author', exact: true }).click();
  const heads = () => d.locator('.pg-running-header').allInnerTexts().then((t) => t.map(clean)), feet = () => d.locator('.pg-running-footer').allInnerTexts().then((t) => t.map(clean));
  await until(async () => { const t = await heads(); return (t.length >= 3 && t.every((x) => /^Unit 4 ?Weekend market ?\S+$/.test(x))) || t; }, 'the header shows on every page as you write');
  const places = await d.locator('.pg-hf-edit .ProseMirror').evaluate((el) => { const box = el.getBoundingClientRect(), r = document.createRange(), b = el.querySelector('strong').getBoundingClientRect(), f = el.querySelector('.run-field').getBoundingClientRect(); void r; return { mid: Math.abs((b.left + b.right) / 2 - (box.left + box.right) / 2), end: Math.abs(f.right - box.right) }; });
  assert.ok(places.mid < 4 && places.end < 4, 'the middle is centred and the end is at the right edge: ' + JSON.stringify(places));
  // Undo works in the header and leaves the text alone.
  const body = await d.evaluate(() => document.querySelector('.pg-text .ProseMirror').editor.getText().length);
  await d.keyboard.press('ControlOrMeta+z');
  await until(async () => /Weekend market$/.test((await heads())[0]) || (await heads()), 'undo takes the last thing back');
  await d.keyboard.press('ControlOrMeta+Shift+z');
  await until(async () => !/Weekend market$/.test((await heads())[0]), 'and redo puts it again');
  assert.equal(await d.evaluate(() => document.querySelector('.pg-text .ProseMirror').editor.getText().length), body);

  // 4. The panel: the footer, page numbers and their style, the first page, odd and even pages.
  await pane.getByRole('button', { name: 'Go to the footer', exact: true }).click();
  await footer.waitFor();
  await pane.getByRole('button', { name: 'Page 1 of 4', exact: true }).click();
  const count = await d.locator('.pg-sheet').count();
  await until(async () => (await feet()).includes(`Page 2 of ${count}`), 'page numbers on each page');
  await pane.getByRole('button', { name: /Page number style/ }).click();
  await d.getByRole('option', { name: 'i, ii, iii', exact: true }).click();
  await until(async () => (await feet()).includes(`Page ii of ${count}`), 'in the style chosen');
  await pane.getByRole('spinbutton', { name: 'First page number', exact: true }).fill('5');
  await until(async () => (await feet()).includes(`Page vi of ${count}`), 'from the number chosen');
  await pane.getByRole('spinbutton', { name: 'First page number', exact: true }).fill('1');
  await pane.getByRole('checkbox', { name: 'Different first page', exact: true }).check();
  await until(async () => (await d.locator('.pg-run-tag').innerText()) === 'First page footer', 'the first page has its own footer');
  await until(async () => !(await feet()).includes(`Page i of ${count}`), 'which starts empty');
  await pane.getByRole('checkbox', { name: 'Different odd and even pages', exact: true }).check();
  // While writing one, a click on another page's header goes there.
  await d.mouse.click(...await zone(1, 'top'));
  await until(async () => (await d.locator('.pg-run-tag').innerText()) === 'Even page header', 'a click goes to the header on page two');
  await d.keyboard.type('Even side');
  await until(async () => (await heads())[count > 1 ? 0 : 1] !== undefined && (await heads()).filter((t) => t === 'Even side').length === Math.floor(count / 2), 'even pages have theirs');
  await d.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  const found = await d.evaluate(() => window.axe.run(document.querySelector('.cd-main')).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].target)));
  assert.deepEqual(found, [], 'accessible while writing');

  // 5. Distance, and a tall header pushing the text down on its pages only.
  const firstLine = () => d.evaluate(() => { const paper = document.querySelector('.pg-paper').getBoundingClientRect(), z = document.querySelector('.pg-paper').offsetWidth / paper.width; return Math.round((document.querySelector('.pg-text').getBoundingClientRect().top - paper.top) * z); });
  await pane.getByRole('checkbox', { name: 'Different odd and even pages', exact: true }).uncheck();
  await pane.getByRole('checkbox', { name: 'Different first page', exact: true }).uncheck();
  await until(async () => (await d.locator('.pg-run-tag').innerText()) === 'Header', 'the header every page shares again');
  await d.waitForTimeout(500);
  const was = await firstLine();
  await header.click();
  await toEnd();
  for (const l of ['Second line', 'Third line', 'Fourth line', 'Fifth line']) { await d.keyboard.press('Enter'); await d.keyboard.type(l); }
  await until(async () => (await firstLine()) > was + 20, 'a tall header pushes the text down');
  const overlap = () => d.evaluate(() => { const h = [...document.querySelectorAll('.pg-running-header')].map((e) => e.getBoundingClientRect()), t = [...document.querySelectorAll('.pg-text .ProseMirror > p')].map((e) => e.getBoundingClientRect()); return h.filter((a) => t.some((b) => b.top < a.bottom - 1 && b.bottom > a.top + 1)).map((a) => [a.top, a.bottom]); });
  await until(async () => { const o = await overlap(); return !o.length || o; }, 'and never covers it on any page');
  await pane.getByRole('spinbutton', { name: 'Header from the top, in centimetres', exact: true }).fill('2');
  const tall = await firstLine();
  await until(async () => (await firstLine()) >= tall, 'distance from the edge moves it');
  await pane.getByRole('spinbutton', { name: 'Header from the top, in centimetres', exact: true }).fill('1.27');

  // 6. Someone else in the document sees it as it is written, and can write in it too.
  const [opened] = await Promise.all([ctx.waitForEvent('page'), d.evaluate(() => void window.open(location.href, '_blank'))]);
  const e = watch(opened);
  await e.locator('.pg-running-header', { hasText: 'Fifth line' }).first().waitFor();
  await d.bringToFront();
  await header.click(); await toEnd(); await d.keyboard.type(' together');
  await e.locator('.pg-running-header', { hasText: 'Fifth line together' }).first().waitFor();
  await e.close();

  // 7. A double-click in the text goes back to it, with the cursor there.
  const at = await paragraph(6);
  await d.mouse.click(...at); await d.waitForTimeout(600);
  assert.equal(await header.count(), 1, 'one click on the dimmed text changes nothing');
  await d.mouse.dblclick(...at);
  await until(async () => (await header.count()) === 0, 'a double-click goes back');
  assert.ok(await d.evaluate(() => document.activeElement === document.querySelector('.pg-text .ProseMirror')));

  // 8. A section can stop following the one before.
  await d.evaluate(() => { const ed = document.querySelector('.pg-text .ProseMirror').editor; let pos = 0, k = 0; ed.state.doc.forEach((n, p) => { if (k++ === 12) pos = p + 1; }); ed.commands.setTextSelection(pos); });
  await menuPick(d, 'Insert', 'Break', 'Section break');
  await d.locator('.pg-text .doc-section').waitFor();
  // An empty footer takes less room, so the last page is asked for each time.
  const lastPage = async () => { let sheetsNow = -1; await until(async () => { const n = await d.locator('.pg-sheet').count(), same = n === sheetsNow; sheetsNow = n; if (!same) await d.waitForTimeout(700); return same; }, 'the pages are laid out'); return sheetsNow - 1; };
  await d.mouse.dblclick(...await zone(await lastPage(), 'bottom'));
  await footer.waitFor();
  await d.locator('.pg-run-quick').getByRole('button', { name: 'Options', exact: true }).click();
  const same = pane.getByRole('checkbox', { name: 'Same as the previous section', exact: true });
  assert.ok(await same.isChecked(), 'a new section follows the one before');
  await same.uncheck();
  await until(async () => /^Footer, section 2$/.test(await d.locator('.pg-run-tag').innerText()) || d.locator('.pg-run-tag').innerText(), 'then it has its own');
  await d.keyboard.press('Escape'); if (await footer.count()) await d.keyboard.press('Escape');
  await d.mouse.dblclick(...await zone(await lastPage(), 'bottom'));
  await footer.click(); await toEnd(); await d.keyboard.type(' · Answers');
  await until(async () => { const t = await feet(); return (/Answers$/.test(t.at(-1)) && !t[0].includes('Answers')) || t; }, 'only its pages change');
  await d.keyboard.press('Escape');

  // 9. A picture in the header.
  await menuPick(d, 'Insert', 'Header and footer', 'Header');
  await header.waitFor();
  await toEnd();
  await d.locator('.pg-hf-edit .ProseMirror').evaluate((el) => { const c = document.createElement('canvas'); c.width = 60; c.height = 30; c.getContext('2d').fillRect(0, 0, 60, 30); el.editor.chain().focus('end').insertContent({ type: 'picture', attrs: { src: c.toDataURL('image/png'), alt: 'Town crest', w: 60 } }).run(); });
  await until(async () => (await d.locator('.pg-running .pg-running-header img').count()) > 0, 'the picture is on the other pages');
  await d.keyboard.press('Escape');
  await d.waitForTimeout(500);

  // 9b. A table in the header has the same tools and settings as one in the text, in the one pane at the right.
  await menuPick(d, 'Insert', 'Header and footer', 'Header');
  await header.waitFor();
  await d.locator('.pg-hf-edit .ProseMirror').evaluate((el) => { el.editor.chain().focus('end').insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run(); });
  await d.keyboard.type('Room 12');
  const htable = d.locator('.pg-hf-edit .ProseMirror table'), panel = d.locator('.cd-panes > .task-side'), tabOf = (name) => panel.getByRole('tab', { name, exact: true }), sizeOf = async (l) => { await d.waitForTimeout(400); const b = await l.boundingBox(); return [b.x, b.y, b.width, b.height].map(Math.round).join(); };
  await htable.locator('td').first().click();
  await d.locator('.el-quick').waitFor();
  const before = await sizeOf(htable);
  await htable.locator('td').last().click(); await d.waitForTimeout(400);
  assert.equal(await sizeOf(htable), before, 'and nothing moves');
  await htable.locator('td').last().hover();
  assert.equal(await d.locator('.pg-hf-edit .tbl-handle').count(), 2, 'the row and column handles are there');
  await d.locator('.pg-run-quick').getByRole('button', { name: 'Options', exact: true }).click();
  await pane.waitFor();
  assert.equal(await tabOf('Text').count(), 1, 'the text’s own tab beside it');
  const optionsBox = await sizeOf(panel), page = await sizeOf(htable);
  await htable.locator('td').first().click();
  await d.locator('.el-quick').getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = panel.getByLabel('Table settings', { exact: true });
  await settings.waitFor();
  assert.equal(await d.locator('body > .el-win.el-sheet').count(), 0, 'nothing beside the pane'); assert.equal(await pane.count(), 0, 'one at a time');
  assert.equal(await sizeOf(htable), page, 'and the page as it was');
  assert.equal(await sizeOf(panel), optionsBox, 'the same place and size');
  await settings.getByRole('button', { name: 'Add a row', exact: true }).click();
  await until(async () => (await htable.locator('tr').count()) === 3, 'a row is added from the settings');
  await settings.locator('.el-fold-top', { hasText: 'Size and place' }).click();
  await settings.getByRole('radio', { name: 'Page width', exact: true }).click();
  await settings.getByRole('radio', { name: 'Grey, soft', exact: true }).first().click();
  await settings.locator('.tp-styles button').nth(2).click();
  await d.locator('.pg-run-quick').getByRole('button', { name: 'Options', exact: true }).click();
  await until(async () => (await pane.count()) === 1, 'and back to the options');
  await menuPick(d, 'Table', 'Insert row below');
  await until(async () => (await htable.locator('tr').count()) === 4, 'the Table menu works in the header');
  const copy = d.locator('.pg-running .pg-running-header table').first();
  await until(async () => (await copy.locator('tr').count()) === 4 && /tbl-set/.test(await copy.getAttribute('class')), 'every page shows it');
  const both = [await htable.boundingBox(), await copy.boundingBox()].map((b) => [b.width, b.height].map(Math.round));
  assert.ok(Math.abs(both[0][0] - both[1][0]) < 2 && Math.abs(both[0][1] - both[1][1]) < 3, 'at the size it is written: ' + JSON.stringify(both));
  // The comments are a tab beside the options, in the same place.
  await d.getByRole('button', { name: 'Comments and suggestions', exact: true }).first().click();
  await panel.locator('.cd-side').waitFor();
  assert.equal(await sizeOf(panel), optionsBox, 'the comments stand in the same place');
  await d.locator('.pg-run-quick').getByRole('button', { name: 'Options', exact: true }).click();
  await panel.getByRole('tab', { name: 'Header', exact: true, selected: true }).waitFor();
  assert.ok(await pane.isVisible()); assert.ok(!(await panel.locator('.cd-side').isVisible()));
  await d.getByRole('button', { name: 'Comments and suggestions', exact: true }).first().click();
  await panel.locator('.cd-side').waitFor();
  await tabOf('Header').click(); await tabOf('Header').focus();
  await d.keyboard.press('Escape');
  await until(() => d.evaluate(() => !!document.activeElement?.closest('.pg-hf-edit .ProseMirror')), 'Escape in the pane goes back to the header');
  await d.keyboard.press('Escape'); await d.waitForTimeout(300); if (await header.count()) await d.keyboard.press('Escape');
  await until(async () => (await header.count()) === 0, 'Escape goes back to the text');
  await d.waitForTimeout(500);

  // 10. Print lays the same pages out; the PDF and the Word file carry them too.
  const sheets = await d.locator('.pg-sheet').count();
  await ctx.addInitScript(() => { if (location.href === 'about:blank') window.print = () => {}; });
  const [w] = await Promise.all([ctx.waitForEvent('page'), menuPick(d, 'File', 'Print')]);
  await w.locator('.pgx').first().waitFor({ state: 'attached' });
  const paper = await words(await w.pdf({ preferCSSPageSize: true, printBackground: true }));
  // This machine has no Georgia, and print falls back to a wider font than the screen does.
  assert.ok(paper.length >= sheets && paper.length <= sheets + 2, `print has the pages (${paper.length} for ${sheets})`);
  for (const [i, t] of paper.entries()) { assert.ok(t.includes('Weekend market') && t.includes('Fifth line together'), `print: the header is on page ${i + 1}`); assert.match(t, new RegExp(`Page [ivx]+ of ${paper.length}`), `print: the footer is on page ${i + 1}`); }
  assert.ok(paper.at(-1).includes('Answers') && !paper[0].includes('Answers'), 'print: the section has its own footer');
  assert.ok((await w.locator('.hfx-header img').count()) === paper.length, 'print: the picture is in every header');
  assert.equal(await w.locator('.hfx-header table.tbl-set').count(), paper.length, 'print: the table is in every header, in its style');
  const ink = await w.locator('.hfx-header table.tbl-set').first().evaluate((t) => [t.offsetWidth, t.closest('.hfx').offsetWidth, getComputedStyle(t.querySelector('td, th')).backgroundColor, getComputedStyle(t.querySelector('td:not(:first-child), th')).borderTopStyle]);
  assert.ok(Math.abs(ink[0] - ink[1]) < 2 && ink[2] !== 'rgba(0, 0, 0, 0)', 'print: its width and colours: ' + ink);
  await w.close();
  const [docx] = await Promise.all([d.waitForEvent('download'), menuPick(d, 'File', 'Download', 'Word document (.docx)')]);
  const zip = unzipSync(new Uint8Array(readFileSync(await docx.path())));
  const parts = Object.entries(zip).filter(([n]) => /^word\/(header|footer)\d+\.xml$/.test(n)).map(([n, b]) => [n, strFromU8(b)]);
  assert.ok(parts.some(([n, x]) => n.includes('header') && /w:instrText[^>]*> AUTHOR /.test(x) && /w:val="center"/.test(x) && x.includes('<w:drawing>')), 'Word: a header with a field, tabs and the picture');
  assert.ok(parts.some(([n, x]) => n.includes('footer') && / PAGE </.test(x) && / NUMPAGES </.test(x)), 'Word: page number fields');
  assert.ok(parts.some(([n, x]) => n.includes('footer') && x.includes('Answers')) && parts.some(([n, x]) => n.includes('footer') && !x.includes('Answers')), 'Word: the section has its own footer');
  const tbl = parts.map(([n, x]) => (n.includes('header') ? x : '')).find((x) => x.includes('<w:tbl>')) ?? '';
  assert.ok(tbl.includes('Room 12') && (tbl.match(/<w:tr[ >]/g) ?? []).length === 4 && /<w:shd [^>]*w:fill="[0-9A-F]{6}"/.test(tbl) && /w:tblW [^>]*w:type="pct"/.test(tbl), 'Word: the table with its colours and width: ' + tbl.slice(tbl.indexOf('<w:tbl>'), tbl.indexOf('<w:tbl>') + 500));
  assert.match(strFromU8(zip['word/document.xml']), /w:pgNumType[^>]*w:fmt="lowerRoman"/);
  await menuPick(d, 'File', 'Download', 'PDF');
  const save = d.getByRole('button', { name: 'Download', exact: true }).last();
  await save.waitFor({ timeout: 90000 });
  const [pdf] = await Promise.all([d.waitForEvent('download'), save.click()]);
  const pdfPages = await words(readFileSync(await pdf.path()));
  for (const [i, t] of pdfPages.entries()) assert.ok(t.includes('Weekend market') && /room 12/i.test(t) && new RegExp(`Page [ivx]+ of ${pdfPages.length}`).test(t), `PDF: header and footer on page ${i + 1}: ${t.slice(0, 80)}`);
  await d.keyboard.press('Escape'); await d.locator('.pv').waitFor({ state: 'detached' }); await d.waitForTimeout(500);

  // 11. Suggesting and viewing: a double-click explains, and nothing opens.
  await d.reload();
  await d.waitForFunction(() => document.querySelector('.ProseMirror')?.editor);
  await d.locator('.pg-running-header', { hasText: 'Fifth line together' }).first().waitFor();
  const mode = async (to) => { await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: new RegExp('^' + to) }).first().click(); };
  await mode('Suggesting');
  await d.mouse.dblclick(...await zone(0, 'top'));
  await d.getByText('To write in headers and footers, switch to Editing.').waitFor();
  assert.equal(await header.count(), 0);
  await d.keyboard.press('Escape');
  await d.waitForTimeout(300);
  await mode('Viewing');
  await d.mouse.dblclick(...await zone(0, 'top'));
  await d.waitForTimeout(500);
  assert.equal(await header.count(), 0, 'nobody writes a header while viewing');

  assert.deepEqual(errors, []);
  console.log('PASS headers and footers: writing on the page, fields, first, even and section headers, a tall header, two people, undo, print, PDF, Word, suggesting and viewing');
} finally {
  await browser?.close();
  try { process.kill(-server.pid); } catch { /* already gone */ }
}
