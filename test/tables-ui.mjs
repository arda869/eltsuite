// Tables, in a lesson and in a Collab document, as a teacher uses them: the size picker, the settings beside the
// page, handles, borders that drag, colours, merged cells, paste from other programs, and what learners and paper get.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/tables-ui.mjs (SHOTS=<folder> for pictures).
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const BASE = process.env.BASE_URL ?? 'http://localhost:5197', SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ headless: true }), ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }), p = await ctx.newPage(), errors = [];
p.setDefaultNavigationTimeout(180000);
p.on('pageerror', (e) => errors.push(e.message));
const shot = async (name, page = p) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const say = (m) => console.log('ok  ' + m);
const t = (text) => ({ type: 'text', text }), P = (...c) => ({ type: 'paragraph', ...(c.length ? { content: c.map((x) => (typeof x === 'string' ? t(x) : x)) } : {}) });
const TB = (rows, attrs, head = true) => ({ type: 'table', ...(attrs ? { attrs } : {}), content: rows.map((r, i) => ({ type: 'tableRow', content: r.map((c) => ({ type: head && !i ? 'tableHeader' : 'tableCell', content: [c ? P(c) : P()] })) })) });
const ROWS = [['Phrasal verb', 'Meaning', 'Example sentence'], ['set off', 'start a journey', 'We set off at six to miss the traffic.'], ['get around', 'travel from place to place', 'You can get around the old town on foot.'], ['drop off', 'take someone to a place and leave them', 'Could you drop me off at the station?'], ['stop over', 'stay somewhere on the way', 'They stopped over in Lisbon for a night.']];

let ed; // the editor on the page: a lesson's task or a Collab document
const table = (i = 0) => p.locator(ed + ' table').nth(i);
const cell = (r, c, i = 0) => table(i).locator('tr').nth(r).locator('> *').nth(c);
const json = (i = 0) => p.evaluate(([ed, i]) => { const out = []; document.querySelector(ed).editor.state.doc.descendants((n) => { if (n.type.name === 'table') out.push(n.toJSON()); }); return out[i]; }, [ed, i]);
const box = async (l) => { const b = await l.boundingBox(); assert.ok(b, 'not on the page'); return b; };
const near = (a, b, by, m) => assert.ok(Math.abs(a - b) <= by, `${m}: ${a} and ${b}`);
const widths = (i = 0) => table(i).locator('tr').first().locator('> *').evaluateAll((l) => l.map((x) => Math.round(x.getBoundingClientRect().width)));
const panel = p.locator('.tp-panel');
const press = (name) => panel.getByRole('button', { name, exact: true }).click();
const pick = (group, name) => panel.getByRole('radiogroup', { name: group, exact: true }).or(panel.getByRole('group', { name: group, exact: true })).getByRole('radio', { name, exact: true }).or(panel.locator(`[aria-label="${group}"]`).getByRole('button', { name, exact: true })).first().click();
const drag = async (x, y, dx, dy) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await p.mouse.move(x + dx, y + dy, { steps: 3 }); await p.mouse.up(); await p.waitForTimeout(150); };
const paste = (html, text = '', withPicture = false) => p.evaluate(([ed, html, text, pic]) => { const d = new DataTransfer(); d.setData('text/html', html); d.setData('text/plain', text); if (pic) d.items.add(new File([new Uint8Array(4)], 'cells.png', { type: 'image/png' })); document.querySelector(ed).dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, [ed, html, text, withPicture]);
const inside = async (l, m) => { const b = await box(l), v = p.viewportSize(); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width + 1 && b.y + b.height <= v.height + 1, m + ' stays on the screen'); };

// The same steps in both places.
async function journey(place, shots) {
  // A click only selects: the table keeps its place, size and shape.
  const before = await box(table());
  await cell(2, 1).click(); await p.waitForTimeout(500);
  const after = await box(table());
  for (const k of ['x', 'y', 'width', 'height']) near(before[k], after[k], 0.5, `${place}: a click moves nothing (${k})`);
  await panel.waitFor();
  // The settings that are seldom made are folded; once open, they stay open.
  const closed = panel.locator('.el-fold-top[aria-expanded=false]');
  assert.equal(await closed.count(), 4, 'four folds');
  while (await closed.count()) await closed.first().click();
  await shot(shots.settings);
  assert.deepEqual(await p.locator('.el-quick button').evaluateAll((l) => l.map((b) => b.textContent.trim()).filter((x) => /^Add/.test(x))), ['Add a row', 'Add a column'], 'two quick buttons by the table');

  // Width: the page, the content, a fixed size.
  // Pages can be shown larger or smaller than they are (z).
  const z = await table().evaluate((x) => x.getBoundingClientRect().width / x.offsetWidth), room = z * await table().evaluate((x) => { const s = getComputedStyle(x.parentElement); return x.parentElement.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); });
  await pick('Table width', 'Page width'); await p.waitForTimeout(150);
  near((await box(table())).width, room, 2, 'Page width fills the page');
  if (await p.locator('.tbl-size').isVisible()) { const c = await box(p.locator('.tbl-size')), b = await box(table()); near(c.x + c.width / 2, b.x + b.width, 3, 'the corner goes with the table'); }
  if (shots.wide) await shot(shots.wide);
  const byHand = await widths(); await press('Even out columns'); await p.waitForTimeout(150);
  const even = await widths(); assert.ok(Math.max(...even) - Math.min(...even) <= 2 && Math.max(...byHand) - Math.min(...byHand) > 20, 'Even out columns');

  // Drag the border between two columns: they share the change and the table keeps its width.
  let c = await box(cell(1, 0));
  await drag(c.x + c.width, c.y + c.height / 2, -60, 0);
  let w = await widths(); near(w[0], even[0] - 60, 3, 'the first column is narrower'); near(w[1], even[1] + 60, 3, 'the second takes the room'); near((await box(table())).width, room, 2, 'the table keeps its width');
  // Double-click it: as wide as its longest words.
  c = await box(cell(1, 0)); await p.mouse.dblclick(c.x + c.width, c.y + c.height / 2); await p.waitForTimeout(200);
  assert.equal(await cell(2, 0).evaluate((x) => x.scrollWidth <= x.clientWidth + 1 && Math.round(x.querySelector('p').getBoundingClientRect().height / parseFloat(getComputedStyle(x.querySelector('p')).lineHeight))), 1, 'the words are on one line');
  assert.ok((await widths())[0] < w[0] + 60, 'the column fits its words');
  // The outer edge changes the table; the corner changes all of it.
  let b = await box(table()); await drag(b.x + b.width - 1, b.y + b.height / 2, -120, 0);
  near((await box(table())).width, b.width - 120, 4, 'the outer border makes the table narrower');
  assert.equal((await json()).attrs.fit, 'fixed');
  await cell(1, 1).hover(); b = await box(table()); const tall = b.height; const k = await box(p.locator('.tbl-size'));
  await drag(k.x + 5, k.y + 5, -80, 60); b = { ...b, now: await box(table()) };
  near(b.now.width, b.width - 80, 5, 'the corner changes the width'); assert.ok(b.now.height > tall + 30, 'and the height');
  // A row's border.
  c = await box(cell(1, 1)); await drag(c.x + 40, c.y + c.height, 0, 30); near((await box(cell(1, 1))).height, c.height + 30, 3, 'a row’s border drags');
  await press('Even out rows'); await p.waitForTimeout(150); const hs = await table().locator('tr').evaluateAll((l) => l.map((x) => x.getBoundingClientRect().height)); near(Math.max(...hs), Math.min(...hs), 2, 'Even out rows');
  // An exact width, and the place on the page.
  await panel.getByRole('textbox', { name: 'Table width' }).fill('12'); await panel.getByRole('textbox', { name: 'Table width' }).press('Enter'); await p.waitForTimeout(200);
  near(await table().evaluate((x) => x.getBoundingClientRect().width), z * 12 * 96 / 2.54, 3, '12 cm wide');
  await pick('Place on the page', 'Centre'); await p.waitForTimeout(150);
  const mid = await box(table()), host = await table().evaluate((x) => { const r = x.parentElement.getBoundingClientRect(), s = getComputedStyle(x.parentElement); return (r.left + r.right) / 2; }); near(mid.x + mid.width / 2, host, 3, 'in the centre');
  if (shots.fixed) await shot(shots.fixed);
  say(`${place}: widths, borders that drag, the corner, exact sizes and place`);

  // Rows and columns: handles select, drag moves, + adds, Tab at the end adds.
  await pick('Table width', 'Page width'); await press('Fit the words');
  await cell(3, 1).hover(); await p.locator('.tbl-handle.row').click(); await p.waitForTimeout(100);
  assert.equal(await table().locator('.selectedCell').count(), 3, 'a click on a row’s handle chooses the row');
  assert.equal(await p.locator('body > .block-menu').count(), 0, 'and opens nothing');
  await cell(3, 1).hover(); await p.locator('.tbl-corner').click(); await p.waitForTimeout(100);
  assert.equal(await table().locator('.selectedCell').count(), 15, 'the corner chooses the table');
  await cell(3, 1).hover(); const grip = await box(p.locator('.tbl-handle.row')), first = await box(cell(1, 0));
  await drag(grip.x + 8, grip.y + 10, 0, first.y - grip.y - 8);
  assert.equal((await cell(1, 0).innerText()).trim(), 'drop off', 'a row moves by its handle');
  await cell(4, 2).click(); await p.keyboard.press('End'); await p.keyboard.press('Tab'); await p.waitForTimeout(150);
  assert.equal(await table().locator('tr').count(), 6, 'Tab in the last cell adds a row');
  await p.keyboard.type('new'); assert.equal((await cell(5, 0).innerText()).trim(), 'new', 'and writes in it');
  await press('Delete row'); assert.equal(await table().locator('tr').count(), 5);
  await cell(2, 0).click(); await press('Sort A to Z'); await p.waitForTimeout(100);
  assert.deepEqual((await table().locator('tr > :first-child').allInnerTexts()).slice(1).map((x) => x.trim()), ['drop off', 'get around', 'set off', 'stop over'], 'sorted, the heading stays');
  say(`${place}: handles, moving, Tab and sorting`);

  // Styles, switches, colours, borders.
  await panel.locator('.tp-styles').scrollIntoViewIfNeeded(); assert.equal(await panel.locator('.tp-styles [role=radio]').count(), 8, 'eight styles');
  await pick('Table style', 'Colour heading'); await panel.getByText('Banded rows').click(); await p.waitForTimeout(150);
  const head = await cell(0, 0).evaluate((x) => { const s = getComputedStyle(x); return [s.backgroundColor, s.color]; }); assert.notEqual(head[0], 'rgba(0, 0, 0, 0)'); assert.equal(head[1], 'rgb(255, 255, 255)', 'white words on the class colour');
  await panel.locator('.tp-styles').evaluate((x) => x.scrollIntoView({ block: 'center' })); await shot(shots.styles);
  // A range by dragging, then a colour, words in the middle, and a thick line round it.
  const a = await box(cell(1, 1)), e = await box(cell(2, 2)); await drag(a.x + 20, a.y + 10, e.x - a.x + 20, e.y - a.y + 6);
  assert.equal(await table().locator('.selectedCell').count(), 4, 'cells are chosen by dragging');
  await panel.getByRole('radiogroup', { name: 'Cell colour' }).getByRole('radio', { name: 'Sage, soft' }).click(); await pick('Across the cell', 'Centre'); await pick('Up and down the cell', 'Middle');
  await panel.getByRole('radiogroup', { name: 'Line colour' }).getByRole('radio', { name: 'Red', exact: true }).click(); await press('Outside borders'); await p.waitForTimeout(150);
  assert.equal(await table().locator('.selectedCell').count(), 4, 'the cells stay chosen');
  const s = await cell(1, 1).evaluate((x) => { const s = getComputedStyle(x); return [s.backgroundColor, s.textAlign, s.verticalAlign, s.borderTopColor, s.borderTopStyle]; });
  assert.equal(s[1], 'center'); assert.equal(s[2], 'middle'); assert.equal(s[3], 'rgb(164, 71, 59)'); assert.equal(s[4], 'solid');
  await panel.getByRole('radiogroup', { name: 'Cell colour' }).evaluate((x) => x.scrollIntoView({ block: 'center' })); await shot(shots.colours);
  // Right-click keeps the cells and offers what the panel does.
  await cell(1, 2).click({ button: 'right' }); const menu = p.locator('.ctx-menu'); await menu.waitFor(); await inside(menu, 'The right-click menu');
  assert.equal(await table().locator('.selectedCell').count(), 4, 'a right-click keeps the chosen cells');
  for (const x of ['Insert row above', 'Insert column right', 'Merge cells', 'Split table', 'Table settings']) assert.equal(await menu.getByRole('menuitem', { name: x, exact: true }).count(), 1, x);
  if (shots.menu) await shot(shots.menu);
  await menu.getByRole('menuitem', { name: 'Merge cells', exact: true }).click(); await p.waitForTimeout(150);
  let j = await json(); assert.deepEqual([j.content[1].content[1].attrs.colspan, j.content[1].content[1].attrs.rowspan], [2, 2], 'merged');
  await press('Split cell'); await p.waitForTimeout(100); j = await json(); assert.equal(j.content[1].content[1].attrs.colspan, 1, 'split again');
  say(`${place}: styles, colours, borders, the right-click menu, merging and splitting`);
  assert.deepEqual(errors, []);
}

// What a word processor and two spreadsheets put on the clipboard.
const WORD = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><table class=MsoTableGrid border=1 cellspacing=0 cellpadding=0 style='border-collapse:collapse;border:none'><thead><tr><td width=200 valign=top style='width:150.0pt;border:solid windowtext 1.0pt;background:#4472C4;padding:0cm 5.4pt'><p class=MsoNormal><b><span style='color:white'>Name<o:p></o:p></span></b></p></td><td width=100 colspan=2 style='width:75.0pt;border:solid windowtext 1.0pt;border-left:none;background:#4472C4'><p class=MsoNormal align=center style='text-align:center'><b><span style='color:white'>Marks<o:p></o:p></span></b></p></td></tr></thead><tr><td width=200 style='width:150.0pt;border:solid windowtext 1.0pt;border-top:none'><p class=MsoNormal>Ada<o:p></o:p></p></td><td width=50 style='width:37.5pt;border-top:none;border-left:none;border-bottom:solid windowtext 1.0pt;border-right:dashed red 2.25pt;background:#FFF2CC'><p class=MsoNormal>7<o:p></o:p></p></td><td width=50 style='width:37.5pt;border-top:none;border-left:none;border-bottom:solid windowtext 1.0pt;border-right:solid windowtext 1.0pt'><p class=MsoNormal>9<o:p></o:p></p></td></tr></table></body></html>`;
const EXCEL = `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><style><!--td {vertical-align:bottom;} .xl65 {background:#FFC000; border:.5pt solid windowtext; text-align:center; font-weight:700;} .xl66 {border:.5pt solid windowtext;}--></style></head><body><table border=0 width=192 style='width:144pt'><col width=128 style='width:96pt'><col width=64 style='width:48pt'><tr height=20><td class=xl65>City</td><td class=xl65>Days</td></tr><tr height=20><td class=xl66>Oslo</td><td class=xl66 align=right>3</td></tr></table></body></html>`;
const SHEET = `<meta charset='utf-8'><table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1" style="table-layout:fixed;font-size:10pt;width:0px;border-collapse:collapse;border:none"><colgroup><col width="180"/><col width="90"/></colgroup><tbody><tr style="height:21px;"><td style="overflow:hidden;padding:2px 3px;vertical-align:bottom;background-color:#d9ead3;" rowspan="2">Week</td><td style="overflow:hidden;padding:2px 3px;vertical-align:middle;">One</td></tr><tr style="height:21px;"><td style="overflow:hidden;padding:2px 3px;">Two</td></tr></tbody></table>`;
async function pastes(place) {
  const last = async () => { const n = await p.locator(ed + ' table').count(); return json(n - 1); };
  const end = () => p.evaluate((ed) => { const e = document.querySelector(ed).editor; e.view.dispatch(e.state.tr.insert(e.state.doc.content.size, e.schema.nodes.paragraph.create())); e.commands.focus('end'); }, ed);
  await end(); await paste(WORD, 'Name\tMarks'); await p.waitForTimeout(200);
  let j = await last();
  assert.equal(j.content[0].content[0].type, 'tableHeader', 'a repeated heading row is a heading row');
  assert.equal(j.content[0].content[1].attrs.colspan, 2); assert.deepEqual(j.content[1].content.map((c) => c.attrs.colwidth), [[200], [50], [50]]);
  assert.equal(j.content[0].content[0].attrs.bg, '#4472c4'); assert.equal(j.content[0].content[0].attrs.ink, '#ffffff'); assert.equal(j.content[0].content[1].attrs.align, 'center');
  assert.equal(j.content[1].content[1].attrs.br, '2.25 dashed #ff0000'); assert.equal(j.content[1].content[2].attrs.bl, '2.25 dashed #ff0000'); assert.equal(j.content[1].content[0].attrs.br, '1 solid ink');
  await end(); await paste(EXCEL, 'City\tDays', true); await p.waitForTimeout(200);
  j = await last(); assert.deepEqual(j.content[1].content.map((c) => c.attrs.colwidth), [[128], [64]], 'the table is pasted, not a picture of it'); assert.equal(j.attrs.look, 'grid'); assert.equal(j.content[0].content[0].attrs.bg, '#ffc000'); assert.equal(j.content[1].content[1].attrs.align, 'right');
  await end(); await paste(SHEET, 'Week\tOne'); await p.waitForTimeout(200);
  j = await last(); assert.equal(j.content[0].content[0].attrs.rowspan, 2); assert.equal(j.content[0].content[0].attrs.bg, '#d9ead3'); assert.equal(j.content[0].content[1].attrs.valign, 'middle'); assert.deepEqual(j.content[0].content.map((c) => c.attrs.colwidth), [[180], [90]]);
  say(`${place}: tables pasted from a word processor and spreadsheets keep widths, merged cells, shading and lines`);
}

try {
  await p.goto(BASE + '/dev.html?seed&as=teacher'); await p.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 });

  // ---------------------------------------------------------------- a lesson
  const d = await p.evaluate(async (tasks) => {
    const d = JSON.parse(localStorage.mockdemo), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`; for (const k of Object.keys(JSON.parse(localStorage.getItem('mockfs')))) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    let n = 0; for (const x of tasks) await addTask(d.classId, d.itemId, n++, 'task', x); return d;
  }, [{ title: 'Travel phrasal verbs', instructions: 'Read the table.', content: { type: 'doc', content: [TB(ROWS), P('Now write three sentences.')] } }]);
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`); await p.locator('.task-row').first().click(); await p.locator('.task-frame').first().waitFor(); await p.waitForTimeout(800);
  const rest = p.locator('.lesson-task-surface__preview');
  for (let i = 0; i < 40 && !(await p.locator('.ProseMirror table').first().isVisible()); i++) { if (await rest.isVisible()) await rest.click({ position: { x: 8, y: 8 } }); await p.waitForTimeout(500); }
  await p.waitForTimeout(500);
  ed = await p.evaluate(() => { const e = [...document.querySelectorAll('.ProseMirror')].find((x) => x.querySelector('table')?.getClientRects().length); e.id = 'tables-under-test'; return '#tables-under-test'; });
  await journey('Lesson', { settings: '05-lesson-settings', wide: '08-width-page', fixed: '09-width-fixed-centre', styles: '06-styles-gallery', colours: '07-colours-and-borders', menu: '10-right-click' });
  await pastes('Lesson');

  // Learners and paper get what the teacher sees.
  const out = await p.evaluate(async (ed) => {
    const e = document.querySelector(ed).editor, content = e.getJSON(), { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    return worksheetHtml('Travel phrasal verbs', [{ kind: 'task', task: flattenTask({ title: 'Travel phrasal verbs', instructions: 'Read the table.', content }) }], { header: true, key: false, notes: false, qr: false, paper: 'A4', columns: 1, origin: location.origin, className: 'B1 Evening', accent: '#a6463a' });
  }, ed);
  const paper = await ctx.newPage(); await paper.route('**/a-printed-page', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: out })); await paper.goto(BASE + '/a-printed-page'); await paper.waitForTimeout(1200);
  const onPaper = await paper.locator('table.grid').first().evaluate((x) => { const c = x.rows[0].cells[0], s = getComputedStyle(c); return { w: x.getBoundingClientRect().width / x.closest('.page, body').getBoundingClientRect().width, bg: s.backgroundColor, ink: s.color, line: getComputedStyle(x.rows[1].cells[1]).borderTopColor, cls: x.className }; });
  if (SHOTS) await paper.screenshot({ path: `${SHOTS}/12-paper.png` });
  assert.ok(onPaper.w > 0.8, 'Page width on paper ' + JSON.stringify(onPaper)); assert.equal(onPaper.ink, 'rgb(255, 255, 255)'); assert.notEqual(onPaper.bg, 'rgba(0, 0, 0, 0)'); assert.equal(onPaper.line, 'rgb(164, 71, 59)');
  await paper.close();
  say('Paper: widths, colours and borders print');

  // ---------------------------------------------------------------- a Collab document
  await p.setViewportSize({ width: 1800, height: 1000 });
  await p.goto(BASE + '/archive'); await p.locator('text=+ New').first().click(); await p.click('[role=menuitem]:has-text("Collab document")'); await p.waitForURL(/\/doc\//); await p.locator('.cd-text').waitFor(); await p.waitForTimeout(1500);
  ed = '.cd-text';
  await p.evaluate((c) => document.querySelector('.cd-text').editor.commands.setContent(c, true), { type: 'doc', content: [P('Travel phrasal verbs for the week.'), TB(ROWS), P('After.')] }); await p.waitForTimeout(500);
  await p.getByRole('menuitem', { name: 'View', exact: true }).click(); await p.locator('.document-menu-popup').getByRole('menuitem', { name: 'Page layout', exact: true }).click(); await p.locator('.document-submenu').getByRole('menuitemradio', { name: 'Pages', exact: true }).click(); await p.waitForTimeout(800);
  await journey('Collab', { settings: '04-collab-settings', styles: '11-collab-styles', colours: '11-collab-colours' });
  await pastes('Collab');
  // The size picker, on the toolbar and in the Table menu: a grid to drag over, or the exact size.
  await p.locator('.cd-text p').first().click(); await p.getByRole('button', { name: 'Table', exact: true }).first().click();
  const pop = p.locator('.tp-pop'); await pop.waitFor(); await p.waitForTimeout(400); await inside(pop, 'The size picker'); const size = await box(pop);
  await pop.locator('[data-sz="4 3"]').hover(); assert.match(await pop.locator('.tp-size').innerText(), /^3 × 4/); assert.deepEqual(await box(pop), size, 'the picker keeps its size'); assert.equal(await pop.getByLabel('Columns').inputValue() + ' × ' + await pop.getByLabel('Rows').inputValue(), '3 × 4', 'the boxes say the size of the squares'); await shot('03-size-picker');
  await pop.locator('[data-sz="4 3"]').click(); await p.keyboard.type('First'); assert.equal((await cell(0, 0).innerText()).trim().toLowerCase(), 'first', 'the cursor is in the first cell');
  let j = await json(); assert.deepEqual([j.content.length, j.content[0].content.length, j.content[0].content[0].type, j.attrs.fit], [4, 3, 'tableHeader', 'page']);
  await p.getByRole('menuitem', { name: 'Table', exact: true }).first().click(); await p.locator('.document-menu-popup').getByRole('menuitem', { name: 'Insert table', exact: true }).click(); const sub = p.locator('.document-submenu .tbl-pick'); await sub.waitFor(); await inside(sub, 'The picker in the menu');
  await sub.getByLabel('Columns').fill('7'); await sub.getByLabel('Rows').fill('2'); await sub.getByRole('button', { name: 'Insert' }).click(); await p.waitForTimeout(200);
  const all = await p.evaluate(() => { const out = []; document.querySelector('.cd-text').editor.state.doc.descendants((n) => { if (n.type.name === 'table') out.push([n.childCount, n.firstChild.childCount]); }); return out; });
  assert.ok(all.some(([r, c]) => r === 2 && c === 7), 'the exact size');
  say('Collab: the size picker');
  // Everything is in the shared text: it is there when the document is opened again.
  const was = await p.evaluate(() => JSON.stringify(document.querySelector('.cd-text').editor.getJSON())); await p.waitForTimeout(2500); await p.reload(); await p.locator('.cd-text table').first().waitFor(); await p.waitForTimeout(1200);
  assert.equal(await p.evaluate(() => JSON.stringify(document.querySelector('.cd-text').editor.getJSON())), was, 'tables come back exactly as they were'); say('Collab: tables come back as they were');
  // Its Word, print and PDF files.
  const files = await p.evaluate(async () => {
    const json = document.querySelector('.cd-text').editor.getJSON(), x = await import('/src/collab/export.ts'), { unzipSync, strFromU8 } = await import('/node_modules/fflate/esm/browser.js');
    const xml = strFromU8(unzipSync(new Uint8Array(await (await x.docxBlob(json, 'T')).arrayBuffer()))['word/document.xml']);
    let print = ''; const open = window.open; window.open = () => ({ document: { write: (s) => { print += s; }, close() {} } }); try { await x.printDoc(json, 'T'); } finally { window.open = open; }
    return { xml, print: print.replace(/<script>[\s\S]*?<\/script>/g, '') };
  });
  for (const [re, m] of [[/<w:gridSpan w:val="2"\/>/, 'merged cells'], [/w:fill="4472C4"/, 'shading'], [/w:val="dashed"/, 'lines'], [/<w:gridCol w:w="3000"\/>/, 'widths'], [/<w:tblHeader\/>/, 'the heading row']]) assert.match(files.xml, re, 'Word: ' + m);
  const pr = await ctx.newPage(); await pr.route('**/a-printed-document', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: files.print })); await pr.goto(BASE + '/a-printed-document');
  assert.equal(await pr.locator('table').evaluateAll((l) => l.some((x) => [...x.querySelectorAll('td, th')].some((c) => getComputedStyle(c).backgroundColor === 'rgb(68, 114, 196)'))), true, 'print: shading');
  if (SHOTS) await pr.screenshot({ path: `${SHOTS}/13-collab-print.png`, fullPage: true });
  await pr.close(); say('Collab: Word and print keep the tables');
  assert.deepEqual(errors, []);
  console.log('PASS tables');
} catch (e) { await p.screenshot({ path: process.env.FAIL_SHOT ?? 'test/.tables-fail.png' }).catch(() => {}); console.error(e); process.exitCode = 1; } finally { await browser.close(); }
