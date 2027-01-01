// What a computer has in a document's toolbar and at a PDF's side, done with a finger. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { drag, fingers, phone, pic, until, wide } from './phone-files.mjs';

const ME = { uid: 'teacher1', name: 'Arda' };
const settled = (d) => d.locator('.wait-cover:not([data-leaving])').waitFor({ state: 'detached' });

async function docs(s, BASE, axe) {
  const id = await s.p.evaluate(async (me) => (await import('/src/lib/sharedDocs.ts')).newSharedDoc(me, 'doc', 'Term plan'), ME);
  const d = await phone(s, 390, 844), sheet = d.locator('.pho-sheet'), menu = d.getByRole('button', { name: 'Menu', exact: true }), text = d.locator('.cd-host .ProseMirror').first();
  const row = (name) => d.locator('.ctx-sheet [role^=menuitem]').filter({ hasText: name }).first();
  const go = async (...names) => { await menu.tap(); for (const n of names) { await row(n).tap(); await d.waitForTimeout(250); } };
  const back = async () => { await d.goBack(); await d.waitForTimeout(400); };
  const gone = async (what) => { await back(); await until(d, `Back leaves ${what} open`, async () => !(await sheet.count())); assert.ok(d.url().endsWith(id), `Back from ${what} left the document`); };
  await d.goto(`${BASE}/collab`); await d.goto(`${BASE}/doc/${id}`); await text.waitFor({ timeout: 90000 }); await settled(d);
  await until(d, 'a new document isn’t ready to write in', async () => text.isEditable()); await text.tap(); await d.keyboard.type('We meet on Mondays. We read a story and talk.');
  // The short menu: the rows used most by name, then all the menus, each with a sign.
  await menu.tap(); const said = (await d.locator('.ctx-sheet .ctx-item').allInnerTexts()).map((x) => x.trim()); for (const n of ['Search the menus', 'Share', 'Find', 'Page setup', 'Version history', 'Download', 'Print', 'Word count', 'More']) assert.ok(said.some((x) => x.includes(n)), `${n} isn’t in the short menu: ${said}`);
  assert.ok(!said.includes('Insert'), 'the menu bar is still in the first list'); await back();
  // Rows that pressed a toolbar a phone doesn’t have.
  await go('Word count'); await sheet.getByText('Characters').waitFor(); await axe(d, 'The word count on a phone'); await gone('the word count');
  await go('More', 'Language', 'Pronunciation'); await sheet.getByRole('heading', { name: 'Pronunciation' }).waitFor(); await gone('the pronunciation marks');
  await go('More', 'Language', 'grammar'); await sheet.waitFor(); await gone('the grammar labels');
  // Find is a line on the keyboard; Synonyms, mail merge, the check and the history are sheets.
  await go('Find'); const line = d.locator('.find-line'); await line.locator('input').first().fill('we'); await until(d, 'Find finds nothing', async () => /of 2/.test(await line.innerText())); await fingers(d, '.find-line', 'the line to find words with'); await wide(d, 'Find'); await axe(d, 'Find on a phone'); await back(); assert.equal(await line.count(), 0, 'Back leaves Find open');
  for (const [name, at] of [['Accessibility', 'Tools'], ['Mail merge', 'Tools']]) { await go('More', at, name); await sheet.waitFor(); await axe(d, `${name} on a phone`); await gone(name); }
  await go('Version history'); await sheet.getByRole('button', { name: 'Save version' }).waitFor(); await gone('the version history');
  // Page setup: a list, a part, back to the list.
  await go('Page setup'); await sheet.getByRole('button', { name: /^Margins/ }).tap(); await sheet.getByLabel('Top margin in centimetres').waitFor(); await axe(d, 'Margins on a phone'); await back(); await sheet.getByRole('button', { name: /^Paper/ }).waitFor(); await gone('the page setup');
  // A header, written in a sheet, and the page numbers.
  await go('More', 'Insert', 'Header and footer', 'Header'); const pages = d.getByRole('button', { name: 'Switch to pages' }); await d.locator('.run-text .ProseMirror').waitFor(); assert.equal(await pages.count(), 0, 'it opens without a question');
  const head = d.locator('.run-text .ProseMirror'); await head.tap(); await d.keyboard.type('Evening class'); await axe(d, 'A header on a phone'); await wide(d, 'a header'); await pic(d, 'phone-header');
  await sheet.getByRole('button', { name: 'Footer', exact: true }).tap(); await until(d, 'the footer has the header’s words', async () => !(await head.innerText()).includes('Evening')); await sheet.getByRole('button', { name: 'Header', exact: true }).tap(); await until(d, 'the header was lost', async () => (await head.innerText()).includes('Evening class')); await gone('the header');
  // Borders, styles and tab stops, from the Text sheet.
  await text.tap(); await d.locator('.wbar').getByRole('button', { name: 'Text', exact: true }).tap(); await sheet.getByRole('button', { name: /More text settings/ }).tap(); await sheet.getByText('Borders and shading').first().waitFor();
  await sheet.getByLabel('New tab stop, in centimetres').fill('4'); await sheet.getByRole('button', { name: 'Add', exact: true }).tap(); await sheet.getByRole('button', { name: 'Remove the tab stop at 4 cm' }).waitFor(); await axe(d, 'Text settings on a phone'); await gone('the text settings');
  // A tap after typing brings a table's tools to the writing bar.
  await text.locator('p').last().tap(); await go('More', 'Insert', 'Table', '3 columns'); await d.locator('.wbar').getByRole('button', { name: 'Table', exact: true }).tap(); await row('Insert').or(row('row')).first().waitFor(); await back();
  // Read: words chosen can have a comment.
  await d.getByRole('button', { name: 'Done', exact: true }).tap(); await d.getByRole('button', { name: 'Edit', exact: true }).waitFor(); await text.locator('p').first().evaluate((p) => { const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode(), r = document.createRange(); r.setStart(w, 0); r.setEnd(w, 7); getSelection().removeAllRanges(); getSelection().addRange(r); });
  await d.locator('.pho-main').filter({ hasText: 'Comment' }).tap(); await d.locator('.cx-foot, .cx-draft').first().waitFor(); assert.ok((await d.locator('body').innerText()).includes('We meet'), 'the words chosen aren’t quoted');
  await d.context().close();
}

async function sheets(s, BASE, axe) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (const n of [1, 2]) { const page = doc.addPage([595, 842]); page.drawText(`Unit ${n}: at the market`, { x: 60, y: 760, size: 18, font }); for (let i = 1; i <= 12; i++) page.drawText(`${i}. Yesterday we went to the market and bought apples and bread.`, { x: 60, y: 730 - i * 28, size: 12, font }); }
  const id = await s.p.evaluate(async ([me, b]) => (await import('/src/pdf/pageTools.ts')).newPdf(me, 'At the market', new Uint8Array(b)), [ME, [...(await doc.save())]]);
  const d = await phone(s, 390, 844), rail = d.locator('.pds-rail'), work = d.locator('.pds-work'), back = async () => { await d.goBack(); await d.waitForTimeout(500); };
  const go = async (group, name) => { await rail.getByRole('button', { name: group, exact: true }).tap(); await d.getByRole('menuitem', { name, exact: true }).tap(); };
  await d.goto(`${BASE}/doc/${id}`); await d.waitForFunction(() => document.querySelector('.pdf-page')?.dataset.drawn === '1', null, { timeout: 60000 }); await settled(d); await fingers(d, '.pds-rail', 'the buttons');
  // Make gaps: a tap on a word, and the gap's own sheet.
  await go('Teach', 'Make gaps'); await d.locator('.gap-w[aria-label="Make a gap: market"]').nth(2).tap(); const gap = d.locator('.pds-gap-chip'); await gap.waitFor({ timeout: 30000 }); await fingers(d, '.pds-work', 'the line at the foot'); await gap.tap(); const card = d.locator('.gap-sheet'); await card.getByRole('switch').waitFor(); await axe(d, 'A gap on a phone'); await back(); assert.equal(await card.count(), 0);
  await work.getByRole('button', { name: 'Answer key' }).tap(); await d.locator('.pds-key').waitFor(); await axe(d, 'The answer key on a phone'); await back(); await work.waitFor(); assert.equal(await d.locator('.pds-key').count(), 0, 'Back leaves the panel'); await back(); assert.equal(await work.count(), 0, 'Back leaves the tool on'); assert.ok(d.url().endsWith(id));
  // Explain words.
  await go('Teach', 'Explain words'); await d.locator('.gap-w[aria-label="Explain: apples"]').first().tap(); await d.getByLabel('Meaning of apples').fill('a fruit'); await d.getByRole('button', { name: 'Put the words on the page' }).tap(); await d.locator('.wds-layer > [data-words]').waitFor({ timeout: 40000 }); await back(); await back();
  // Learner A and B, and a task: one finger draws round a part.
  await go('Print', 'Learner A and B'); await d.locator('.rtt-catch').waitFor(); await drag(d, [60, 300], 300, 460); await d.locator('[data-ab]').first().waitFor(); await back();
  await go('Teach', 'Make a lesson task'); await d.locator('.rtt-catch').waitFor(); await drag(d, [60, 300], 300, 460); await d.getByRole('heading', { name: 'Make a task from this part' }).or(d.getByRole('dialog', { name: 'Make a task from this part' })).first().waitFor(); await back(); await back();
  // The PDF's own words.
  await go('Prepare', 'Edit text'); await d.locator('.pte-block').nth(2).tap(); await d.locator('.pte-box').first().waitFor(); await until(d, 'the words being changed are too small to read', async () => (await d.locator('.pte-box').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))) >= 15.5); const hold = await d.evaluate(() => { const r = (x) => document.querySelector(x).getBoundingClientRect(); return { left: r('.pte-move').left, right: r('.pte-move svg').right, words: r('.pte-open:not(.ghost) .pte-box').left }; });
  assert.ok(hold.left >= 0 && hold.words - hold.right >= 24, `the handle is over the line’s number: ${JSON.stringify(hold)}`); await d.keyboard.type(' Today');
  // Wherever the page is, the line at the foot is over its words.
  const over = await d.evaluate(() => { const page = document.querySelector('.pdff-page'), done = [...document.querySelectorAll('.pds-work button')].at(-1), was = page.scrollTop, r = done.getBoundingClientRect(), under = []; for (let y = 0; y < page.scrollHeight - page.clientHeight; y += 8) { page.scrollTop = y; const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!done.contains(e)) under.push(`${y}: ${e?.className}`); } page.scrollTop = was; return under; });
  assert.deepEqual(over, [], 'the page’s words are over Done'); await work.getByRole('button', { name: 'Done' }).tap(); await until(d, 'the change is lost', async () => !(await d.locator('.pte-layer .pte-block').count()));
  // A shape: its colour and Delete are at the foot when it is chosen.
  await d.locator('.qb-add').tap(); await d.getByRole('menuitem', { name: 'Shape' }).tap(); await d.locator('[role^=menuitem]').filter({ hasText: 'Box' }).first().tap(); await drag(d, [120, 260], 600, 660); await d.locator('.pdf-shape, [data-pdf-shape]').first().waitFor({ state: 'attached' }).catch(() => {}); await d.waitForTimeout(600); await d.locator('.pds-quick').getByRole('radio').first().tap();
  await d.waitForTimeout(500); // Where the box really is: the page may have moved a little under the finger.
  const edge = await d.evaluate(() => { const r = [...document.querySelectorAll('svg.pdf-shape')].at(-1).firstElementChild.getBoundingClientRect(); return [r.left + 1, r.top + r.height / 2]; });
  await d.touchscreen.tap(...edge); await d.waitForTimeout(400); await pic(d, 'phone-shape'); await work.getByRole('button', { name: 'Colour' }).waitFor(); await work.getByRole('button', { name: 'Colour' }).tap(); await d.getByRole('heading', { name: 'Box' }).waitFor(); await back(); await work.getByRole('button', { name: 'Delete' }).tap(); await until(d, 'the box is still there', async () => !(await work.count()));
  // Arrange pages opens on the pages.
  await d.getByRole('button', { name: 'Done', exact: true }).tap(); await go('Prepare', 'Arrange pages'); await d.locator('.arr-p').first().waitFor(); assert.equal(await d.locator('.pds-side').count(), 0, 'Add pages covers the pages'); await d.locator('.arr-p').first().tap(); await d.getByRole('toolbar', { name: 'Actions for the chosen pages' }).last().getByRole('button', { name: 'Later' }).tap(); await until(d, 'the page didn’t move', async () => /Unit 2/.test(await d.locator('.arr-p').first().innerText())); await axe(d, 'Arrange pages on a phone'); await wide(d, 'Arrange pages');
  await d.context().close();
}

export const phoneDocsJourneys = (axe) => ({
  'Documents on a phone: a short menu, and every tool of the computer’s toolbar opens as a sheet that Back closes': (s, BASE) => docs(s, BASE, axe),
  'PDFs on a phone: gaps, words to explain, Learner A and B, the PDF’s own words, shapes and pages, all with a finger': (s, BASE) => sheets(s, BASE, axe),
});
