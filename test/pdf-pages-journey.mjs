// The pages of the PDF app, as teachers and learners use them: choosing words, changing what was made, going to a page,
// what the small pictures show, and doing it all from the keyboard. smoke.mjs runs these.
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { blockWith, editTool, known, openBlock, openDoc, seedPdf, shot, textOf, toTools } from './pdf-edit-journey.mjs';
import { MIA, withMia } from './pdf-questions.mjs';

const tool = (p, name) => p.locator('.pds-quick').getByRole('radio', { name, exact: true });
const until = async (what, say) => { for (let i = 0; i < 40; i++) { if (await what()) return; await new Promise((r) => setTimeout(r, 200)); } assert.fail(say); };
const items = (p, type) => p.evaluate((type) => { const out = []; document.querySelector('.pdf-doc').editor.state.doc.firstChild.forEach((n) => { if (!type || n.type.name === type) out.push({ type: n.type.name, ...n.attrs, words: n.textContent }); }); return out; }, type);
const chosen = (p) => p.evaluate(() => window.getSelection().toString().replace(/\s+/g, ' ').trim());
export async function pagesPdf(count) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (let n = 0; n < count; n++) { const page = doc.addPage([595, 842]); for (let i = 0; i < 20; i++) page.drawText(`Sheet${n + 1} row${i + 1} learners read these words aloud`, { x: 60, y: 760 - i * 34, size: 14, font }); }
  return doc.save();
}
/** Where a word of a page is on the screen. */
const word = (p, page, text) => p.evaluate(({ page, text }) => { const w = document.createTreeWalker(document.querySelectorAll('.pdf-pagewrap')[page].querySelector('.textLayer'), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const at = n.data.indexOf(text); if (at < 0) continue; const r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + text.length); const b = r.getBoundingClientRect(); return { l: b.left, r: b.right, x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, t: b.top, b: b.bottom }; } return null; }, { page, text });
const drag = async (p, a, z) => { await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 4 }); await p.mouse.move(z.x, z.y, { steps: 4 }); await p.mouse.up(); };
const start = async (s, count, title) => { const { p } = s; await p.setViewportSize({ width: 1440, height: 900 }); const id = await seedPdf(p, await pagesPdf(count), title); await openDoc(p, s.base, id); await p.locator('.pdf-doc[contenteditable="true"]').waitFor(); await until(() => word(p, 0, 'row1'), 'the words of the page are there'); return id; };

/** Select chooses the page's words; the same menu offers what to do with them; an empty place chooses nothing. */
export async function wordsOnPage(s, base) {
  const { p } = s; s.base = base;
  await start(s, 2, 'Words');
  const a = await word(p, 0, 'row2'), z = await word(p, 0, 'aloud');
  await drag(p, a, { x: (await word(p, 0, 'words')).x, y: a.y });
  assert.equal(await chosen(p), 'row2 learners read these words', 'a drag chooses whole words, in order');
  const copied = await p.evaluate(() => { let t = ''; const f = (e) => { t = e.clipboardData.getData('text/plain') || window.getSelection().toString(); }; document.addEventListener('copy', f, { once: true }); document.execCommand('copy'); return t; });
  assert.match(copied, /row2 learners read these words/);
  // The right-click menu, on those words.
  await p.mouse.click(a.x, a.y, { button: 'right' });
  assert.deepEqual((await p.getByRole('menu').getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n')[0].trim()), ['Copy', 'Highlight', 'Comment', 'Edit text']);
  await shot(p, 'pdf-words-menu');
  await p.getByRole('menuitem', { name: 'Highlight' }).click();
  await until(async () => (await items(p, 'pdfMark')).length === 1, 'the words are highlighted');
  // An empty place: nothing is chosen, here or on another page, and the page stays where it is.
  const page = await p.locator('.pdf-pagewrap').first().boundingBox();
  await p.mouse.click(page.x + page.width * 0.97, page.y + 30); await p.waitForTimeout(300);
  assert.equal(await p.locator('.pdf-mark.on, .pdf-box.on, .pdf-ink-node.on').count(), 0); assert.equal(await chosen(p), '');
  assert.ok(await p.locator('.pds-tools').isVisible(), 'the pane shows the tools again');
  // Twice for a word, three times for its line; a highlight is no obstacle.
  await p.mouse.dblclick(a.x, a.y); assert.equal(await chosen(p), 'row2');
  await p.waitForTimeout(600); await p.mouse.click(a.x, a.y, { clickCount: 3 }); assert.match(await chosen(p), /^Sheet1 row2 .*aloud$/);
  // Words over two lines are one highlight.
  await p.waitForTimeout(600); const c = await word(p, 0, 'row5'), d = await word(p, 0, 'row6');
  await drag(p, c, d); await tool(p, 'Highlight').click();
  await until(async () => (await items(p, 'pdfMark')).length === 3, 'one more highlight, over two lines');
  // Comment, on words.
  const e = await word(p, 0, 'row9'); await p.mouse.click(e.x, e.y, { button: 'right' }); assert.equal(await chosen(p), 'row9');
  await p.getByRole('menuitem', { name: 'Comment' }).click();
  await p.locator('.cx-pop textarea').fill('Say this one twice.'); await p.keyboard.press('Enter');
  await p.locator('.cx-dot').waitFor();
  // Edit text opens the words that were pressed.
  const f = await word(p, 0, 'row12'); await p.mouse.click(f.x, f.y, { button: 'right' });
  await p.getByRole('menuitem', { name: 'Edit text' }).click();
  await p.locator('.pte-box[role=textbox]').waitFor({ timeout: 60000 });
  assert.match(await p.locator('.pte-box[role=textbox]').innerText(), /row12/);
  void z;
  return known(s);
}

/** What was made can be changed: a highlight over two lines is one, a drawing has a colour and a thickness. */
export async function changeWhatIsMade(s, base) {
  const { p } = s; s.base = base;
  await start(s, 1, 'Change it');
  await tool(p, 'Highlight').click();
  await drag(p, await word(p, 0, 'row3'), await word(p, 0, 'row4'));
  await until(async () => (await items(p, 'pdfMark')).length === 2, 'two lines');
  await tool(p, 'Select').click();
  const a = await word(p, 0, 'row4'); await p.mouse.click(a.l + 2, a.y);
  // The pane's first tab names what is chosen, and the pane holds its settings.
  const pane = async (name, del) => { await p.locator('.pds-side').getByRole('tab', { name, exact: true, selected: true }).waitFor(); await p.locator('.pds-side').getByRole('button', { name: del }).waitFor(); };
  await pane('Highlight', 'Delete the highlight');
  assert.equal(await p.locator('.pdf-mark.on').count(), 2, 'both lines are chosen');
  await p.locator('.pds-side').getByRole('radio', { name: 'Pink' }).click();
  await until(async () => (await items(p, 'pdfMark')).every((m) => m.color === 'pink'), 'both lines change colour');
  await shot(p, 'pdf-highlight-chosen');
  // A drawing.
  await tool(p, 'Draw').click();
  await p.locator('.pds-side').getByRole('radio', { name: 'Red' }).click();
  const g = await p.locator('.pdf-pagewrap').first().boundingBox(), at = (x, y) => ({ x: g.x + g.width * x, y: g.y + g.height * y });
  await drag(p, at(0.7, 0.1), at(0.9, 0.12));
  await tool(p, 'Select').click();
  await p.mouse.click(at(0.8, 0.11).x, at(0.8, 0.11).y);
  await pane('Drawing', 'Delete the drawing');
  assert.equal((await items(p, 'pdfInk'))[0].color, 'red');
  await p.locator('.pds-side').getByRole('radio', { name: 'Green' }).click(); await p.locator('.pds-side').getByRole('radio', { name: 'Thick', exact: true }).click();
  await until(async () => { const [i] = await items(p, 'pdfInk'); return i.color === 'green' && i.t === 2.2; }, 'the drawing changed');
  await p.locator('.pds-side').getByRole('button', { name: 'Delete the drawing' }).click();
  await until(async () => !(await items(p, 'pdfInk')).length, 'and is gone');
  // The whole highlight goes with one key, and comes back with one Undo.
  await p.mouse.click(a.l + 2, a.y); await p.locator('.pdf-mark.on').first().waitFor();
  await p.keyboard.press('Delete'); await until(async () => !(await items(p, 'pdfMark')).length, 'both lines are gone');
  await p.keyboard.press('Control+z'); await until(async () => (await items(p, 'pdfMark')).length === 2, 'both are back');
  return known(s);
}

/** Text box and Comment stay on; a box moves by its edge, and its words stand where they were clicked. */
export async function toolsStayOn(s, base) {
  const { p } = s; s.base = base;
  await start(s, 6, 'Six pages');
  await tool(p, 'Text box').click();
  const g = await p.locator('.pdf-pagewrap').first().boundingBox(), a = await word(p, 0, 'row1');
  await p.mouse.click(g.x + g.width * 0.75, a.b);
  await p.keyboard.type('One'); await p.locator('.pdf-box', { hasText: 'One' }).waitFor();
  const line = await p.evaluate(() => { const n = document.querySelector('.pdf-box-body p').firstChild, r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); return { l: b.left, b: b.bottom, h: b.height }; });
  assert.ok(Math.abs(line.b - a.b) < line.h * 0.4, `the words stand on the line that was clicked: ${line.b} and ${a.b}`);
  assert.ok(Math.abs(line.l - (g.x + g.width * 0.75)) < 6, 'the first letter is where the click was');
  assert.equal(await tool(p, 'Text box').getAttribute('aria-checked'), 'true');
  // An empty box is never left behind.
  await p.mouse.click(g.x + g.width * 0.75, a.b + 120); await until(async () => (await items(p, 'pdfBox')).length === 2, 'a second box');
  await p.mouse.click(g.x + g.width * 0.75, a.b + 240); await p.waitForTimeout(200); await p.keyboard.type('Two');
  await until(async () => (await items(p, 'pdfBox')).map((b) => b.words).join() === 'One,Two', 'the empty one has gone');
  await tool(p, 'Select').click();
  // By its edge, and wider to the left.
  const box = p.locator('.pdf-box', { hasText: 'One' }), was = (await items(p, 'pdfBox'))[0], b = await box.boundingBox();
  await drag(p, { x: b.x + b.width / 2, y: b.y }, { x: b.x + b.width / 2 - 200, y: b.y + 60 });
  await until(async () => { const n = (await items(p, 'pdfBox'))[0]; return n.x < was.x - 0.1 && n.y > was.y + 0.03 && Math.abs(n.w - was.w) < 0.001; }, 'it moved');
  const moved = (await items(p, 'pdfBox'))[0], c = await box.boundingBox();
  await drag(p, { x: c.x, y: c.y + c.height / 2 }, { x: c.x - 60, y: c.y + c.height / 2 });
  await until(async () => { const n = (await items(p, 'pdfBox'))[0]; return n.w > moved.w + 0.03 && Math.abs(n.x + n.w - moved.x - moved.w) < 0.005; }, 'its left side moved, and its right side stayed');
  assert.equal(await p.locator('.pdf-box.on').count(), 1, 'it stays chosen'); await p.locator('.pds-side').getByText('Delete the box').waitFor();
  await shot(p, 'pdf-box-handles');
  // The words in a box and the page’s own have the same controls.
  await box.locator('p').click(); const side = p.locator('.pds-side');
  for (const name of ['Smaller', 'Bigger', 'Bold', 'Italic', 'Underline', 'Red', 'White']) assert.equal(await side.getByRole('button', { name, exact: true }).count(), 1, name);
  await side.getByRole('radio', { name: 'Centre' }).waitFor();
  // Undo doesn't move the pages when what changed is on the screen, and brings it into view when it isn't.
  const top = () => p.locator('.pdff-page').evaluate((e) => Math.round(e.scrollTop));
  await tool(p, 'Highlight').click(); const w = await word(p, 0, 'row8'); await drag(p, w, { x: w.x + 150, y: w.y });
  await until(async () => (await items(p, 'pdfMark')).length === 1, 'a highlight'); const here = await top();
  await p.locator('.pds-quick').getByRole('button', { name: /^Undo/ }).click(); await until(async () => !(await items(p, 'pdfMark')).length, 'undone'); await p.waitForTimeout(500);
  assert.equal(await top(), here, 'the pages stay where they are');
  await p.locator('.pds-quick').getByRole('button', { name: /^Redo/ }).click(); await p.locator('.pdff-page').evaluate((e) => { e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(400);
  await p.locator('.pds-quick').getByRole('button', { name: /^Undo/ }).click(); await until(async () => (await top()) < 900, 'what changed is on the screen');
  // Type a page number.
  await p.locator('.qb-n').click(); await p.getByLabel(/^Go to page/).fill('5'); await p.keyboard.press('Enter');
  await until(async () => /^5 of 6$/.test((await p.locator('.qb-n').innerText()).replace(/\s+/g, ' ')), 'page 5');
  await p.locator('.qb-n').click(); await p.getByLabel(/^Go to page/).fill('80'); await p.keyboard.press('Enter');
  await p.getByText('This PDF has 6 pages.').waitFor();
  // Comment stays on, and its marks are only on the pages themselves.
  await p.locator('.qb-n').click(); await p.getByLabel(/^Go to page/).fill('1'); await p.keyboard.press('Enter'); await until(async () => (await top()) < 40, 'the first page');
  await tool(p, 'Comment on the page').click();
  assert.equal(await p.getByRole('tab', { name: /^Comments/ }).getAttribute('aria-selected'), 'true', 'the pane follows');
  const h = await p.locator('.pdf-pagewrap').first().boundingBox();
  for (const [i, t] of ['First', 'Second'].entries()) { await p.mouse.click(h.x + h.width * 0.4, h.y + 200 + i * 160); await p.locator('.cx-pop textarea').fill(t); const [pop, words] = [await p.locator('.cx-pop').boundingBox(), await word(p, 0, 'aloud')]; assert.ok(pop.x > words.r, 'the comment is beside the words, not on them'); await p.keyboard.press('Enter'); await until(async () => (await p.locator('.cx-dot').count()) === i + 1, t); }
  assert.equal(await tool(p, 'Comment on the page').getAttribute('aria-checked'), 'true');
  await shot(p, 'pdf-comment-beside');
  for (const name of ['Arrange pages', 'Copies for learners']) { if (name === 'Copies for learners') await toTools(p); await p.getByRole('button', { name, exact: true }).click(); await until(async () => (await p.locator('.cx-dot').count()) === 0, `${name} has no comment marks over it`); }
  return known(s);
}

/** The small pictures of the pages show what was added, and a page that is still opening says so. */
export async function pagesShown(s, base) {
  const { p } = s; s.base = base;
  const id = await start(s, 2, 'Pictures of pages');
  await tool(p, 'Highlight').click(); await drag(p, await word(p, 0, 'row1'), await word(p, 0, 'aloud'));
  await tool(p, 'Text box').click(); const g = await p.locator('.pdf-pagewrap').first().boundingBox(); await p.mouse.click(g.x + g.width * 0.7, g.y + 40); await p.keyboard.type('Homework');
  await tool(p, 'Select').click();
  await p.locator('.pds-thumbs .pdf-over-b', { hasText: 'Homework' }).waitFor();
  assert.equal(await p.locator('.pds-thumbs .pdf-over i').count(), 1);
  await shot(p, 'pdf-thumbs');
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.pdf-block'), '::after').content), 'none', 'no other sheet under the last page');
  // Opening again, slowly.
  await p.waitForTimeout(600);
  await p.addInitScript(() => { window.__wait = []; new MutationObserver(() => { for (const e of document.querySelectorAll('.pdf-pagewrap, .pdf-wait')) if (e.matches('.pdf-wait') || !e.querySelector('canvas[data-drawn="1"]')) window.__wait.push(!!e.querySelector('.pdf-wait-say')); }).observe(document, { childList: true, subtree: true }); });
  await openDoc(p, base, id);
  const said = await p.evaluate(() => window.__wait);
  assert.ok(said.length && said.every(Boolean), 'a page that isn’t drawn yet always says it is opening');
  return known(s);
}

/** What a teacher took out of a page never shows to a learner, not even while it opens. */
export async function takenOutStaysOut(s, base) {
  const { p, ctx } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await seedPdf(p, 'worksheet', 'Taken out', await withMia(p, 'edit'));
  await openDoc(p, base, id);
  await editTool(p).click(); await openBlock(p, 'Maria gets up');
  await p.keyboard.press('Control+a'); await p.keyboard.type('Write your own sentence here.'); await p.keyboard.press('Escape');
  await p.locator('.pte-open').waitFor({ state: 'detached', timeout: 20000 }); await p.waitForTimeout(2500);
  const q = await ctx.newPage();
  await q.setViewportSize({ width: 1440, height: 900 });
  await q.addInitScript((u) => { sessionStorage.setItem('mockuid', u); window.__seen = false; new MutationObserver(() => { if (/Maria gets up/.test([...document.querySelectorAll('.textLayer')].map((t) => t.textContent).join(' '))) window.__seen = true; }).observe(document, { childList: true, subtree: true, characterData: true }); }, MIA);
  await openDoc(q, base, id); await q.waitForTimeout(2000);
  assert.equal(await q.evaluate(() => window.__seen), false, 'the old words were never on the page');
  await editTool(q).click(); await openBlock(q, 'Write your own');
  assert.equal(await q.getByText('Restore the old words').count() + await q.getByText('You changed').count() + await q.getByText('Go back to the original').count(), 0, 'nor offered to a learner');
  await q.close(); void textOf; void blockWith;
  return known(s);
}

/** Highlight, Text box and Comment without a mouse, and a short way to the pages with Tab. */
export async function pagesByKeyboard(s, base) {
  const { p } = s; s.base = base;
  await start(s, 1, 'Keyboard');
  await tool(p, 'Select').focus();
  await p.keyboard.press('ArrowRight'); assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Highlight', 'the arrows go along the bar');
  let stops = 0; for (; stops < 8; stops++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => document.activeElement.matches('.pdff-page'))) break; }
  assert.ok(stops < 4, `the pages are ${stops + 1} presses of Tab from the bar`);
  await tool(p, 'Highlight').focus(); await p.keyboard.press('Enter');
  await p.locator('.pdf-kp-w').first().waitFor(); assert.equal(await p.evaluate(() => document.activeElement.matches('.pdff-page')), true);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Shift+ArrowRight'); await p.keyboard.press('Shift+ArrowRight');
  assert.equal((await p.locator('.pdf-kp [role=status]').innerText()).split(' ').length, 3, 'three words are said');
  assert.equal(await p.locator('.pdf-kp').evaluate((e) => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', 'the page is still seen');
  await shot(p, 'pdf-keyboard'); await p.keyboard.press('Enter');
  await until(async () => (await items(p, 'pdfMark')).length === 1, 'highlighted');
  await p.keyboard.press('t'); await p.locator('.pdf-kp-x').waitFor(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  await p.locator('.pdf-box').waitFor(); await p.waitForTimeout(200); await p.keyboard.type('From the keyboard'); await p.locator('.pdf-box', { hasText: 'From the keyboard' }).waitFor();
  await p.keyboard.press('Escape');
  await tool(p, 'Comment on the page').focus(); await p.keyboard.press('Enter'); await p.locator('.pdf-kp-x').waitFor(); await p.keyboard.press('Enter');
  await p.locator('.cx-pop textarea').fill('By keyboard'); await p.keyboard.press('Enter'); await p.locator('.cx-dot').waitFor();
  return known(s);
}

/** A PDF whose upload stopped is in no list, can't be shared, and can be uploaded again. */
export async function halfUpload(s, base) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const id = await p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'pdf', 'Half a worksheet'));
  await p.goto(`${base}/my-files?show=files`); await p.waitForTimeout(2500);
  await p.getByText('Half a worksheet').first().waitFor(); await p.getByText(/Upload not finished/).first().waitFor();
  await p.getByText('Half a worksheet').first().click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Delete' }).waitFor();
  assert.equal(await p.getByRole('menuitem', { name: /Share|Download/ }).count(), 0, 'it can’t be sent from My Files'); await p.keyboard.press('Escape');
  await p.goto(`${base}/doc/${id}`);
  await p.getByRole('alert').getByText('The upload didn’t finish, so this PDF has no pages yet').waitFor({ timeout: 60000 });
  assert.equal(await p.locator('.dp-share').isDisabled(), true); assert.equal(await p.locator('.pds-tools button').count(), 0, 'no tools for pages that aren’t there');
  await shot(p, 'pdf-half-upload');
  await p.getByLabel('Choose the PDF').setInputFiles({ name: 'w.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pagesPdf(2)) });
  await p.locator('.pdf-pagewrap').nth(1).waitFor({ timeout: 60000 });
  await until(async () => !(await p.locator('.dp-share').isDisabled()), 'now it can be shared');
  return known(s);
}
