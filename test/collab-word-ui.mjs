// SOW-010 part 1, the “first build” test, in a real browser with Firebase simulated (test/mock).
// A two-page worksheet keeps its instruction with the exercise, repeats the table heading on page
// two in Pages view, in print and in the PDF, has the same rules in the Word file, and passes the
// accessibility check. Also: find with whole words and wildcards and one undo, line focus giving
// back the selection, headers written on the page, the menus and Search the menus.
// Run: node test/collab-word-ui.mjs (COLLAB_WORD_PORT to change the port, SHOTS=<folder> for pictures).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { worksheet, INSTRUCTION, WORDS } from './collab-word-worksheet.mjs';

const port = process.env.COLLAB_WORD_PORT || '5347', base = 'http://127.0.0.1:' + port;
const shots = process.env.SHOTS;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser, d;
const pages = async (bytes) => {
  const pdf = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
  const out = [];
  for (let i = 1; i <= pdf.numPages; i++) out.push((await (await pdf.getPage(i)).getTextContent()).items.map((t) => t.str).join(' ').replace(/\s+/g, ' '));
  return out;
};
const shot = async (page, name) => { if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }); } };
const menuPick = async (page, top, ...path) => {
  await page.getByRole('menuitem', { name: top, exact: true }).click();
  for (const [i, name] of path.entries()) {
    const menu = page.locator('.document-menu-popup').last();
    if (i < path.length - 1) { await menu.getByRole('menuitem', { name, exact: true }).click(); await page.locator('.document-submenu').nth(i).waitFor(); }
    else await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemradio', { name, exact: true })).click();
  }
};
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/test/collab-word-check.ts').then((r) => r.text(), () => '').then((t) => t.includes('fflate'))) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });

  // 1. Word, print and PDF files of the worksheet (test/collab-word-check.ts).
  const ctx0 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const h = await ctx0.newPage();
  h.setDefaultNavigationTimeout(180000);
  await h.goto(base + '/test/collab-word-check.html');
  await h.waitForFunction(() => ['pass', 'fail'].includes(document.documentElement.dataset.result), null, { timeout: 180000 });
  const report = await h.locator('pre').innerText();
  assert.match(report, /^PASS/, report);
  // The PDF: two pages; the instruction is on the page where its table starts; page two starts
  // with the heading row again, and no row is cut in two.
  const pdf = await pages(Buffer.from(await h.evaluate(() => window.__pdf), 'base64'));
  assert.equal(pdf.length, 2, 'the PDF is two pages');
  assert.ok(pdf[0].includes(INSTRUCTION.slice(0, 30)) && pdf[0].includes(WORDS[0][1]), 'PDF: the instruction is on the page where the table starts');
  assert.ok(/^\s*Word Meaning Example/.test(pdf[1]), 'PDF: page two starts with the table heading row: ' + pdf[1].slice(0, 80));
  for (const [w, m] of WORDS) assert.equal(pdf.filter((t) => t.includes(m)).length, 1, `PDF: the row “${w}” is on one page`);
  // Print: Chrome lays out the print page itself; the heading row repeats there too.
  const printHtml = await h.evaluate(() => window.__print);
  const pr = await ctx0.newPage();
  await pr.setContent(printHtml, { waitUntil: 'load' });
  const printed = await pages(await pr.pdf({ preferCSSPageSize: true, printBackground: true }));
  assert.ok(printed.length >= 2, 'print: the worksheet runs on to a second page');
  const tablePages = printed.filter((t) => WORDS.some(([, m]) => t.includes(m)));
  assert.ok(tablePages.length >= 2 && tablePages.every((t) => t.includes('Word Meaning Example')), 'print: every page with the table starts it with the heading row');
  const firstRow = printed.findIndex((t) => t.includes(WORDS[0][1]));
  assert.ok(printed[firstRow].includes(INSTRUCTION.slice(0, 30)) && printed[firstRow].includes('Exercise 1'), 'print: the heading and instruction are on the page where the table starts');
  await ctx0.close();

  // 2. The same worksheet in the editor, in Pages view.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
  const p = await ctx.newPage();
  const errors = [];
  p.setDefaultNavigationTimeout(180000);
  await p.goto(base + '/dev.html?seed&as=teacher');
  await p.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 180000 });
  await p.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
  await p.goto(base + '/archive');
  await p.locator('text=+ New').first().click();
  await p.click('[role=menuitem]:has-text("Collab document")'); await p.waitForURL(/\/doc\//); d = p; // it opens in this tab
  d.on('pageerror', (e) => errors.push(e.message));
  d.setDefaultTimeout(30000);
  await d.waitForFunction(() => document.querySelector('.ProseMirror')?.editor);
  await d.locator('.ProseMirror').click();
  await d.waitForTimeout(800);
  await d.evaluate((json) => document.querySelector('.ProseMirror').editor.commands.setContent(json), worksheet());
  await menuPick(d, 'View', 'Page layout', 'Pages');
  await d.locator('.pg-repeat').first().waitFor();
  // Which page each thing is on, from where it is drawn.
  const where = () => d.evaluate((instruction) => {
    const sheets = [...document.querySelectorAll('.pg-paper .pg-sheet')].map((s) => s.getBoundingClientRect().top);
    const pageOf = (el) => { const t = el.getBoundingClientRect().top; let k = 0; sheets.forEach((s, i) => { if (t >= s - 1) k = i; }); return k; };
    const ps = [...document.querySelectorAll('.ProseMirror > p')];
    const rows = [...document.querySelectorAll('.ProseMirror table tr')];
    return { sheets: sheets.length, instruction: pageOf(ps.find((e) => e.textContent === instruction)), heading: pageOf([...document.querySelectorAll('.ProseMirror h2')][0]), first: pageOf(rows[1]), last: pageOf(rows[rows.length - 1]), repeat: [...document.querySelectorAll('.pg-repeat')].map(pageOf) };
  }, INSTRUCTION);
  const at = await where();
  assert.ok(at.sheets >= 2, 'Pages view shows the worksheet on two pages');
  assert.equal(at.instruction, at.first, 'editor: the instruction is on the page where the table starts');
  assert.equal(at.heading, at.instruction, 'editor: the exercise heading is with its instruction');
  assert.ok(at.last > at.first, 'editor: the table runs on to the next page');
  assert.deepEqual(at.repeat, [at.last], 'editor: the heading row repeats at the top of the next page');
  await d.evaluate(() => { const r = document.querySelector('.pg-repeat'); r.scrollIntoView({ block: 'center' }); });
  await d.waitForTimeout(400);
  await shot(d, '5.01-pages-repeat-heading');
  // More text above: the heading and instruction move on with the table, never left behind.
  await d.evaluate(() => { const ed = document.querySelector('.ProseMirror').editor; ed.chain().setTextSelection(2).insertContentAt(ed.state.doc.child(0).nodeSize, { type: 'paragraph', content: [{ type: 'text', text: 'Before you read, talk to a partner. What do people buy at a market? '.repeat(9) }] }).run(); });
  await d.waitForTimeout(1200);
  const moved = await where();
  assert.equal(moved.instruction, moved.first, 'editor: with more text above, the instruction still goes with the table');
  assert.equal(moved.heading, moved.first, 'editor: and so does the exercise heading');
  await d.evaluate(() => document.querySelector('.ProseMirror').editor.commands.undo());
  await d.waitForTimeout(800);

  // 3. The accessibility check passes, and the menu order is the one agreed.
  assert.deepEqual(await d.locator('.document-menubar > span > [role=menuitem]').allInnerTexts(), ['File', 'Edit', 'View', 'Insert', 'Format', 'Language', 'Tools', 'Table']);
  await menuPick(d, 'Tools', 'Check accessibility…');
  const check = d.getByRole('dialog', { name: 'Accessibility check' });
  await check.getByText(/^Nothing to fix in this tab/).waitFor();
  await check.getByRole('button', { name: 'Close accessibility check' }).click();
  // A picture without a description is found, with a fix; decorative pictures are left out.
  await d.evaluate(() => { const ed = document.querySelector('.ProseMirror').editor; ed.commands.insertContentAt(ed.state.doc.content.size, [{ type: 'image', attrs: { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', alt: '' } }, { type: 'image', attrs: { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', alt: '', decorative: true } }]); });
  await menuPick(d, 'Tools', 'Check accessibility…');
  await check.getByText('1 thing to check in this tab.').waitFor();
  await shot(d, '5.01-accessibility-check');
  await check.getByRole('button', { name: 'Describe it…' }).click();
  await check.getByRole('textbox', { name: 'Describe the picture' }).fill('A fruit stall in the square');
  await check.getByRole('button', { name: 'Save', exact: true }).click();
  await check.getByText(/^Nothing to fix in this tab/).waitFor();
  await check.getByRole('button', { name: 'Close accessibility check' }).click();

  // 4. Find and replace: whole words, wildcards, Replace all as one step to undo.
  await d.evaluate(() => { const ed = document.querySelector('.ProseMirror').editor; ed.commands.insertContentAt(ed.state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'The stall, the stalls and a stallholder. In 2024 and 1999.' }] }); });
  await d.getByRole('menuitem', { name: 'Edit', exact: true }).click(); await d.getByRole('menuitem', { name: /^Find and replace/ }).click();
  const find = d.getByRole('dialog', { name: 'Find and replace' });
  const status = find.locator('.document-find-navigation [role=status]');
  await find.getByRole('textbox', { name: 'Find', exact: true }).fill('stall');
  await d.waitForTimeout(200);
  const all = Number((await status.innerText()).match(/of (\d+)/)[1]);
  await find.getByRole('checkbox', { name: 'Whole words only' }).check();
  const whole = Number((await status.innerText()).match(/of (\d+)/)[1]);
  assert.ok(whole < all && whole >= 2, `whole words only finds fewer (${whole} of ${all})`);
  await find.getByRole('checkbox', { name: 'Use wildcards' }).check();
  await find.getByRole('textbox', { name: 'Find', exact: true }).fill('<[0-9]{4}>');
  await status.filter({ hasText: '1 of 2 matches' }).waitFor();
  await find.getByRole('textbox', { name: 'Replace with', exact: true }).fill('(year)');
  await find.getByText('Replace all changes 2 matches. You can undo this.').waitFor();
  // Board 08, row 39: no ruler over the top of the window (Pages view keeps its ruler pinned).
  const covered = await d.evaluate(() => {
    const w = document.querySelector('.document-find-bar').getBoundingClientRect();
    return [0.1, 0.5, 0.9].map((x) => document.elementFromPoint(w.left + w.width * x, w.top + 4)).filter((el) => !el?.closest('.document-find-bar')).map((el) => el?.className);
  });
  assert.deepEqual(covered, [], 'nothing covers the top of Find and replace');
  await shot(d, '5.01-find-replace');
  const before = await d.evaluate(() => document.querySelector('.ProseMirror').editor.getText());
  await find.getByRole('button', { name: 'Replace all', exact: true }).click();
  assert.match(await d.evaluate(() => document.querySelector('.ProseMirror').editor.getText()), /In \(year\) and \(year\)\./);
  await find.getByRole('button', { name: 'Close find and replace' }).click();
  await menuPick(d, 'Edit', 'Undo');
  assert.equal(await d.evaluate(() => document.querySelector('.ProseMirror').editor.getText()), before, 'Replace all is one step to undo');

  // 5. Line focus: a reading view that gives back the selection and the scroll, and never edits.
  await d.evaluate(() => document.querySelector('.ProseMirror').editor.commands.setTextSelection({ from: 30, to: 40 }));
  await menuPick(d, 'View', 'Line focus', 'Three lines');
  const bar = d.getByRole('toolbar', { name: 'Line focus' });
  await bar.waitFor();
  // Noted now: reaching for the menu, the test's own browser tool can scroll the page.
  const scrollBefore = await d.evaluate(() => document.querySelector('.dp.k-doc')?.scrollTop ?? 0);
  for (let i = 0; i < 6; i++) await d.keyboard.press('ArrowDown');
  assert.match(await bar.innerText(), /Lines \d+–\d+ of \d+/);
  await shot(d, '5.01-line-focus');
  await d.keyboard.press('Escape');
  await bar.waitFor({ state: 'detached' });
  assert.deepEqual(await d.evaluate(() => { const ed = document.querySelector('.ProseMirror').editor; return [ed.state.selection.from, ed.state.selection.to, ed.isEditable]; }), [30, 40, true], 'Escape gives back the selection');
  await d.waitForTimeout(200);
  assert.equal(await d.evaluate(() => document.querySelector('.dp.k-doc')?.scrollTop ?? 0), scrollBefore, 'Escape gives back the scroll');

  // Leaving line focus never makes the text editable for someone who can no longer edit it: here the
  // mode changes to Viewing while they read (as when a teacher locks a class document).
  await menuPick(d, 'View', 'Line focus', 'One line');
  await bar.waitFor();
  await d.getByRole('button', { name: /Document mode/ }).click();
  await d.getByRole('option', { name: /Viewing/ }).click();
  await d.waitForTimeout(300);
  await bar.getByRole('button', { name: 'Leave line focus' }).click();
  await bar.waitFor({ state: 'detached' });
  assert.equal(await d.evaluate(() => document.querySelector('.ProseMirror')?.editor?.isEditable ?? false), false, 'line focus gives back editing only to someone who can still edit');
  await d.getByRole('button', { name: /Document mode/ }).click();
  await d.getByRole('option', { name: /Editing/ }).click();
  await d.waitForFunction(() => document.querySelector('.ProseMirror')?.editor?.isEditable);

  // 6. Search the menus finds “keep with next”, which brings the pane to its Paragraph settings.
  await d.getByRole('menuitem', { name: 'Tools', exact: true }).click(); await d.getByRole('menuitem', { name: /^Search the menus/ }).click();
  await d.keyboard.type('keep with next');
  await d.getByRole('option', { name: /Paragraph…/ }).first().waitFor();
  await d.keyboard.press('Enter');
  await d.waitForFunction(() => document.activeElement?.closest('.text-pane section')?.getAttribute('aria-label') === 'Paragraph');
  const flow = d.locator('.text-pane').getByRole('region', { name: 'Page flow' });
  await flow.getByRole('checkbox', { name: /Keep with next/ }).waitFor();
  await shot(d, '5.01-paragraph-breaks');
  assert.equal(await d.getByRole('dialog', { name: 'Paragraph' }).count(), 0, 'the pane has these settings, so no window opens');
  // Everyday words find a command too: “read slowly” finds Line focus.
  await d.getByRole('menuitem', { name: 'Tools', exact: true }).click(); await d.getByRole('menuitem', { name: /^Search the menus/ }).click();
  await d.keyboard.type('read slowly');
  await d.getByRole('option', { name: /Three lines/ }).first().waitFor();
  await d.keyboard.press('Escape');

  // 7. The header is written on the page itself.
  await menuPick(d, 'Insert', 'Header and footer', 'Header');
  const header = d.getByRole('textbox', { name: 'Header', exact: true });
  await header.fill('Unit 4 · Weekend market');
  await shot(d, '5.01-header-on-page');
  await header.press('Escape');
  assert.equal(await header.count(), 0, 'Escape goes back to the text');
  await d.locator('.pg-running-header', { hasText: 'Unit 4 · Weekend market' }).first().waitFor();

  // 8. The Table menu, with the cursor in the table.
  await d.evaluate(() => { const ed = document.querySelector('.ProseMirror').editor; let at = 0; ed.state.doc.descendants((n, pos) => { if (!at && n.type.name === 'tableCell') at = pos + 2; }); ed.commands.setTextSelection(at); });
  await d.getByRole('menuitem', { name: 'Table', exact: true }).click();
  const tableMenu = d.locator('.document-menu-popup').last();
  assert.equal(await tableMenu.getByRole('menuitem', { name: 'Insert row below', exact: true }).isDisabled(), false);
  assert.equal(await tableMenu.getByRole('menuitemradio', { name: 'Repeat heading rows on each page', exact: true }).getAttribute('aria-checked'), 'true');
  await shot(d, '5.01-table-menu');
  await d.keyboard.press('Escape');

  // 9. On a phone every menu is in one sheet, from Menu in the top line, and the writing tools are at the foot.
  // (The tabs and outline were open on the laptop; on a phone they start hidden.)
  await d.getByRole('button', { name: 'Hide tabs and outline' }).click();
  await d.setViewportSize({ width: 390, height: 844 });
  await d.waitForTimeout(800);
  await d.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('.dp.k-doc').forEach((e) => { e.scrollTop = 0; }); });
  const ph = d;
  await ph.getByRole('button', { name: 'Edit', exact: true }).click(); await ph.getByRole('toolbar', { name: 'Writing tools' }).waitFor();
  assert.ok(await ph.evaluate(() => document.querySelector('.wbar').getBoundingClientRect().top >= document.querySelector('.document-menubar').getBoundingClientRect().bottom - 1), 'phone: the tools never cover the menus');
  await ph.getByRole('button', { name: 'Menu', exact: true }).click(); await ph.getByRole('menuitem', { name: 'More', exact: true }).click(); await ph.waitForTimeout(400);
  for (const name of ['File', 'Edit', 'View', 'Insert', 'Format', 'Language', 'Tools', 'Table']) {
    const row = ph.locator('.ctx-sheet').getByRole('menuitem', { name, exact: true }); await row.scrollIntoViewIfNeeded(); const box = await row.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 391 && box.y >= 0 && box.y + box.height <= 845, `phone: ${name} is on the screen`);
  }
  await shot(ph, '5.01-phone-menus');

  assert.deepEqual(errors, []);
  console.log('PASS first-build worksheet (Pages view, print, PDF and Word), accessibility check, find and replace, line focus, Search the menus, header on the page, Table menu');
} catch (e) {
  if (d) { mkdirSync('outputs/collab-word', { recursive: true }); await d.screenshot({ path: 'outputs/collab-word/failure.png' }).catch(() => {}); }
  throw e;
} finally {
  await browser?.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
