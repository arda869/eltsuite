// Edit text in the PDF app, in a real browser: change words, undo, two people, download, search,
// page tools, a scan and a locked file. smoke.mjs runs these; ctx is one browser with one store.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fixture } from './pdf-edit-lib.mjs';

const squash = (t) => t.replace(/[\s\u00ad-]+/g, ' ');
export async function textOf(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise, out = [];
  for (let n = 1; n <= pdf.numPages; n++) out.push((await (await pdf.getPage(n)).getTextContent()).items.map((i) => i.str + (i.hasEOL ? ' ' : '')).join(''));
  return squash(out.join('\n'));
}
export async function seedPdf(p, name, title, members = {}) {
  const b64 = Buffer.from(typeof name === 'string' ? await fixture(name) : name).toString('base64');
  return p.evaluate(async ({ b64, title, members }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const { openPdf, pageSizes, saveFilePdf } = await import('/src/pdf/pdfData.ts');
    const { newSharedDoc } = await import('/src/lib/sharedDocs.ts');
    const pages = await pageSizes(await openPdf(bytes.slice()));
    const id = await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'pdf', title);
    await saveFilePdf(id, bytes, pages);
    if (Object.keys(members).length) { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'sharedDocs', id), { members, memberIds: Object.keys(members) }); }
    return id;
  }, { b64, title, members });
}
export async function openDoc(p, base, id) {
  await p.goto(`${base}/doc/${id}`);
  await p.locator('.pdf-page[data-drawn="1"]').first().waitFor({ timeout: 60000 });
}
// Tiptap says this whenever a saved PDF file is opened (its node view is made while React mounts). It
// is not about these journeys, and was so before Edit text; every other error still counts.
export const known = (s) => { const keep = s.errors.filter((e) => !/flushSync was called from inside a lifecycle method/.test(e)); s.errors.splice(0, s.errors.length, ...keep); return s; };
export const blockWith = (p, words) => p.locator('.pte-block', { has: p.locator(`xpath=self::*[contains(@aria-label, ${JSON.stringify(words)})]`) }).first();
export const editTool = (p) => p.getByRole('radio', { name: 'Edit text', exact: true });
export const records = (p, id) => p.evaluate((id) => { const d = JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}/pdf/edits`]; return d ? JSON.parse(d.edits) : []; }, id);
export async function openBlock(p, words) {
  await blockWith(p, words).click({ timeout: 60000 });
  await p.locator('.pte-box[role=textbox]').waitFor();
  await p.locator('.pte-open:not(.early) .pte-box').waitFor({ timeout: 20000 });
}
export async function download(p) {
  const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), tool(p, 'Download PDF').click()]);
  return new Uint8Array(await readFile(await f.path()));
}
const waitRecords = async (p, id, n) => { for (let i = 0; i < 60; i++) { if ((await records(p, id)).length === n) return; await p.waitForTimeout(250); } assert.equal((await records(p, id)).length, n, 'changes kept with the file'); };
const shotDir = process.env.SHOT_DIR;
export const shot = async (p, n) => { if (shotDir) await p.screenshot({ path: `${shotDir}/${n}.png` }); };
const find = async (p, q) => {
  if (!(await p.locator('.pdff-find-in').count())) await p.getByRole('button', { name: 'Search the PDF' }).click();
  await p.locator('.pdff-find-in').fill(q);
  await p.waitForFunction(() => /of|No matches/.test(document.querySelector('.pdff-find-n')?.textContent || ''), null, { timeout: 30000 });
  return p.locator('.pdff-find-n').innerText();
};

// One teacher changes a worksheet's own words.
export async function editWords(s, base, axe, found) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await seedPdf(p, 'worksheet', 'Daily routines');
  await openDoc(p, base, id);
  await editTool(p).click();
  assert.equal(await editTool(p).getAttribute('aria-checked'), 'true', 'Edit text is chosen');
  await p.locator('.pte-panel').getByText('Don’t use Edit text to hide private details.').waitFor();
  await openBlock(p, 'Maria gets up');
  await p.keyboard.press('Control+End');
  await p.keyboard.type(' She always buys a pączek.');
  await p.locator('.pte-changed ins', { hasText: 'She always buys a pączek.' }).waitFor();
  await shot(p, 'edit-typing');
  if (axe) await axe(p, 'PDF: Edit text', found);
  await p.keyboard.press('Escape');
  await p.locator('.pte-open').waitFor({ state: 'detached', timeout: 20000 });
  await waitRecords(p, id, 1);
  // Bold, and a line taken out.
  await openBlock(p, 'Homework for Monday');
  await p.keyboard.press('Control+a');
  await p.keyboard.type('Homework for Friday');
  await p.keyboard.press('Control+a');
  await p.keyboard.press('Control+b');
  await p.keyboard.press('Escape');
  await waitRecords(p, id, 2);
  await openBlock(p, 'Teacher: Deniz Kaya');
  await p.getByRole('button', { name: 'Delete this text' }).click();
  await waitRecords(p, id, 3);
  assert.equal(await blockWith(p, 'Teacher: Deniz').count(), 0, 'a deleted line is gone');
  // Undo and redo, one change at a time.
  await p.getByRole('button', { name: /^Undo \(/ }).click();
  await waitRecords(p, id, 2);
  await blockWith(p, 'Teacher: Deniz').waitFor();
  await p.keyboard.press('Control+Shift+z');
  await waitRecords(p, id, 3);
  // Too long for its place: said, and made to fit.
  await openBlock(p, 'I always eat fruit');
  await p.keyboard.press('Control+End');
  await p.keyboard.type(' '.concat('I like apples and pears and plums and grapes. '.repeat(4)));
  await p.getByRole('button', { name: 'Make the text fit' }).waitFor({ timeout: 20000 });
  await shot(p, 'edit-too-long');
  await p.getByRole('button', { name: 'Put the old words back' }).click();
  await p.locator('.pte-open').waitFor({ state: 'detached' });
  await waitRecords(p, id, 3);
  await shot(p, 'edit-done');
  // Search, Download and a fresh page all see the new words, and none sees the old.
  assert.match(await find(p, 'pączek'), /1 of 1/);
  assert.match(await find(p, 'Deniz'), /No matches/);
  await p.keyboard.press('Escape');
  const bytes = await download(p), text = await textOf(bytes);
  assert.match(text, /buys a pączek/); assert.match(text, /Homework for Friday/); assert.doesNotMatch(text, /Deniz|Homework for Monday/);
  await openDoc(p, base, id);
  await p.waitForFunction(() => /pączek/.test(document.querySelector('.pdf-words')?.textContent || ''), null, { timeout: 60000 });
  // Lessons, prints and exports ask for the file's bytes without the editor.
  await p.goto(`${base}/archive`);
  const plain = await p.evaluate(async (id) => { const { loadPdf } = await import('/src/pdf/pdfData.ts'); return [...await loadPdf('file:' + id)]; }, id);
  assert.match(await textOf(plain), /buys a pączek/);
  // A copy has the changed words, and its own pages: changing it leaves the first file alone.
  const copy = await p.evaluate(async (id) => { const { doc, getDoc } = await import('/test/mock/firestore.ts'); const { copyFile } = await import('/src/lib/copyFile.ts'); const d = await getDoc(doc({}, 'sharedDocs', id)); return copyFile({ id, ...d.data() }, { uid: 'teacher1', name: 'Arda' }, null, 'Daily routines (copy)'); }, id);
  await openDoc(p, base, copy);
  await editTool(p).click({ timeout: 20000 });
  await openBlock(p, 'Homework for Friday');
  await p.keyboard.press('Control+a'); await p.keyboard.type('Homework for Saturday'); await p.keyboard.press('Escape');
  await waitRecords(p, copy, 3);
  for (let i = 0; i < 40 && !/Saturday/.test(JSON.stringify(await records(p, copy))); i++) await p.waitForTimeout(250);
  assert.ok((await records(p, copy)).some((e) => /Saturday/.test(JSON.stringify(e.runs))));
  assert.doesNotMatch(JSON.stringify(await records(p, id)), /Saturday/);
  // Back to the original.
  await openDoc(p, base, id);
  await editTool(p).click();
  await p.getByRole('button', { name: 'Go back to the original' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Go back to the original' }).click();
  await waitRecords(p, id, 0);
  await blockWith(p, 'Teacher: Deniz').waitFor({ timeout: 20000 });
  assert.match(await textOf(await download(p)), /Deniz Kaya/);
  return known(s);
}

// Two teachers in the same PDF, in different paragraphs; and pages moved under the changes.
export async function editTogether(s, base) {
  const { p, ctx } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'users', 't-lena'), { role: 'teacher', displayName: 'Lena Park', email: 'lena@harbour.example' }); const a = JSON.parse(localStorage.getItem('mockauth')); a['t-lena'] = { uid: 't-lena', email: 'lena@harbour.example', displayName: 'Lena Park', emailVerified: true }; localStorage.setItem('mockauth', JSON.stringify(a)); });
  const id = await seedPdf(p, 'worksheet', 'Shared worksheet', { 't-lena': { name: 'Lena Park', email: 'lena@harbour.example', role: 'edit' } });
  const q = await ctx.newPage();
  await q.setViewportSize({ width: 1440, height: 900 });
  await q.addInitScript(() => sessionStorage.setItem('mockuid', 't-lena'));
  await openDoc(p, base, id);
  await openDoc(q, base, id);
  await editTool(p).click(); await editTool(q).click();
  await openBlock(p, 'Maria gets up');
  await q.locator('.pte-block.busy').waitFor({ timeout: 20000 });
  await shot(q, 'edit-two-people');
  await openBlock(q, 'Homework for Monday');
  await q.keyboard.press('Control+a'); await q.keyboard.type('Homework for Sunday');
  await p.keyboard.press('Control+End'); await p.keyboard.type(' She sings.');
  // Both blocks are still open here. The stand-in database is one store that each tab rewrites whole, so
  // the two saves are let land one after the other; the real one takes them at once.
  await q.keyboard.press('Escape');
  // One or two: on a slow machine the other teacher's typing may have saved itself by now.
  for (let i = 0; i < 60 && (await records(p, id)).length < 1; i++) await p.waitForTimeout(250);
  await p.keyboard.press('Escape');
  await waitRecords(p, id, 2);
  for (const x of [p, q]) await x.waitForFunction(() => { const t = (document.querySelector('.pdf-words')?.textContent || '').replace(/\s+/g, ''); return /Shesings/.test(t) && /HomeworkforSunday/.test(t); }, null, { timeout: 30000 });
  // Undo is your own.
  await q.getByRole('button', { name: /^Undo \(/ }).click();
  await p.waitForFunction(() => { const t = (document.querySelector('.pdf-words')?.textContent || '').replace(/\s+/g, ''); return /Shesings/.test(t) && /HomeworkforMonday/.test(t); }, null, { timeout: 30000 });
  await q.getByRole('button', { name: /^Redo \(/ }).click();
  await waitRecords(p, id, 2);
  // The page is turned: the changes go with it. Undo turns it back, and leaves the changes alone.
  await editTool(p).focus(); await p.getByRole('radio', { name: 'Select' }).click();
  await p.getByRole('button', { name: 'Page 1: more' }).click();
  await p.getByRole('menuitem', { name: 'Turn right' }).click();
  await p.locator('.pdff-busy').waitFor({ state: 'detached', timeout: 60000 });
  await p.waitForFunction(() => /She sings/.test(document.querySelector('.pdf-words')?.textContent || ''), null, { timeout: 60000 });
  const flat = (want) => p.waitForFunction((want) => { const e = document.querySelector('.pdf-pagewrap'); return (e.clientWidth > e.clientHeight) === want && /She sings/.test(document.querySelector('.pdf-words')?.textContent || ''); }, want, { timeout: 60000 });
  await flat(true);
  await p.getByRole('button', { name: /^Undo \(/ }).click(); await flat(false);
  await p.waitForFunction(() => !document.querySelector('.qb-i[aria-label^="Redo"]').disabled);
  await p.getByRole('button', { name: /^Redo \(/ }).click(); await flat(true);
  await waitRecords(p, id, 2);
  // The colleague's own steps were for the page before it was turned, so theirs start afresh.
  assert.ok(await q.getByRole('button', { name: /^Undo \(/ }).isDisabled(), 'nothing to undo across a colleague’s page change');
  const text = await textOf(await download(p));
  assert.match(text, /She sings/); assert.match(text, /Homework for Sunday/); assert.doesNotMatch(text, /Homework for Monday/);
  await q.close();
  return known(s);
}

// Pages whose words can't be changed say so, and a phone only shows the page.
export async function editRefused(s, base, axe, found) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await openDoc(p, base, await seedPdf(p, 'scan', 'A photocopy'));
  await editTool(p).click();
  // A scan is read first; then its lines can be changed, and the panel says what a change does.
  await p.locator('.pte-panel').getByText('Click any line on this scanned page and type.').waitFor({ timeout: 90000 });
  await p.locator('.pte-panel').getByText('On a scan, the old words are still in the picture, under the cover. Don’t use Edit text to hide private details.').waitFor();
  assert.ok(await p.locator('.pte-block:not(.locked)').count() > 0, 'its lines can be clicked');
  await shot(p, 'edit-scan');
  if (axe) await axe(p, 'PDF: Edit text on a scan', found);
  await openDoc(p, base, await seedPdf(p, 'restricted', 'Locked by its maker'));
  await editTool(p).click();
  await p.getByText('Whoever made this PDF has locked it').waitFor({ timeout: 60000 });
  await shot(p, 'edit-restricted');
  const hard = await seedPdf(p, 'hard', 'Awkward page');
  await openDoc(p, base, hard);
  await editTool(p).click();
  await p.locator('.pte-block.locked').first().waitFor({ timeout: 60000 });
  await p.locator('.pte-block.locked').first().click();
  await p.getByRole('alertdialog').getByText(/can’t be changed/).waitFor();
  await p.getByRole('button', { name: 'Got it' }).click();
  assert.equal((await records(p, hard)).length, 0);
  // A letter the page's font doesn't have: said plainly, and drawn in a close match.
  await openBlock(p, 'Plain Windows');
  await p.keyboard.press('Control+End');
  await p.keyboard.type(' Çiğdem agrees.');
  await p.getByText(/doesn’t have .* in its font. We’ve used a close match, Liberation Serif/).waitFor({ timeout: 20000 });
  await shot(p, 'edit-font-note');
  // Everything chosen and typed over: only this block's words, never the page or its boxes.
  await p.keyboard.press('Control+a');
  await p.keyboard.type('Only this block.');
  await p.keyboard.press('Escape');
  await waitRecords(p, hard, 1);
  assert.equal((await records(p, hard))[0].runs.map((r) => r.t).join(''), 'Only this block.');
  await blockWith(p, 'Early morning').waitFor();
  // A busy computer tells the page late where the typing point is. Letters still land where they are typed,
  // through the change of font in the middle of the words, a new line and bold.
  await p.evaluate(() => { window.__late = (e) => e.stopImmediatePropagation(); window.addEventListener('selectionchange', window.__late, true); });
  await openBlock(p, 'Only this block');
  await p.keyboard.press('Control+a');
  await p.keyboard.type('Çiğdem agrees', { delay: 60 });
  await p.keyboard.press('Control+a');
  await p.keyboard.type('One line, then', { delay: 60 });
  await p.keyboard.press('Enter');
  await p.keyboard.type('another for Çiğdem and Maria.', { delay: 60 });
  await p.keyboard.press('Escape');
  await p.locator('.pte-open').waitFor({ state: 'detached', timeout: 20000 });
  const kept = async () => (await records(p, hard)).map((e) => e.runs.map((r) => r.t).join('')).join('|');
  for (let i = 0; i < 40 && (await kept()) === 'Only this block.'; i++) await p.waitForTimeout(250); // the save follows the typing
  assert.equal(await kept(), 'One line, then\nanother for Çiğdem and Maria.');
  await p.evaluate(() => window.removeEventListener('selectionchange', window.__late, true));
  await p.setViewportSize({ width: 390, height: 800 });
  await openDoc(p, base, hard);
  assert.equal(await editTool(p).isVisible(), false, 'a phone shows the page and offers no Edit text');
  return known(s);
}

// The teacher's tools: gaps with their key, the two copies, a header, and an exercise on the board. The
// page stays where it is whatever tool is chosen, and a learner's copy never holds an answer.
// The tools of the pane are one list, and what is chosen stands in its place: back to the list first. The ways to print are
// in Print or download.
const PANE = ['Header and footer', 'Clean up a scan', 'Make gaps', 'Explain words', 'Make a lesson task', 'Show in class', 'Print or download', 'Copies for learners', 'Learner A and B'], WAYS = ['Download PDF', 'Save paper and ink', 'Larger print', 'Smaller file'];
export async function toTools(p) {
  const list = p.locator('.pds-tools'), side = p.locator('.pds-side');
  for (let i = 0; i < 4 && !(await list.isVisible()); i++) {
    const first = side.getByRole('tab').first(), shut = side.getByRole('button', { name: /^Close / }).first(), done = p.getByRole('button', { name: 'Done', exact: true });
    if (await done.isVisible()) await done.click();
    else if (await first.isVisible() && await first.getAttribute('aria-selected') !== 'true') await first.click();
    else if (await shut.isVisible()) await shut.click();
    else await p.keyboard.press('Escape');
    await p.waitForTimeout(250);
  }
  await list.waitFor();
}
export const tool = (p, n) => {
  if (n === 'Edit text') return editTool(p);
  const way = WAYS.includes(n), at = way || PANE.includes(n) ? p.locator('.pds-side').getByRole('button', { name: n, exact: true }) : p.getByRole('button', { name: n, exact: true });
  if (way || PANE.includes(n)) { const click = at.click.bind(at); at.click = async (o) => { if (!(await at.isVisible())) { await toTools(p); if (way) await tool(p, 'Print or download').click(); } await click(o); }; }
  return at;
};
export async function teacherTools(s, base, axe, found) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await seedPdf(p, 'worksheet', 'Daily routines');
  await openDoc(p, base, id);
  await p.locator('.pdff-th').first().waitFor();
  const place = () => p.locator('.pdf-page').first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width].map((v) => Math.round(v * 10) / 10).join(); });
  const at = await place(), still = async (what) => assert.equal(await place(), at, `${what}: the page doesn’t move`);
  if (axe) await axe(p, 'PDF: the screen at rest', found);
  for (const n of ['Highlight', 'Draw', 'Text box', 'Comment on the page', 'Select']) { await p.getByRole('radio', { name: n, exact: true }).click(); await still(n); }
  for (const n of ['Edit text', 'Header and footer', 'Copies for learners', 'Arrange pages', 'Make gaps']) {
    await tool(p, n).click(); await p.waitForTimeout(400);
    if (axe) await axe(p, 'PDF: ' + n, found);
    if (n !== 'Arrange pages' && n !== 'Copies for learners') await still(n);
  }
  // Two gaps: the words leave the page, and the key fills itself.
  for (const w of ['quick', 'station']) await tool(p, 'Make a gap: ' + w).first().click({ timeout: 60000 });
  await p.locator('.pds-key li').nth(1).waitFor({ timeout: 30000 });
  assert.deepEqual((await p.locator('.pds-key li').allInnerTexts()).map((t) => t.replace(/[\s\d]/g, '')), ['quick', 'station'], 'the answer key');
  await still('two gaps');
  if (axe) await axe(p, 'PDF: gaps and their key', found);
  await p.keyboard.press('Escape');
  await tool(p, 'Header and footer').click();
  await p.getByLabel('Unit', { exact: true }).fill('Unit 6: Every day'); await p.keyboard.press('Enter');
  await p.getByLabel('Page number').click();
  // The copies: the learner's has the header and no answer anywhere in the file, the teacher's has them.
  await tool(p, 'Copies for learners').click();
  const save = async (which) => { await p.locator('.pds-two').getByRole('button', { name: 'Download' }).click({ timeout: 60000 }); const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByRole('menuitem', { name: `Download the ${which}’s copy` }).click()]); return new Uint8Array(await readFile(await f.path())); };
  await p.locator('.cps-teacher canvas[data-drawn]').first().waitFor({ timeout: 60000 });
  const learner = await save('learner'), teacher = await save('teacher'), l = await textOf(learner), t = await textOf(teacher);
  assert.doesNotMatch(l, /quick|to the station/); assert.match(l, /breakfast/); assert.match(l, /Unit 6: Every day/);
  assert.match(t, /quick/); assert.match(t, /station/);
  await onlyWords(learner, /quick/);
  await shot(p, 'copies');
  await p.keyboard.press('Escape'); await still('after the copies');
  // On the board, the answers come one at a time.
  await tool(p, 'Show in class').click();
  await p.locator('.sic canvas[data-drawn]').waitFor({ timeout: 60000 });
  if (axe) await axe(p, 'PDF: Show in class', found);
  assert.doesNotMatch(await p.locator('.sic').innerText(), /quick|station/, 'the answers start covered');
  // A clicker’s next button, and → and Space, never show an answer. Only Shift+R does, and H covers it again.
  for (const k of ['PageDown', 'ArrowRight', 'Space', 'Enter', 'r']) await p.keyboard.press(k);
  await p.waitForTimeout(400); assert.doesNotMatch(await p.locator('.sic').innerText(), /quick|station/, 'a clicker shows an answer');
  await p.keyboard.press('Shift+R'); await p.locator('.sic').getByText('quick', { exact: true }).waitFor();
  await p.keyboard.press('h'); await p.locator('.sic').getByText('quick', { exact: true }).waitFor({ state: 'detached' });
  await p.keyboard.press('Shift+R');
  await p.locator('.sic').getByText('quick', { exact: true }).waitFor();
  assert.doesNotMatch(await p.locator('.sic').innerText(), /station/, 'one answer at a time');
  await p.keyboard.press('Escape');
  await p.locator('.sic').waitFor({ state: 'detached' });
  // The same after a reload.
  await openDoc(p, base, id); await tool(p, 'Make gaps').click();
  await p.locator('.pds-key li').nth(1).waitFor({ timeout: 60000 });
  if (axe) {
    await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await p.waitForTimeout(400);
    await axe(p, 'PDF: gaps in the dark', found);
    await p.keyboard.press('Escape'); await axe(p, 'PDF: at rest in the dark', found);
  }
  // A tablet and a phone: nothing runs off the side.
  for (const [w, h] of [[1180, 820], [820, 1180], [390, 800]]) {
    await p.setViewportSize({ width: w, height: h }); await openDoc(p, base, id);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 0, `${w} px wide: ${over} px off the side`);
    if (axe) await axe(p, `PDF: ${w} px wide`, found);
    await shot(p, `screen-${w}`);
  }
  return known(s);
}
// Every stream in the file, opened: the words may not be in any of them, seen or not.
export async function onlyWords(bytes, not) {
  const { PDFDocument, PDFRawStream, decodePDFRawStream, PDFString, PDFHexString } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes), all = [];
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (o instanceof PDFRawStream) { try { all.push(Buffer.from(decodePDFRawStream(o).decode()).toString('latin1')); } catch { /* a picture */ } }
    all.push(o.toString()); if (o instanceof PDFString || o instanceof PDFHexString) all.push(o.decodeText());
  }
  assert.doesNotMatch(all.join('\n'), not, 'no answer anywhere in the learner’s file');
}

// The PDF app's list: pictures of the first pages, and the four ways to start.
export async function pdfList(s, base, axe, found) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  await seedPdf(p, 'worksheet', 'Daily routines');
  await p.goto(`${base}/pdf`);
  await p.getByRole('button', { name: 'Cards', exact: true }).click();
  await p.locator('.af-card .pl-pic img').first().waitFor({ timeout: 60000 });
  const card = p.locator('.af-card', { hasText: 'Daily routines' });
  assert.match(await card.innerText(), /\d pages?/); assert.match(await card.innerText(), /just now/i);
  if (axe) await axe(p, 'PDF: the list', found);
  if (axe) { await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await p.waitForTimeout(400); await axe(p, 'PDF: the list in the dark', found); await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); }
  await p.getByRole('button', { name: 'A list', exact: true }).click(); await p.locator('.af-row').first().waitFor();
  await p.reload(); await p.locator('.af-row').first().waitFor({ timeout: 60000 });
  await p.getByRole('button', { name: 'Cards', exact: true }).click(); await p.locator('.af-card').first().waitFor();
  // Not a PDF: said, by name, and nothing is made.
  await p.getByLabel('Upload a PDF', { exact: true }).last().setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  const said = p.getByRole('dialog').or(p.getByRole('alertdialog')).filter({ hasText: '“notes.pdf”' }).last(); await said.waitFor({ timeout: 30000 });
  await said.getByRole('button').last().click(); await said.waitFor({ state: 'detached' });
  const count = () => p.locator('.qb-n').innerText().then((t) => t.replace(/\s+/g, ' ')), opened = () => p.locator('.pdf-page[data-drawn="1"]').first().waitFor({ timeout: 60000 });
  const file = async (n) => ({ name: n + '.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await fixture(n)) });
  await p.locator('.mk-cards').getByRole('button', { name: /^Join PDFs/ }).click();
  await p.getByLabel('Choose PDFs', { exact: true }).last().setInputFiles([await file('worksheet'), await file('ipa')]);
  if (axe) await axe(p, 'PDF: join', found);
  await p.getByRole('button', { name: 'Join 2 PDFs' }).click(); await opened();
  assert.match(await count(), /^1 of [2-9]/);
  await p.goto(`${base}/pdf`);
  await p.getByRole('button', { name: /^Blank page/ }).click(); await p.getByRole('menuitem', { name: 'Lined' }).click(); await opened();
  assert.equal(await count(), '1 of 1');
  // Dropped anywhere on the list.
  await p.goto(`${base}/pdf`); await p.locator('.mk-cards').waitFor();
  const b64 = Buffer.from(await fixture('worksheet')).toString('base64');
  await p.evaluate((b64) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'dropped.pdf', { type: 'application/pdf' })); for (const t of ['dragenter', 'dragover', 'drop']) document.querySelector('.page-frame').dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: d })); }, b64);
  await opened(); assert.match(await p.locator('.dp-bar').innerHTML(), /dropped/);
  return known(s);
}

// A photo of a page: seen before and after, cleaned, its words read; Undo brings the photo back.
export async function cleanScan(s, base, axe, found) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await seedPdf(p, 'scan', 'A photo');
  await openDoc(p, base, id);
  const info = () => p.evaluate(async (id) => { const { doc, getDoc } = await import('/test/mock/firestore.ts'); const { loadPdf } = await import('/src/pdf/pdfData.ts'); const i = (await getDoc(doc({}, 'sharedDocs', id, 'pdf', 'info'))).data(); const b = await loadPdf('file:' + id, '', i.rev ?? 0); return { pages: i.pages.length, sum: b.reduce((n, v) => (n * 31 + v) >>> 0, 7) }; }, id);
  const was = await info();
  await tool(p, 'Clean up a scan').click();
  await p.locator('.scan-after canvas').waitFor({ timeout: 60000 });
  const line = p.getByRole('slider', { name: 'Where the cleaned page begins' });
  await line.focus(); await p.keyboard.press('ArrowLeft'); assert.equal(await line.getAttribute('aria-valuenow'), '45');
  const b = await line.boundingBox(); await p.mouse.move(b.x + 22, b.y + 22); await p.mouse.down(); await p.mouse.move(b.x - 78, b.y + 22, { steps: 4 }); await p.mouse.up();
  assert.ok(Number(await line.getAttribute('aria-valuenow')) < 40, 'the line follows the pointer');
  if (axe) await axe(p, 'PDF: Clean up a scan', found);
  const sent = []; p.on('request', (r) => { if (r.method() !== 'GET' && !/^(blob|data):/.test(r.url())) sent.push(r.url()); });
  await tool(p, 'Clean up this page').click();
  await p.locator('.scan-layer').waitFor({ state: 'detached', timeout: 60000 });
  await p.locator('.ocr-word').first().waitFor({ timeout: 120000 });
  const now = await info(); assert.equal(now.pages, was.pages); assert.notEqual(now.sum, was.sum);
  assert.deepEqual(sent, [], 'the page is sent nowhere');
  // The panel closes when the page is saved, and the buttons above move with it: press Undo once it has.
  await p.locator('.pds-panel[aria-label="Clean up a scan"]').waitFor({ state: 'detached', timeout: 60000 });
  await p.locator('.qb-i[aria-label^="Undo"]').click();
  // The photo from before is read by itself again, so its words may be back at once: what counts is the file.
  await p.waitForFunction(() => !document.querySelector('.qb-i[aria-label^="Redo"]').disabled, null, { timeout: 60000 }).catch(async (e) => {
    const seen = await p.evaluate(() => ({ undoOff: document.querySelector('.qb-i[aria-label^="Undo"]')?.disabled, redoOff: document.querySelector('.qb-i[aria-label^="Redo"]')?.disabled, words: document.querySelectorAll('.ocr-word').length, says: [...document.querySelectorAll('[role="status"], [role="alert"], [role="dialog"]')].map((x) => x.innerText.slice(0, 160)).filter(Boolean) }));
    throw Error(`Undo didn’t finish: ${JSON.stringify(seen)}, file ${JSON.stringify(await info())}, before ${JSON.stringify(was)}. ${e.message}`);
  });
  assert.deepEqual(await info(), was, 'Undo brings back the very same file');
  return known(s);
}
