// Scanned PDFs in a real browser: read by themselves, a line changed on the scan, and what is found,
// downloaded and undone afterwards; and the first click on a page, which must leave it where it is.
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { blockWith, download, editTool, known, openBlock, openDoc, records, seedPdf, shot, textOf } from './pdf-edit-journey.mjs';

const LINES = ['Read the text. Then answer the questions.', 'Last summer Maria went to Lisbon with her sister.', 'They took the train from Madrid and stayed', 'in a small hotel near the river. Every morning', 'they walked to a market and had coffee there.'];
// Pages with no words of their own: a picture of each, on paper that is darker towards one side.
async function scanOf(p, titles, { lean = 0, photo = false } = {}) {
  const doc = await PDFDocument.create();
  for (const title of titles) {
    const jpg = await p.evaluate(({ title, lines, lean, photo }) => {
      const c = document.createElement('canvas'); c.width = 1240; c.height = 1754;
      const g = c.getContext('2d'), paper = g.createLinearGradient(0, 0, 1240, 0);
      paper.addColorStop(0, '#e6dfcf'); paper.addColorStop(1, '#fbf8f0');
      g.fillStyle = paper; g.fillRect(0, 0, 1240, 1754);
      g.translate(620, 877); g.rotate((lean * Math.PI) / 180); g.translate(-620, -877);
      // A patterned picture under the words, as in a magazine.
      if (photo) for (let y = 250; y < 650; y += 14) for (let x = 60; x < 1180; x += 14) { g.fillStyle = `rgb(${120 + ((x * 7 + y * 13) % 130)},${150 + ((x * 11 + y * 3) % 100)},${140 + ((x * 5 + y * 17) % 110)})`; g.fillRect(x, y, 14, 14); }
      g.fillStyle = '#2b2622'; g.font = 'bold 54px Arial, "Liberation Sans"'; g.fillText(title, 110, 190);
      g.font = '34px "Times New Roman", "Liberation Serif"'; lines.forEach((t, i) => g.fillText(t, 110, 300 + i * 70));
      return c.toDataURL('image/jpeg', 0.92).split(',')[1];
    }, { title, lines: LINES, lean, photo });
    doc.addPage([595.28, 841.89]).drawImage(await doc.embedJpg(Buffer.from(jpg, 'base64')), { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  return doc.save();
}
const readPages = (p, id) => p.evaluate((id) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith(`sharedDocs/${id}/ocr/`)).map((k) => k.split('/').pop()).sort(), id);
const until = async (p, f, what) => { for (let i = 0; i < 240; i++) { if (await f()) return; await p.waitForTimeout(250); } assert.fail(what); };
const words = (p, n = 0) => p.locator('.pdf-pagewrap').nth(n).locator('.pdf-words').innerText().then((t) => t.replace(/\s+/g, ' '));

export async function scanReadAndChanged(s, base, axe, found) {
  const { p, ctx } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const sent = [], watch = (x) => x.on('request', (r) => { if (r.method() !== 'GET' && !/^(blob|data):/.test(r.url())) sent.push(r.url()); });
  watch(p);
  const bytes = await scanOf(p, ['Unit 4: Travel stories', 'Unit 5: Markets', 'Unit 6: Rivers']);
  const id = await seedPdf(p, bytes, 'Travel stories', { 't-lena': { name: 'Lena Park', email: 'lena@harbour.example', role: 'view' } });
  await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'users', 't-lena'), { role: 'teacher', displayName: 'Lena Park', email: 'lena@harbour.example' }); const a = JSON.parse(localStorage.getItem('mockauth')); a['t-lena'] = { uid: 't-lena', email: 'lena@harbour.example', displayName: 'Lena Park', emailVerified: true }; localStorage.setItem('mockauth', JSON.stringify(a)); });
  // For someone who can change it, reading starts by itself, and can be stopped and carried on.
  await openDoc(p, base, id);
  const note = p.locator('.pdff-ocr');
  await note.getByText('Reading the words on the scanned pages…').waitFor({ timeout: 30000 });
  await shot(p, 'scan-reading');
  if (axe) await axe(p, 'PDF: a scan being read', found);
  await until(p, async () => (await readPages(p, id)).length === 1, 'the first page is read');
  assert.deepEqual(await readPages(p, id), ['p0'], 'the page on the screen comes first');
  await note.getByRole('button', { name: 'Stop' }).click();
  await note.getByText(/Stopped\. \d pages? (isn’t|aren’t) read yet/).waitFor();
  const then = (await readPages(p, id)).length;
  await p.waitForTimeout(2500);
  assert.equal((await readPages(p, id)).length, then, 'Stop stops it');
  // Someone who can only look at it isn't asked, and doesn't read it for everyone.
  const q = await ctx.newPage();
  await q.addInitScript(() => sessionStorage.setItem('mockuid', 't-lena'));
  await openDoc(q, base, id).catch(async (e) => { await shot(q, 'viewer'); throw e; });
  await q.waitForTimeout(3000);
  assert.equal(await q.locator('.pdff-ocr').count(), 0, 'a person who can only look is told nothing');
  assert.equal((await readPages(q, id)).length, then);
  await q.close();
  await note.getByRole('button', { name: 'Carry on' }).click();
  await note.getByText('You can now select, search and change the words on the scanned pages.').waitFor({ timeout: 120000 });
  assert.deepEqual(await readPages(p, id), ['p0', 'p1', 'p2']);
  assert.match(await words(p), /Maria went to Lisbon/);

  // A line is changed where it stands.
  await editTool(p).click();
  await openBlock(p, 'Last summer');
  await p.getByRole('img', { name: /^The scanned line: Last summer Maria/ }).waitFor({ timeout: 20000 });
  await p.keyboard.press('Control+a');
  await p.keyboard.type('Last summer Marta went to Lisbon with her sister.');
  await shot(p, 'scan-typing');
  if (axe) await axe(p, 'PDF: changing a line of a scan', found);
  await p.keyboard.press('Escape');
  await until(p, async () => (await records(p, id)).length === 1, 'the change is kept');
  const [e] = await records(p, id);
  assert.equal(e.runs.map((r) => r.t).join('').slice(e.from, e.to), 'Marta', 'only the word that changed is written again');
  assert.deepEqual([e.line.font, e.line.bold, e.line.italic], ['serif', false, false]);
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(e.line.paper[1].slice(k, k + 2), 16));
  assert.ok(r > 226 && r < 248 && r > g && g > b && b > 200, `the cover is the paper’s own colour: ${e.line.paper[1]}`);
  assert.ok(Math.abs(e.line.size - 34 * 595.28 / 1240) < 0.8, `as big as the words were: ${e.line.size}`);
  assert.ok(Math.abs(e.line.p[1] - 370 / 1754) < 0.0015, 'on the same line');
  await p.waitForFunction(() => /Marta/.test(document.querySelector('.pdf-words')?.textContent || ''), null, { timeout: 30000 });
  assert.doesNotMatch(await words(p), /Maria/);
  await p.mouse.move(5, 890);
  await shot(p, 'scan-changed');
  // Search finds the new words and not the old.
  await p.getByRole('button', { name: 'Search the PDF' }).click();
  const box = p.locator('.pdff-find-in');
  for (const [q2, want] of [['Marta', /1 of 1/], ['Maria went', /1 of 2/]]) { await box.fill(q2); await p.locator('.pdff-find-n').filter({ hasText: want }).waitFor({ timeout: 30000 }); }
  await box.press('Escape');
  // The download has the new words as real text, the others still found, and not the old one.
  const text = await textOf(await download(p)), [first] = text.split(/Unit 5/);
  assert.match(first, /Marta/); assert.doesNotMatch(first, /Maria/); assert.match(first, /Madrid/);
  // Undo and Redo, then back to the original.
  await p.getByRole('button', { name: /^Undo \(/ }).click();
  await p.waitForFunction(() => /Maria/.test(document.querySelector('.pdf-words')?.textContent || ''), null, { timeout: 30000 });
  await p.getByRole('button', { name: /^Redo \(/ }).click();
  await p.waitForFunction(() => /Marta/.test(document.querySelector('.pdf-words')?.textContent || ''), null, { timeout: 30000 });
  await openDoc(p, base, id);
  await p.waitForFunction(() => /Marta/.test(document.querySelector('.pdf-words')?.textContent || ''), null, { timeout: 30000 });
  // So does search everywhere, from the words kept with the file.
  await p.evaluate(async () => { const { textNow, scanEdits } = await import('/src/pdf/edit/scan.ts'); const { keptEdits } = await import('/src/pdf/edit/records.ts'); window.__kept = async (id) => { const all = JSON.parse(localStorage.getItem('mockfs')); return [textNow(all[`sharedDocs/${id}/ocr/p0`].text, scanEdits((await keptEdits(id, null))?.edits ?? [], 0)), all[`sharedDocs/${id}`].searchAt]; }; });
  await until(p, async () => { const [t, at] = await p.evaluate((id) => window.__kept(id), id); return /Marta/.test(t) && !/Maria/.test(t) && at > 0; }, 'the words kept for search follow the change');
  await editTool(p).click();
  await blockWith(p, 'Last summer Marta').waitFor({ timeout: 30000 });
  await p.locator('.pte-panel').getByRole('button', { name: 'Go back to the original' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Go back to the original' }).click();
  await blockWith(p, 'Last summer Maria').waitFor({ timeout: 30000 });
  assert.deepEqual(sent, [], 'the pages are sent nowhere');
  return known(s);
}

// On a phone reading waits to be asked. A line taken away stays away when its page is turned, and pages
// that can't be changed well say so.
export async function scanEdges(s, base) {
  const { p } = s;
  const id = await seedPdf(p, await scanOf(p, ['Unit 4: Travel stories']), 'One page');
  await p.setViewportSize({ width: 390, height: 844 });
  await openDoc(p, base, id);
  const note = p.locator('.pdff-ocr');
  await note.getByRole('button', { name: 'Read the text' }).waitFor({ timeout: 30000 });
  await p.waitForTimeout(3000);
  assert.deepEqual(await readPages(p, id), [], 'a phone asks first');
  await shot(p, 'scan-phone');
  const at = await note.boundingBox();
  assert.ok(at.x >= 0 && at.x + at.width <= 390, `the note is on the screen, not ${at.x} to ${at.x + at.width}`);
  await note.getByRole('button', { name: 'Read the text' }).click();
  await note.getByText('You can now select and search the words on the scanned pages.').waitFor({ timeout: 90000 });

  await p.setViewportSize({ width: 1440, height: 900 });
  await openDoc(p, base, id);
  await editTool(p).click();
  await openBlock(p, 'They took the train');
  await p.getByRole('img', { name: /^The scanned line: They took/ }).waitFor({ timeout: 20000 });
  await p.getByRole('button', { name: 'Delete this text' }).click();
  await until(p, async () => (await records(p, id)).length === 1, 'the line is taken away');
  await p.waitForFunction(() => !/Madrid/.test(document.querySelector('.pdf-words')?.textContent || ''), null, { timeout: 30000 });
  await openBlock(p, 'in a small hotel');
  await p.getByRole('img', { name: /^The scanned line: in a small/ }).waitFor({ timeout: 20000 });
  await p.keyboard.press('Control+a'); await p.keyboard.type('in a small cabin near the river. Every morning');
  await p.keyboard.press('Escape');
  await until(p, async () => (await records(p, id)).length === 2, 'the second change is kept');
  await shot(p, 'scan-deleted');
  await p.getByRole('radio', { name: 'Select' }).click();
  await p.getByRole('button', { name: 'Page 1: more' }).click();
  await p.getByRole('menuitem', { name: 'Turn right' }).click();
  await p.waitForFunction(() => { const e = document.querySelector('.pdf-pagewrap'); return e.clientWidth > e.clientHeight && /cabin/.test(document.querySelector('.pdf-words')?.textContent || ''); }, null, { timeout: 60000 });
  await p.waitForTimeout(800);
  await shot(p, 'scan-turned');
  const text = await textOf(await download(p));
  assert.match(text, /cabin/); assert.doesNotMatch(text, /hotel|Madrid/); assert.match(text, /Lisbon/);
  // Its other lines can still be changed, on their side; and a page that came on its side is read again
  // once it is turned the right way up.
  await editTool(p).click();
  await openBlock(p, 'they walked to a market');
  await p.keyboard.press('Control+a'); await p.keyboard.type('they walked to a garden and had coffee there.');
  await p.keyboard.press('Escape');
  await until(p, async () => (await records(p, id)).length === 3, 'a line on its side is changed');
  await shot(p, 'scan-turned-changed');

  const side = await seedPdf(p, await scanOf(p, ['Unit 8: A page on its side'], { lean: -90 }), 'On its side');
  await openDoc(p, base, side);
  await until(p, async () => (await readPages(p, side)).length === 1, 'it is read the way it is');
  const readAs = () => p.evaluate((id) => { const o = JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}/ocr/p0`]; return o ? [o.text, o.conf] : ['', 0]; }, side);
  assert.doesNotMatch((await readAs())[0], /summer/);
  await p.getByRole('button', { name: 'Page 1: more' }).click();
  await p.getByRole('menuitem', { name: 'Turn right' }).click();
  await until(p, async () => /Last summer Maria went to Lisbon/.test((await readAs())[0]), `turned upright, it is read again (${await readAs()})`);

  await openDoc(p, base, await seedPdf(p, await scanOf(p, ['Unit 9: A crooked page'], { lean: 9 }), 'Crooked'));
  await editTool(p).click();
  await p.locator('.pte-block.locked').first().waitFor({ timeout: 90000 });
  await p.locator('.pte-block.locked').first().click();
  await p.getByRole('alertdialog').getByText('These words are too crooked to change here.').waitFor();
  await p.getByRole('alertdialog').getByText('Clean up a scan can straighten the page first.').waitFor();
  await p.getByRole('button', { name: 'Got it' }).click();
  assert.equal(await p.locator('.pte-block:not(.locked)').count(), 0, 'short lines lean as the rest do');

  await openDoc(p, base, await seedPdf(p, await scanOf(p, ['Unit 7: A magazine page'], { photo: true }), 'On a photo'));
  await editTool(p).click();
  await p.locator('.pte-panel').getByText('We couldn’t read this page well.').waitFor({ timeout: 90000 });
  await p.locator('.pte-block').last().click();
  await p.getByRole('alertdialog').getByText('These words are on a photo or a pattern, so covering them would show.').waitFor({ timeout: 20000 });
  await p.getByRole('button', { name: 'Got it' }).click();
  return known(s);
}

// Scroll part of the way down, choose a tool, and click a page for the first time.
export async function firstClickStays(s, base) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (let n = 0; n < 4; n++) { const page = doc.addPage([595, 842]); for (let i = 0; i < 26; i++) page.drawText(`Page ${n + 1}, line ${i + 1}: read the words aloud in pairs.`, { x: 60, y: 770 - i * 27, size: 13, font }); }
  const id = await seedPdf(p, await doc.save(), 'Four pages');
  const top = () => p.locator('.pdff-page').evaluate((e) => Math.round(e.scrollTop));
  const moved = [];
  for (const [name, key] of [['Select', 'v'], ['Highlight', 'h'], ['Draw', 'd'], ['Text box', 't'], ['Edit text', 'w']]) for (const at of [0.3, 0.97]) {
    await openDoc(p, base, id);
    await p.locator('.pdf-doc[contenteditable="true"]').waitFor();
    if (key === 'w') await p.getByRole('button', { name: 'Edit text', exact: true }).click(); else await p.keyboard.press(key);
    if (key === 'w') await p.locator('.pte-block').first().waitFor({ timeout: 60000 });
    await p.locator('.pdff-page').hover(); await p.mouse.wheel(0, 1500);
    await p.waitForFunction(() => { const e = document.querySelector('.pdff-page'); const was = window.__top; window.__top = e.scrollTop; return e.scrollTop > 1000 && was === e.scrollTop; }, null, { polling: 300 });
    const was = await top(), box = await p.locator('.pdf-pagewrap').nth(1).boundingBox();
    await p.mouse.click(box.x + box.width * at, 560);
    await p.waitForTimeout(700);
    const now = await top();
    if (Math.abs(now - was) > 1) moved.push(`${name} at ${at}: ${was} to ${now}`);
  }
  assert.deepEqual(moved, [], 'the page stays where it is');
  // The keyboard still brings the writing into view.
  await openDoc(p, base, id);
  await p.locator('.pdf-doc[contenteditable="true"]').waitFor();
  await p.keyboard.press('t');
  const box = await p.locator('.pdf-pagewrap').first().boundingBox();
  await p.mouse.click(box.x + box.width * 0.3, box.y + 60);
  await p.locator('.pdf-box').first().waitFor();
  await p.keyboard.type('A note');
  await p.locator('.pdf-box', { hasText: 'A note' }).waitFor();
  await p.locator('.pdff-page').evaluate((e) => { e.scrollTop = 1800; });
  await p.keyboard.type('!');
  await p.waitForFunction(() => document.querySelector('.pdff-page').scrollTop < 400, null, { timeout: 10000 });
  return known(s);
}

// A click on the page and then a key used to put the letter in place of the whole PDF.
export async function keysKeepPages(s, base) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (let n = 0; n < 2; n++) doc.addPage([595, 842]).drawText(`Page ${n + 1}`, { x: 60, y: 770, size: 13, font });
  const id = await seedPdf(p, await doc.save(), 'Two pages');
  await openDoc(p, base, id);
  await p.locator('.pdf-doc[contenteditable="true"]').waitFor();
  const pages = () => p.evaluate(() => document.querySelector('.pdf-doc').editor.state.doc.firstChild.attrs.pages.length), boxes = () => p.locator('.pdf-box').count();
  const press = async (x, y) => { const g = await p.locator('.pdf-pagewrap').first().boundingBox(); await p.mouse.click(g.x + g.width * x, Math.min(860, g.y + g.height * y)); };
  for (const key of ['c', 'x', 'Enter', 'Backspace', 'Delete', 'Control+a', 'Backspace', 'z', 'v']) {
    await press(0.5, 0.6);
    await p.keyboard.press(key); await p.waitForTimeout(120);
    assert.equal(await pages(), 2, `“${key}” leaves the pages where they are`);
    assert.equal(await boxes(), 0, `“${key}” leaves no text box behind`);
    assert.equal(await p.evaluate(() => document.querySelector('.pdff-page').scrollTop), 0, `“${key}” leaves the reader where they are`);
  }
  await p.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'Pasted words'); document.querySelector('.pdf-doc').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  assert.equal(await pages(), 2, 'pasting leaves the pages where they are');
  // Cut, from the keyboard and from the Edit menu, with everything chosen; and the same after a reload.
  for (let round = 0; round < 2; round++) {
    await press(0.5, 0.6); await p.keyboard.press('Control+a'); await p.keyboard.press('Control+x');
    await p.evaluate(() => { const e = document.querySelector('.pdf-doc').editor; e.commands.focus(); e.commands.selectAll(); document.execCommand('cut'); });
    await p.getByRole('menuitem', { name: 'Edit', exact: true }).click(); const cut = p.getByRole('menuitem', { name: /^Cut/ }); if (await cut.isEnabled()) await cut.click(); else await p.keyboard.press('Escape');
    assert.equal(await pages(), 2, 'cutting leaves the pages where they are');
    await p.waitForTimeout(1500); await openDoc(p, base, id); await p.locator('.pdf-doc[contenteditable="true"]').waitFor();
    assert.equal(await pages(), 2, 'they are there after a reload');
  }
  // Undo as far as it goes never takes them out either.
  for (let i = 0; i < 4; i++) await p.keyboard.press('Control+z');
  assert.equal(await pages(), 2, 'Undo leaves the pages where they are');
  // Writing in a box still works, with Enter and Backspace.
  await press(0.5, 0.6); await p.keyboard.press('t'); await press(0.4, 0.4); await p.locator('.pdf-box').first().waitFor();
  await p.keyboard.type('Onee'); await p.keyboard.press('Backspace'); await p.keyboard.press('Enter'); await p.keyboard.type('Two');
  await p.locator('.pdf-box', { hasText: /One\s*Two/ }).waitFor();
  // A file that lost its pages before finds them again when it is opened.
  await p.evaluate(() => { const e = document.querySelector('.pdf-doc').editor; e.unregisterPlugin('keepPages'); e.view.dispatch(e.state.tr.setNodeMarkup(0, undefined, { ...e.state.doc.firstChild.attrs, src: '', pages: [] }).setMeta('collab-ok', true)); });
  // While it is open, at once; and when it is opened again.
  await p.waitForFunction(() => document.querySelector('.pdf-doc').editor.state.doc.firstChild.attrs.pages.length === 2, null, { timeout: 15000 });
  await p.waitForTimeout(1500); await openDoc(p, base, id);
  await p.locator('.pdf-pagewrap').nth(1).waitFor();
  assert.equal(await pages(), 2);
  await p.locator('.pdf-box', { hasText: 'Two' }).waitFor();
  for (let i = s.errors.length - 1; i >= 0; i--) if (/flushSync was called from inside a lifecycle method/.test(s.errors[i])) s.errors.splice(i, 1);
  return s;
}
