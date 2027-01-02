// What a teacher met while using PDFs with a class: an Undo that undid something else, a turned page on the board, a long
// answer cut off, a highlight left behind, a new question that took hold of an old one, and Follow me. For test/smoke.mjs.
import assert from 'node:assert/strict';
import { known, openBlock, openDoc, seedPdf, tool } from './pdf-edit-journey.mjs';
import { pagesPdf } from './pdf-pages-journey.mjs';

const shot = async (p, n) => { if (process.env.SHOT_DIR) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SHOT_DIR}/${n}.png` }); } };
const until = async (what, say) => { for (let i = 0; i < 80; i++) { if (await what()) return; await new Promise((r) => setTimeout(r, 250)); } assert.fail(typeof say === 'function' ? await say() : say); };
const items = (p, type) => p.evaluate((type) => { const out = []; document.querySelector('.pdf-doc').editor.state.doc.firstChild.forEach((n) => { if (n.type.name === type) out.push({ ...n.attrs, words: n.textContent }); }); return out; }, type);
const word = (p, text, page = 0) => p.evaluate(({ page, text }) => { const w = document.createTreeWalker(document.querySelectorAll('.pdf-pagewrap')[page].querySelector('.textLayer'), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const at = n.data.indexOf(text); if (at < 0) continue; const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + text.length); const b = r.getBoundingClientRect(); return { l: b.left, r: b.right, y: (b.top + b.bottom) / 2 }; } return null; }, { page, text });
const LONG = ['at seven o’clock in the morning', 'at seven in the morning', 'seven o’clock'];

export async function teachersPages(s, base, axe, found) {
  const { p } = s;
  await p.setViewportSize({ width: 1366, height: 768 });
  const id = await seedPdf(p, await pagesPdf(3), 'Three sheets'); await openDoc(p, base, id); await until(() => word(p, 'row3'), 'the words of the page are there');
  // The teacher's own PDF moves with the wheel, Page Down, End and Home, on a laptop and on a tablet either way up.
  for (const [width, height] of [[1366, 768], [1180, 820], [820, 1180]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(700); const what = `${width}×${height}`, end = () => p.evaluate(() => Math.round([...document.querySelectorAll('.pdf-pagewrap')].at(-1).getBoundingClientRect().bottom)), still = async () => { for (let was = NaN, now; (now = await end()) !== was; was = now) await p.waitForTimeout(250); return end(); };
    const a = await still(), pg = await p.locator('.pdf-pagewrap').first().boundingBox(); await p.mouse.move(pg.x + pg.width / 2, height / 2); await p.mouse.wheel(0, 200); const b = await still(); assert.ok(b < a - 100, `${what}: the wheel`);
    await p.keyboard.press('PageDown'); const c = await still(); assert.ok(c < b - 100, `${what}: Page Down`); await p.keyboard.press('End'); assert.ok(await still() <= height, `${what}: End`); await p.keyboard.press('Home'); assert.ok(Math.abs(await still() - a) < 40, `${what}: Home`);
  }
  await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(700);
  await p.getByRole('radio', { name: 'Highlight', exact: true }).click(); const top0 = (await p.locator('.pdf-pagewrap').first().boundingBox()).y; await p.keyboard.press('PageDown'); await until(async () => (await p.locator('.pdf-pagewrap').first().boundingBox()).y < top0 - 100, 'Page Down after choosing a tool'); await p.keyboard.press('Home'); await until(async () => Math.abs((await p.locator('.pdf-pagewrap').first().boundingBox()).y - top0) < 40, 'and Home'); await p.getByRole('radio', { name: 'Select', exact: true }).click();
  // A highlight goes with its words when the ones before them change.
  const a = await word(p, 'these', 0), row = await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.pdf-pagewrap .textLayer'), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) if (/row3 /.test(n.data)) { const r = document.createRange(), at = n.data.indexOf('these words'); r.setStart(n, at); r.setEnd(n, at + 11); const b = r.getBoundingClientRect(); return { l: b.left, r: b.right, y: (b.top + b.bottom) / 2 }; } }); void a;
  await p.getByRole('radio', { name: 'Highlight', exact: true }).click(); await p.mouse.move(row.l + 3, row.y); await p.mouse.down(); await p.mouse.move(row.r - 3, row.y, { steps: 5 }); await p.mouse.up();
  await until(async () => (await items(p, 'pdfMark')).length === 1, 'a highlight'); const [was] = await items(p, 'pdfMark');
  await tool(p, 'Edit text').click(); await openBlock(p, 'row3'); await p.keyboard.press('Home'); await p.keyboard.type('And now a longer start: ');
  await until(async () => { const [m] = await items(p, 'pdfMark'); return m.x > was.x + .1; }, 'the highlight moved with its words'); await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
  const held = async () => { const [m] = await items(p, 'pdfMark'), pg = await p.locator('.pdf-pagewrap').first().boundingBox(), t = await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.pdf-pagewrap .textLayer'), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) if (/these words/.test(n.data) && /row3|longer/.test(n.data)) { const r = document.createRange(), at = n.data.indexOf('these words'); r.setStart(n, at); r.setEnd(n, at + 11); const b = r.getBoundingClientRect(); return { l: b.left, r: b.right }; } return null; }); return t && Math.abs(pg.x + m.x * pg.width - t.l) < 8 && Math.abs(pg.x + (m.x + m.w) * pg.width - t.r) < 8; };
  await until(held, 'and is on them'); await shot(p, 'highlight-follows');
  await p.getByRole('radio', { name: 'Select', exact: true }).click();
  // A gap with long answers shows them whole, and a new question close to it is a new box.
  await p.evaluate((answers) => { const ed = document.querySelector('.pdf-doc').editor; ed.commands.insertContentAt(ed.state.doc.firstChild.nodeSize - 1, { type: 'pdfBox', attrs: { page: 0, x: .66, y: .3, w: .18, h: .024, fs: 12 }, content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'long1', answers } }] }] }); ed.commands.setTextSelection(1); }, LONG);
  const chip = p.locator('.pdf-box .gap-chip').first(); await chip.waitFor(); await p.waitForTimeout(800);
  const fit = () => chip.evaluate((c) => { const b = c.closest('.pdf-box').getBoundingClientRect(), pg = c.closest('.pdf-stack').getBoundingClientRect(); return { cut: c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1, in: b.left >= pg.left && b.right <= pg.right, words: c.textContent, w: b.width, at: [b.left, b.bottom] }; });
  await until(async () => { const f = await fit(); return !f.cut && f.in && f.words === LONG.join(' / '); }, async () => `the answers are whole: ${JSON.stringify(await fit())}`); await shot(p, 'long-answer');
  const first = (await items(p, 'pdfBox'))[0];
  await p.getByRole('button', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: 'Question' }).click(); await p.getByRole('menuitem', { name: /^Gap/ }).first().click();
  const b = await p.locator('.pdf-box').first().boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height + 4);
  await until(async () => (await items(p, 'pdfBox')).length === 2, 'a second box'); await p.keyboard.type('her brother'); assert.deepEqual((await items(p, 'pdfBox'))[0], first, 'the first box is where it was');
  await until(async () => p.evaluate(() => JSON.stringify(document.querySelector('.pdf-doc').editor.getJSON()).includes('her brother')), 'what was typed is in the new box'); await p.keyboard.press('Enter');
  // The question stays on: the next click makes another, with no menu. Escape ends it, also from the answer being written, and then a click on the page makes nothing.
  await until(async () => !(await p.locator('.pdf-box input:focus').count()), 'the answer is in'); const pg1 = await p.locator('.pdf-pagewrap').first().boundingBox(), more = [pg1.x + pg1.width * .75, pg1.y + pg1.height * .42];
  await p.mouse.click(...more); await until(async () => (await items(p, 'pdfBox')).length === 3, 'the next click makes a third box'); await p.keyboard.type('my sister'); await until(async () => p.evaluate(() => JSON.stringify(document.querySelector('.pdf-doc').editor.getJSON()).includes('my sister')), 'its answer goes in it'); await shot(p, 'question-stays-on');
  await p.keyboard.press('Escape'); await until(() => p.evaluate(() => !document.querySelector('.pdf-doc').editor.storage.pdfBlock.pending), 'Escape ends it'); await p.mouse.click(more[0], pg1.y + pg1.height * .48); await p.waitForTimeout(600); assert.equal((await items(p, 'pdfBox')).length, 3, 'no box after Escape');
  await until(async () => { if ((await items(p, 'pdfBox')).length === 2) return true; await p.locator('.pds-quick').getByRole('button', { name: /^Undo/ }).click(); return false; }, 'Undo takes the last box away'); await p.locator('.pdf-box .gap-chip').last().click();
  const names = p.locator('.el-tabs [role=tab]'); assert.ok(await names.count() > 1); assert.deepEqual(await names.evaluateAll((l) => l.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent)), [], 'no tab is cut'); await shot(p, 'tabs');
  if (axe) await axe(p, 'PDF: a question beside another', found);
  // Print or download: the copies come first, and the words say whether the answers are in the whole PDF.
  const words = () => p.locator('.pds-panel .pds-lead').innerText(), key = (on) => p.evaluate((on) => { const ed = document.querySelector('.pdf-doc').editor; if (on) ed.commands.insertContentAt(ed.state.doc.firstChild.nodeSize - 1, { type: 'pdfBox', attrs: { page: 0, x: .1, y: .8, w: .3, key: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Key: at seven' }] }] }); }, on);
  await p.evaluate(() => { const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__name = this.download; click.call(this); }; });
  await tool(p, 'Print or download').click(); assert.match(await words(), /everything you’ve added and the answers\.$/); assert.deepEqual((await p.locator('.pds-panel .btn:not(.link)').evaluateAll((l) => l.slice(0, 5).map((x) => x.getAttribute('aria-label') ?? x.textContent.trim()))), ['Print the learner’s copy', 'Download the learner’s copy', 'Print the teacher’s copy', 'Download the teacher’s copy', 'Print'], 'the copies are first');
  for (const who of ['learner', 'teacher']) { const b = p.getByRole('button', { name: `Download the ${who}’s copy` }); await until(() => b.isEnabled(), 'the copy can be made'); await Promise.all([p.waitForEvent('download', { timeout: 60000 }), b.click()]); assert.equal(await p.evaluate(() => window.__name), `Three sheets (${who}’s copy).pdf`); }
  await key(true); const sw = p.getByRole('checkbox', { name: /With the answer key/ }); await sw.waitFor(); await shot(p, 'print-copies-first'); if (axe) await axe(p, 'PDF: Print or download with the copies first', found); await sw.click(); await until(async () => /except the answers\.$/.test(await words()), 'the words follow the switch'); await sw.click(); await until(async () => /and the answers\.$/.test(await words()), 'and back'); await p.evaluate(() => document.querySelector('.pdf-doc').editor.commands.undo()); await sw.waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'See both copies and choose their pages' }).click(); await p.locator('.cps-teacher canvas[data-drawn]').first().waitFor({ timeout: 90000 }); await p.keyboard.press('Escape');
  // Both copies have their own names, and the teacher's has the answers in red.
  await tool(p, 'Copies for learners').click(); await p.locator('.cps-teacher canvas[data-drawn]').first().waitFor({ timeout: 90000 }); await shot(p, 'copies-long-answer');
  assert.ok(await p.locator('.cps-teacher canvas').first().evaluate((c) => { const g = c.getContext('2d').getImageData(c.width * .3, c.height * .27, c.width * .68, c.height * .12).data; let red = 0; for (let i = 0; i < g.length; i += 4) if (g[i] - g[i + 1] > 40 && g[i] - g[i + 2] > 40) red++; return red > 20; }), 'the answers are red');
  // (A test browser without a UTF-8 locale calls any file with a curly quote “download”, so the name asked for is what is read.)
  for (const who of ['learner', 'teacher']) { await p.locator('.pds-two').getByRole('button', { name: 'Download' }).click(); await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByRole('menuitem', { name: `Download the ${who}’s copy` }).click()]); assert.equal(await p.evaluate(() => window.__name), `Three sheets (${who}’s copy).pdf`); }
  await p.keyboard.press('Escape');
  // “Page 3 deleted.” has Undo for that, and goes once something else was done.
  const menu = async (n, what) => { await p.locator('.pdff-th').nth(n).hover(); await p.getByRole('button', { name: `Page ${n + 1}: more` }).click(); await p.getByRole('menuitem', { name: what, exact: true }).click(); }, sizes = () => p.evaluate(() => document.querySelector('.pdf-doc').editor.state.doc.firstChild.attrs.pages.map((x) => (x.w > x.h ? 'wide' : 'tall')).join()), says = p.locator('.undo-toast', { hasText: 'deleted' });
  await menu(2, 'Delete page'); await says.waitFor({ timeout: 60000 }); assert.equal(await sizes(), 'tall,tall'); await says.getByRole('button', { name: 'Undo' }).click(); await until(async () => await sizes() === 'tall,tall,tall', 'Undo brings the page back'); await p.waitForTimeout(1500);
  await menu(2, 'Delete page'); await says.waitFor({ timeout: 60000 }); await menu(1, 'Turn right'); await until(async () => await sizes() === 'tall,wide', 'page 2 is turned');
  await says.waitFor({ state: 'detached', timeout: 2500 }).catch(() => assert.fail('the notice stayed: its Undo would undo the turn')); await p.waitForTimeout(1500);
  // The turned page on the board is all there.
  await p.locator('.pdff-th').nth(1).click(); await p.waitForTimeout(600); await tool(p, 'Show in class').click(); await p.locator('.sic canvas[data-drawn]').waitFor({ timeout: 60000 }); await until(async () => /Page 2/.test(await p.locator('.sic-t').innerText()), async () => 'page 2 is shown: ' + await p.locator('.sic-t').innerText());
  const on = await p.evaluate(() => { const c = document.querySelector('.sic-page').getBoundingClientRect(), v = document.querySelector('.sic-stage').getBoundingClientRect(); return { in: c.top >= v.top && c.bottom <= v.bottom + 1, shape: c.width / c.height }; }); assert.ok(on.in && on.shape > 1.3 && on.shape < 1.5, `the whole page: ${JSON.stringify(on)}`); await shot(p, 'show-turned');
  return known(s);
}

/** Follow me: a learner's PDF goes to the teacher's page; they can look about in between, and aren't moved while they write. */
export async function followInPdf(s, base, axe, found) {
  const { p, ctx, demo } = s, C = `classes/${demo.classId}`, bytes = Buffer.from(await pagesPdf(3)).toString('base64');
  await p.evaluate(async ({ b64, C, demo }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { openPdf, pageSizes, saveClassPdf } = await import('/src/pdf/pdfData.ts'), pages = await pageSizes(await openPdf(bytes.slice())), media = await saveClassPdf(demo.classId, bytes, pages, 'Three sheets');
    const f = JSON.parse(localStorage.mockfs), at = Object.keys(f).filter((k) => k.startsWith(`${C}/items/${demo.itemId}/tasks/`) && k.split('/').length === 6 && f[k].kind !== 'section' && f[k].content).sort((a, b) => f[a].order - f[b].order)[0];
    const { doc, updateDoc } = await import('/test/mock/firestore.ts');
    await updateDoc(doc({}, at), { title: 'Three sheets', content: { type: 'doc', content: [{ type: 'pdfBlock', attrs: { src: 'media:' + media, pages, title: 'Three sheets', inLesson: true, first: 0 }, content: [{ type: 'pdfBox', attrs: { page: 1, x: .6, y: .2, w: .3, h: .03, fs: 12 }, content: [{ type: 'paragraph', content: [{ type: 'gap', attrs: { id: 'fg', answers: ['yes'] } }] }] }] }] } });
  }, { b64: bytes, C, demo });
  await p.setViewportSize({ width: 1366, height: 768 }); await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.locator('.task-list .task-row').first().waitFor(); await shot(p, 'follow-start'); await p.locator('.task-list').getByText('Three sheets').first().click(); await p.getByRole('button', { name: 'Teach live', exact: true }).first().click(); await p.getByText('Follow me: on').waitFor();
  const m = await ctx.newPage(); await m.setViewportSize({ width: 1180, height: 820 }); await m.goto(base + '/dev.html?as=Mia'); await m.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 60000 }); const later = m.getByRole('button', { name: 'Later', exact: true }); await m.addLocatorHandler(later, (b) => b.click());
  await m.goto(`${base}/learn/${demo.itemId}`); for (const q of [p, m]) await q.locator('.frame-body .pdf-page[data-drawn="1"]').first().waitFor({ timeout: 60000 });
  // Which page is at the middle of what is in view.
  const mid = (q) => q.evaluate(() => { const s = document.querySelector('.frame-body .pdf-stack'); let e = s.parentElement; while (e && !(e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; const r = (e ?? document.documentElement).getBoundingClientRect(), y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2; return [...s.querySelectorAll('.pdf-pagewrap')].findIndex((x) => x.getBoundingClientRect().bottom >= y) + 1; });
  const wheel = async (q, by) => { const b = await q.locator('.frame-body').first().boundingBox(); await q.mouse.move(b.x + b.width / 2, b.y + 200); await q.mouse.wheel(0, by); };
  const lead = async (n) => { await p.bringToFront(); for (let i = 0; i < 40 && await mid(p) !== n; i++) { await wheel(p, await mid(p) < n ? 220 : -220); await p.waitForTimeout(120); } assert.equal(await mid(p), n); };
  assert.equal(await mid(m), 1); await lead(2); await until(async () => await mid(m) === 2, 'Mia goes to page 2'); await shot(p, 'follow-teacher'); await m.bringToFront(); await shot(m, 'follow-learner'); if (axe) { await axe(m, 'Follow me: the learner at a PDF', found); await p.bringToFront(); await axe(p, 'Follow me: the teacher at a PDF', found); await m.bringToFront(); }
  await wheel(m, -2500); await m.waitForTimeout(900); assert.equal(await mid(m), 1, 'she can look at page 1 by herself'); await lead(3); await until(async () => await mid(m) === 3, 'and goes to page 3 with the teacher');
  await lead(2); await until(async () => await mid(m) === 2, 'and back to page 2'); await m.bringToFront(); await m.locator('.pdf-ans-in').first().click(); await m.keyboard.type('yes'); await lead(1); await m.waitForTimeout(1500); assert.equal(await mid(m), 2, 'she is writing, so her page stays');
  return known(s);
}
