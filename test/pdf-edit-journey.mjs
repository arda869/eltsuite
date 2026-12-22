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
  const b64 = Buffer.from(await fixture(name)).toString('base64');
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
const known = (s) => { const keep = s.errors.filter((e) => !/flushSync was called from inside a lifecycle method/.test(e)); s.errors.splice(0, s.errors.length, ...keep); return s; };
export const blockWith = (p, words) => p.locator('.pte-block', { has: p.locator(`xpath=self::*[contains(@aria-label, ${JSON.stringify(words)})]`) }).first();
export const editTool = (p) => p.getByRole('radio', { name: 'Edit text' });
export const records = (p, id) => p.evaluate((id) => { const d = JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}/pdf/edits`]; return d ? JSON.parse(d.edits) : []; }, id);
export async function openBlock(p, words) {
  await blockWith(p, words).click({ timeout: 60000 });
  await p.locator('.pte-box[role=textbox]').waitFor();
  await p.locator('.pte-open:not(.early) .pte-box').waitFor({ timeout: 20000 });
}
export async function download(p) {
  const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByRole('button', { name: 'Download PDF' }).click()]);
  return new Uint8Array(await readFile(await f.path()));
}
const waitRecords = async (p, id, n) => { for (let i = 0; i < 60; i++) { if ((await records(p, id)).length === n) return; await p.waitForTimeout(250); } assert.equal((await records(p, id)).length, n, 'changes kept with the file'); };
const shotDir = process.env.SHOT_DIR;
const shot = async (p, n) => { if (shotDir) await p.screenshot({ path: `${shotDir}/${n}.png` }); };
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
  await p.keyboard.press('w');
  assert.equal(await editTool(p).getAttribute('aria-checked'), 'true', 'W chooses Edit text');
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
  await p.getByRole('button', { name: /^Undo/ }).click();
  await waitRecords(p, id, 2);
  await blockWith(p, 'Teacher: Deniz').waitFor();
  await p.keyboard.press('Control+Shift+z');
  await waitRecords(p, id, 3);
  // Too long for its place: said, and made to fit.
  await openBlock(p, 'I always eat fruit');
  await p.keyboard.press('Control+End');
  await p.keyboard.type(' '.concat('I like apples and pears and plums and grapes. '.repeat(4)));
  await p.getByRole('button', { name: 'Make it fit' }).waitFor({ timeout: 20000 });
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
  await waitRecords(p, id, 1);
  await p.keyboard.press('Escape');
  await waitRecords(p, id, 2);
  for (const x of [p, q]) await x.waitForFunction(() => { const t = (document.querySelector('.pdf-words')?.textContent || '').replace(/\s+/g, ''); return /Shesings/.test(t) && /HomeworkforSunday/.test(t); }, null, { timeout: 30000 });
  // Undo is your own.
  await q.getByRole('button', { name: /^Undo/ }).click();
  await p.waitForFunction(() => { const t = (document.querySelector('.pdf-words')?.textContent || '').replace(/\s+/g, ''); return /Shesings/.test(t) && /HomeworkforMonday/.test(t); }, null, { timeout: 30000 });
  await q.getByRole('button', { name: /^Redo/ }).click();
  await waitRecords(p, id, 2);
  // The page is turned: the changes go with it, and Undo doesn't reach back past it.
  await editTool(p).focus(); await p.getByRole('radio', { name: 'Select' }).click();
  await p.getByRole('button', { name: 'Page 1: more' }).click();
  await p.getByRole('menuitem', { name: 'Turn right' }).click();
  await p.locator('.pdff-busy').waitFor({ state: 'detached', timeout: 60000 });
  await p.waitForFunction(() => /She sings/.test(document.querySelector('.pdf-words')?.textContent || ''), null, { timeout: 60000 });
  assert.ok(await p.getByRole('button', { name: /^Undo/ }).isDisabled(), 'nothing to undo across a page change');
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
  await p.getByText('This page is a picture of a page, so its words can’t be changed yet.').waitFor({ timeout: 60000 });
  await p.locator('.pte-panel').getByRole('button', { name: 'Add a text box' }).waitFor();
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
