// The PDF app's teacher tools made in the second round, in a real browser: Learner A and B copies, print
// savers, pictures and QR codes, larger print, a smaller file, and words explained. Used by test/smoke.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fixture } from './pdf-edit-lib.mjs';
import { download as grab, known, onlyWords, openBlock, openDoc, seedPdf, shot, textOf, tool } from './pdf-edit-journey.mjs';

const size = async (p, w = 1440, h = 900) => p.setViewportSize({ width: w, height: h });
// Where some words are on a page of a test PDF: shares of the page.
export async function spot(name, words, n = 1) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs'), pdf = await pdfjs.getDocument({ data: await fixture(name), verbosity: 0 }).promise, pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 1 });
  const all = (await pg.getTextContent()).items, whole = all.find((i) => i.str.includes(words)) ?? all.find((i) => words.startsWith(i.str.trim()) && i.str.trim());
  const [x, y] = vp.convertToViewportPoint(whole.transform[4], whole.transform[5]);
  return { x: x / vp.width, y: (y - whole.height) / vp.height, w: whole.width / vp.width, h: (whole.height * 1.3) / vp.height };
}
async function drag(p, s, n = 0) {
  const r = await p.locator('.pdf-page').nth(n).boundingBox(), at = (x, y) => [r.x + x * r.width, r.y + y * r.height];
  await p.mouse.move(...at(s.x - 0.01, s.y - 0.003)); await p.mouse.down(); await p.mouse.move(...at(s.x + s.w / 2, s.y + s.h / 2)); await p.mouse.move(...at(s.x + s.w + 0.02, s.y + s.h + 0.003)); await p.mouse.up();
}
const download = async (p, menu, item) => { await tool(p, menu).last().click({ timeout: 60000 }); const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByRole('menuitem', { name: item }).click()]); return new Uint8Array(await readFile(await f.path())); };

export async function abCopies(s, base, axe, found) {
  const { p } = s;
  await size(p);
  const id = await seedPdf(p, 'worksheet', 'Daily routines');
  await openDoc(p, base, id);
  const place = () => p.locator('.pdf-page').first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width].map(Math.round).join(); }), at = await place();
  await tool(p, 'Learner A and B').click();
  assert.equal(await tool(p, 'See both copies').isDisabled(), true, 'nothing marked yet');
  const one = await spot('worksheet', 'What time does Maria'), two = await spot('worksheet', 'Who does she have');
  await p.locator('.rtt-catch').waitFor();
  await drag(p, one); await p.locator('.ab-mark.ab-a').waitFor();
  await p.getByRole('radiogroup', { name: 'The next part is for' }).getByRole('radio', { name: 'Learner B' }).click();
  await drag(p, two); await p.locator('.ab-mark.ab-b').waitFor();
  assert.equal(await place(), at, 'the page doesn’t move');
  if (axe) await axe(p, 'PDF: Learner A and B', found);
  await shot(p, 'ab');
  await tool(p, 'See both copies').click();
  await p.locator('.cps-b canvas[data-drawn]').first().waitFor({ timeout: 90000 });
  if (axe) await axe(p, 'PDF: Learner A and B, both copies', found);
  // The other's part is blank on the page…
  const ink = (who, r) => p.locator(`.cps-${who} canvas`).first().evaluate((c, r) => { const d = c.getContext('2d').getImageData(Math.round(r.x * c.width), Math.round(r.y * c.height), Math.round(r.w * c.width), Math.round(r.h * c.height)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 200) n++; return n; }, r);
  assert.equal(await ink('a', two), 0, 'Learner A’s page is blank where B’s part was'); assert.ok((await ink('a', one)) > 5); assert.equal(await ink('b', one), 0); assert.ok((await ink('b', two)) > 5);
  // …and nowhere in the file.
  const a = await download(p, 'Download', /Learner A/), b = await download(p, 'Download', /Learner B/), ta = await textOf(a), tb = await textOf(b);
  assert.match(ta, /What time does Maria/); assert.doesNotMatch(ta, /Who does she have/); assert.match(ta, /Learner A/); assert.match(ta, /quick breakfast/, 'the rest can still be searched');
  assert.match(tb, /Who does she have/); assert.doesNotMatch(tb, /What time does Maria/); assert.match(tb, /Learner B/);
  await onlyWords(a, /Who does she|have breakfast with/); await onlyWords(b, /What time does/);
  await tool(p, 'Back to marking').click();
  // A whole page, undone in the usual place; and it is all still there after a reload.
  await p.getByRole('radiogroup', { name: 'All of page 1' }).getByRole('radio', { name: 'Learner A' }).click(); await p.locator('.ab-mark.whole').waitFor();
  await p.locator('.qb-i[aria-label^="Undo"]').click(); await p.locator('.ab-mark.whole').waitFor({ state: 'detached' });
  await p.locator('.cd-saved.saved').waitFor({ state: 'attached' });
  await openDoc(p, base, id); await tool(p, 'Learner A and B').click(); await p.locator('.ab-list li').nth(1).waitFor();
  return known(s);
}

export async function printSavers(s, base, axe, found) {
  const { p } = s, { PDFDocument } = await import('pdf-lib');
  await size(p);
  await openDoc(p, base, await seedPdf(p, 'coursebook', 'Coursebook pages'));
  const count = await p.locator('.pdf-page').count();
  await tool(p, 'Save paper and ink').click();
  await p.locator('.sv-list canvas[data-drawn]').first().waitFor({ timeout: 60000 });
  const say = () => p.locator('.sv-n').innerText(), sheets = Math.ceil(Math.ceil(count / 2) / 2);
  assert.equal(await say(), `${count} page${count === 1 ? '' : 's'} on ${sheets} sheet${sheets === 1 ? '' : 's'} of A4 for each copy`);
  if (axe) await axe(p, 'PDF: Save paper and ink', found);
  await shot(p, 'savers');
  const ready = () => p.locator('.sv[aria-busy="false"]').waitFor({ timeout: 90000 }), save = async () => { await ready(); const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), tool(p, 'Download').click()]); return new Uint8Array(await readFile(await f.path())); };
  const two = await PDFDocument.load(await save());
  assert.equal(two.getPageCount(), Math.ceil(count / 2)); assert.ok(two.getPage(0).getWidth() > two.getPage(0).getHeight(), 'on its side');
  // The preview is what is saved: as many sides.
  assert.equal(await p.locator('.sv-list li').count(), Math.ceil(count / 2));
  await p.getByRole('radio', { name: 'Booklet' }).click(); await p.waitForFunction((n) => document.querySelectorAll('.sv-list li').length === n && document.querySelector('.sv[aria-busy="false"]'), Math.ceil(count / 4) * 2, { timeout: 60000 });
  const book = await save(); assert.equal((await PDFDocument.load(book)).getPageCount(), Math.ceil(count / 4) * 2); assert.ok((await textOf(book)).length > 200, 'its words are still words');
  // Black and white: no pale grey is left, and there is still ink.
  await p.getByRole('radio', { name: 'One page' }).click(); await p.getByLabel('Black and white').click();
  await p.waitForFunction((n) => document.querySelectorAll('.sv-list li').length === n && document.querySelector('.sv[aria-busy="false"]'), count, { timeout: 120000 });
  const greys = await p.evaluate(async (b64) => {
    const { openPdf } = await import('/src/pdf/pdfData.ts'), pdf = await openPdf(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))), pg = await pdf.getPage(1), vp = pg.getViewport({ scale: 2 }), c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: g, viewport: vp }).promise;
    const d = g.getImageData(0, 0, c.width, c.height).data; let white = 0, dark = 0, colour = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 250) white++; else if (d[i] < 110) dark++; if (Math.abs(d[i] - d[i + 2]) > 6) colour++; }
    return { white: white / (d.length / 4), dark, colour };
  }, Buffer.from(await save()).toString('base64'));
  assert.ok(greys.white > 0.6 && greys.dark > 500 && greys.colour === 0, JSON.stringify(greys));
  return known(s);
}

export async function pictureAndCode(s, base, axe, found) {
  const { p } = s;
  await size(p);
  const id = await seedPdf(p, 'worksheet', 'Daily routines');
  // A recording in My Files, as Studio saves one.
  await p.evaluate(async () => {
    const { saveSound, archiveAdd } = await import('/src/lib/archive.ts');
    const { mediaId } = await saveSound('user:teacher1', new Blob([new Uint8Array(4000).fill(7)], { type: 'audio/mpeg' }), { title: 'At the station', duration: 2 });
    await archiveAdd('teacher1', { kind: 'audio', name: 'At the station', folder: '', tags: [], size: 4000, createdAt: Date.now(), home: { classId: 'user:teacher1', mediaId }, script: [], duration: 2 });
  });
  await openDoc(p, base, id);
  // The code: from My Files, kept with a class.
  await tool(p, 'Add').click(); await p.getByRole('menuitem', { name: 'Sound or video as a QR code' }).click();
  await p.getByRole('dialog').getByText('At the station').first().click();
  const cls = p.getByRole('button', { name: 'Keep the sound or video with' }); await cls.waitFor();
  if ((await cls.innerText()).trim() === 'Choose a class') { await cls.click(); await p.getByRole('option').first().click(); }
  if (axe) await axe(p, 'PDF: a sound as a QR code', found);
  await shot(p, 'qr-window');
  await tool(p, 'Add the code').click();
  await p.locator('.pdf-stack .pdf-art.qr[data-ready]').waitFor({ timeout: 30000 });
  assert.match(await p.locator('.pdf-stack .pdf-art.qr').innerText(), /scan to listen\s*At the station/i);
  // A picture, from the same window as everywhere else; moved by the keyboard.
  const png = Buffer.from(await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#1b6fd0'; g.fillRect(0, 0, 300, 200); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  await tool(p, 'Add').click(); await p.getByRole('menuitem', { name: 'Picture', exact: true }).click(); await p.getByRole('tab', { name: /Upload/ }).click();
  await p.getByRole('dialog').last().locator('input[type=file]').setInputFiles({ name: 'sea.png', mimeType: 'image/png', buffer: png });
  const pic = p.locator('.pdf-stack .pdf-art.pic'); await pic.waitFor({ timeout: 30000 });
  const y0 = (await pic.boundingBox()).y; await pic.focus(); await p.keyboard.press('Shift+ArrowDown'); await p.keyboard.press('Shift+ArrowDown'); assert.ok((await pic.boundingBox()).y > y0 + 10, 'the arrows move it');
  for (let i = 0; i < 8; i++) await p.keyboard.press('Shift+ArrowDown');
  if (axe) await axe(p, 'PDF: a picture and a QR code on the page', found);
  await shot(p, 'picture-qr');
  // An ordinary text box, low on the page: its words are seen in the download too, not only searched.
  await p.getByRole('radio', { name: 'Text box' }).click(); const g = await p.locator('.pdf-page').first().boundingBox(); await p.mouse.click(g.x + g.width * 0.15, g.y + 60); await p.waitForFunction(() => { const n = getSelection()?.anchorNode; return !!(n?.nodeType === 1 ? n : n?.parentElement)?.closest('.pdf-stack .pdf-box .pdf-box-body'); }); await p.keyboard.type('Bring a pencil'); await p.locator('.pdf-stack .pdf-box', { hasText: 'Bring a pencil' }).waitFor();
  // The printed code is the code for the link, module by module, and the picture is on the page.
  const at = await p.evaluate(() => { const g = document.querySelector('.pdf-page').getBoundingClientRect(), r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { x: (b.x - g.x) / g.width, y: (b.y - g.y) / g.height, w: b.width / g.width, h: b.height / g.height }; }; return { qr: r('.pdf-stack .pdf-qr svg'), pic: r('.pdf-stack .pdf-art.pic img'), box: (() => { const b = [...document.querySelectorAll('.pdf-stack .pdf-box')].find((x) => /Bring a pencil/.test(x.textContent)).getBoundingClientRect(); return { x: (b.x - g.x) / g.width, y: (b.y - g.y) / g.height, w: b.width / g.width, h: b.height / g.height }; })() }; });
  const url = await p.evaluate(async (id) => { const { collection, getDocs } = await import('/test/mock/firestore.ts'); for (const c of (await getDocs(collection({}, 'classes'))).docs) for (const m of (await getDocs(collection({}, 'classes', c.id, 'media'))).docs) if (m.data().title === 'At the station') { const part = (await getDocs(collection({}, 'classes', c.id, 'media'))).docs.find((x) => x.id === m.id + '_p0'); return { path: `/play/${c.id}/${m.id}`, open: m.data().public === true && part?.data().public === true, script: 'script' in m.data() }; } return null; }, id);
  assert.ok(url?.open, 'the sound opens without an account'); assert.equal(url.script, false, 'its script isn’t given away');
  await tool(p, 'Copies for learners').click(); await p.locator('.cps[aria-busy="false"]').waitFor({ timeout: 60000 });
  await p.locator('.pds-two').getByRole('button', { name: 'Download' }).click(); const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByRole('menuitem', { name: 'Download the learner’s copy' }).click()]);
  const bytes = await readFile(await f.path());
  assert.match(await textOf(new Uint8Array(bytes)), /At the station/);
  const right = await p.evaluate(async ({ b64, at, path }) => {
    const { openPdf } = await import('/src/pdf/pdfData.ts'), { drawCode } = await import('/src/lib/drawCode.ts'), pdf = await openPdf(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))), pg = await pdf.getPage(1), vp = pg.getViewport({ scale: 4 }), c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: g, viewport: vp }).promise;
    const code = await drawCode(location.origin + path), n = +/viewBox="0 0 (\d+)/.exec(code.svg)[1], im = new Image(), q = document.createElement('canvas'); im.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(code.svg.replace('<svg ', `<svg width="${n * 10}" height="${n * 10}" `)); await im.decode(); q.width = q.height = n * 10; const qg = q.getContext('2d'); qg.drawImage(im, 0, 0, n * 10, n * 10);
    const m = { size: n, get: (r, k) => qg.getImageData(k * 10 + 5, r * 10 + 5, 1, 1).data[0] < 128 }; let wrong = 0;
    for (let r = 0; r < m.size; r++) for (let k = 0; k < m.size; k++) { const d = g.getImageData(Math.round((at.qr.x + (at.qr.w * (k + 0.5)) / m.size) * c.width), Math.round((at.qr.y + (at.qr.h * (r + 0.5)) / m.size) * c.height), 1, 1).data[0] < 128; if (d !== !!m.get(r, k)) wrong++; }
    const px = g.getImageData(Math.round((at.pic.x + at.pic.w / 2) * c.width), Math.round((at.pic.y + at.pic.h / 2) * c.height), 1, 1).data;
    const ink = g.getImageData(Math.round(at.box.x * c.width), Math.round(at.box.y * c.height), Math.round(at.box.w * c.width), Math.round(at.box.h * c.height)).data; let words = 0; for (let i = 0; i < ink.length; i += 4) if (ink[i] < 128) words++;
    return { words, wrong, of: m.size * m.size, px: [...px].slice(0, 3), mm: (at.qr.w * pg.view[2] * 25.4) / 72 };
  }, { b64: bytes.toString('base64'), at, path: url.path });
  assert.ok(right.words > 200, `the text box’s words are drawn: ${right.words}`);
  assert.ok(right.wrong <= right.of * 0.01, JSON.stringify(right)); assert.ok(Math.abs(right.px[2] - 208) < 12 && right.px[0] < 60, JSON.stringify(right)); assert.ok(right.mm > 17 && right.mm < 18, `the code is 20 mm with its edge: ${right.mm}`);
  await p.goto(base + url.path); await p.locator('.pl-title').waitFor(); assert.equal(await p.locator('.pl-title').innerText(), 'At the station');
  return known(s);
}

export async function largerPrint(s, base, axe, found) {
  const { p } = s;
  await size(p);
  await openDoc(p, base, await seedPdf(p, 'worksheet', 'Daily routines'));
  await tool(p, 'Larger print').click();
  const ready = () => p.locator('.sv[aria-busy="false"] canvas[data-drawn]').first().waitFor({ timeout: 120000 }), said = () => p.locator('.sv-n').innerText();
  await ready();
  const m = /(\d+) pages? of A4\. Most words are (\d+) pt in the PDF and (\d+) pt here/.exec(await said()); assert.ok(m, await said()); assert.ok(+m[3] >= +m[2] * 1.4, m[0]);
  if (axe) await axe(p, 'PDF: Larger print', found);
  await shot(p, 'larger');
  const save = async () => { const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), tool(p, 'Download').click()]); return new Uint8Array(await readFile(await f.path())); };
  const big = await save(), before = await textOf(await fixture('worksheet')), after = await textOf(big);
  for (const w of new Set(before.match(/\p{L}{4,}/gu))) assert.ok(after.includes(w), `“${w}” is in the larger copy`);
  // As much ink as the page had, by area: nothing was cut off.
  const ink = await p.evaluate(async ([a, b]) => {
    const { openPdf } = await import('/src/pdf/pdfData.ts'), out = [], sizes = [];
    for (const b64 of [a, b]) { const pdf = await openPdf(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); let n = 0; const by = {}; for (let i = 1; i <= pdf.numPages; i++) { const pg = await pdf.getPage(i); for (const w of (await pg.getTextContent()).items) if (w.str.trim()) { const h = Math.round(Math.hypot(w.transform[2], w.transform[3]) * 50) / 50; by[h] = (by[h] ?? 0) + w.str.length; } const vp = pg.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: g, viewport: vp }).promise; const d = g.getImageData(0, 0, c.width, c.height).data; for (let k = 0; k < d.length; k += 4) n += 255 - d[k + 1]; } out.push(n); sizes.push(+Object.entries(by).sort((x, y) => y[1] - x[1])[0][0]); }
    return [...out, ...sizes];
  }, [Buffer.from(await fixture('worksheet')).toString('base64'), Buffer.from(big).toString('base64')]);
  // Measured against the real sizes of most words in each file, not the whole numbers the page shows.
  const k = Math.sqrt(ink[1] / ink[0]), grew = ink[3] / ink[2]; assert.ok(Math.abs(grew - +m[3] / +m[2]) < 0.12, `the sizes shown are the real ones: ${grew}`); assert.ok(k > grew * 0.95 && k < grew * 1.05, `the ink grew as the words did: ${k}, words ${grew}`);
  // The clearer font, then A3.
  await p.getByLabel('Clearer font').click(); await p.locator('.sv[aria-busy="true"]').waitFor(); await ready();
  const { PDFDocument } = await import('pdf-lib'), clear = await PDFDocument.load(await save());
  assert.ok(clear.context.enumerateIndirectObjects().some(([, o]) => /Atkinson/.test(String(o))), 'in the clearer font');
  await p.getByRole('radio', { name: 'A3' }).click(); await p.waitForFunction(() => /of A3/.test(document.querySelector('.sv-n')?.textContent ?? ''), null, { timeout: 60000 });
  const a3 = await PDFDocument.load(await save()); assert.equal(Math.round(a3.getPage(0).getWidth()), 842); assert.equal(a3.getPageCount(), 1);
  return known(s);
}

export async function smallerFile(s, base, axe, found) {
  const { p } = s, { PDFDocument, PDFName } = await import('pdf-lib');
  await size(p);
  // A worksheet with a photo from a phone, much larger than its place on the page.
  const jpeg = await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1800; c.height = 1200; const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 1800, 1200); sky.addColorStop(0, '#8fb7d9'); sky.addColorStop(1, '#d98f5a'); g.fillStyle = sky; g.fillRect(0, 0, 1800, 1200);
    for (let i = 0, a = 1; i < 14000; i++) { a = (a * 48271) % 2147483647; g.fillStyle = `hsla(${a % 360} 40% 50% / .35)`; g.fillRect(a % 1800, (a >> 8) % 1200, 4 + (a % 9), 4); }
    return c.toDataURL('image/jpeg', 0.86).split(',')[1];
  });
  const made = await PDFDocument.load(await fixture('worksheet')), pic = await made.embedJpg(Buffer.from(jpeg, 'base64')); made.getPage(0).drawImage(pic, { x: 380, y: 40, width: 150, height: 100 });
  const before = await made.save(), id = await seedPdf(p, before, 'Daily routines');
  await openDoc(p, base, id);
  // A change to its words, which has to come through.
  await tool(p, 'Edit text').click(); await openBlock(p, 'Homework for Monday'); await p.keyboard.press('Control+End'); await p.keyboard.type(' at nine'); await p.locator('.pte-changed ins').first().waitFor(); await p.keyboard.press('Escape'); await p.locator('.pte-open').waitFor({ state: 'detached' });
  const words = await textOf(await grab(p));
  assert.match(words, /at nine/);
  await tool(p, 'Smaller file').click();
  const go = p.getByRole('button', { name: 'Make the file smaller' }); await p.locator('.sf-to').waitFor({ timeout: 60000 });
  if (axe) await axe(p, 'PDF: Smaller file', found);
  await shot(p, 'smaller');
  const info = () => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}/pdf/info`].bytes, id);
  assert.equal(await info(), before.length);
  await go.click(); await p.getByText('The original is kept with your PDF.').waitFor({ timeout: 60000 });
  await p.locator('.sf-sizes', { hasText: 'The file can’t be made any smaller' }).waitFor({ timeout: 60000 });
  const less = await info(); assert.ok(less < before.length * 0.5, `${before.length} → ${less}`);
  const after = await grab(p); assert.equal(await textOf(after), words, 'the same words, with the change');
  const widths = (d) => d.context.enumerateIndirectObjects().map(([, o]) => Number(String(o.dict?.get(PDFName.of('Width')))));
  assert.ok(widths(await PDFDocument.load(after)).includes(417), 'the photo has 200 points to the inch');
  await shot(p, 'smaller-done');
  // Undo, Redo, then the original from its own button.
  const until = (n) => p.waitForFunction(([id, n]) => JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}/pdf/info`].bytes === n, [id, n], { timeout: 30000 });
  await p.getByRole('button', { name: 'Undo', exact: true }).first().click(); await until(before.length);
  await p.getByRole('button', { name: /^Redo/ }).first().click(); await until(less);
  await tool(p, 'Smaller file').click(); // the downloads took the pane's place
  await p.getByRole('button', { name: 'Bring the original back' }).click(); await until(before.length);
  await p.locator('.sf-to').waitFor({ timeout: 60000 });
  assert.equal(await p.getByText('The original is kept with your PDF.').count(), 0);
  assert.equal(await textOf(await grab(p)), words);
  return known(s);
}

export async function explainWords(s, base, axe, found) {
  const { p } = s, { PDFDocument } = await import('pdf-lib');
  await size(p);
  await openDoc(p, base, await seedPdf(p, 'worksheet', 'Daily routines'));
  await tool(p, 'Explain words').click();
  const word = (w) => p.getByRole('button', { name: `Explain: ${w}`, exact: true }).first(), put = p.locator('.pds-panel .btn.primary');
  await word('station').click({ timeout: 60000 }); await p.getByLabel('Meaning of station').fill('the place where trains stop');
  await word('expensive').click(); await p.getByLabel('Meaning of expensive').fill('it costs a lot of money');
  await word('breakfast').click(); // no meaning yet, so not on the page
  await p.getByText('One word has no meaning yet, so the word stays off the page.').waitFor();
  if (axe) await axe(p, 'PDF: Explain words', found);
  assert.equal(await p.locator('[data-words]').count(), 0, 'nothing goes on the page by itself');
  await put.click(); await p.locator('[data-words="0"]').waitFor({ timeout: 60000 });
  await shot(p, 'explain');
  assert.equal(await p.getByLabel('Meaning of breakfast').count(), 1, 'the word still being written stays in the list');
  // In the download, clear of everything the page had.
  const own = await textOf(await fixture('worksheet')), made = await grab(p), words = await textOf(made);
  assert.match(words, /the place where trains stop/); assert.match(words, /it costs a lot of money/); assert.ok(!/breakfast/.test(words.slice(own.length)), 'not the unfinished one');
  const clash = await p.evaluate(async (b64) => {
    const { openPdf } = await import('/src/pdf/pdfData.ts'), pdf = await openPdf(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))), items = (await (await pdf.getPage(1)).getTextContent()).items.filter((i) => i.str.trim()), at = items.findIndex((i) => /^station$/.test(i.str.trim()) && i.transform[5] < 300), top = Math.max(...items.slice(at).map((i) => i.transform[5])) + 9;
    return { at, over: items.slice(0, at).filter((i) => i.transform[5] < top && i.transform[5] > 40).map((i) => i.str) };
  }, Buffer.from(made).toString('base64'));
  assert.ok(clash.at > 0); assert.deepEqual(clash.over, [], 'under the page’s own words');
  // Undo and Redo, then a page of their own; one Undo takes page and words back.
  const undo = p.getByRole('button', { name: /^Undo \(/ });
  await undo.click(); await p.locator('[data-words]').waitFor({ state: 'detached' }); await p.getByRole('button', { name: /^Redo/ }).first().click(); await p.locator('[data-words="0"]').waitFor();
  // Print or download took the pane's place: Explain words comes back as it was left.
  await tool(p, 'Explain words').click(); assert.equal(await p.getByLabel('Meaning of breakfast').count(), 1, 'the word still being written is there after a download');
  await p.getByRole('radio', { name: 'A page at the end' }).click(); await put.click(); await p.locator('[data-words="1"]').waitFor({ timeout: 60000 }); assert.equal(await p.locator('[data-words="0"]').count(), 0);
  await p.waitForFunction(() => document.querySelectorAll('.pdf-page').length === 2);
  await shot(p, 'explain-end');
  const two = await grab(p); assert.equal((await PDFDocument.load(two)).getPageCount(), 2); assert.match(await textOf(two, 2), /Words.*station.*the place where trains stop/s);
  await undo.click(); await p.locator('[data-words="0"]').waitFor({ timeout: 60000 }); await p.waitForFunction(() => document.querySelectorAll('.pdf-page').length === 1);
  // Too much for the foot: we say so and offer a page.
  await tool(p, 'Explain words').click(); await p.getByLabel('Meaning of breakfast').fill('x'); for (let i = 0; i < 40; i++) { await p.getByRole('button', { name: 'Add a word' }).click(); const li = p.locator('.wds-list li').last(); await li.getByLabel('Word', { exact: true }).fill(`extra ${i}`); await li.locator('input').nth(1).fill('a meaning that takes up a little room of its own'); }
  await p.getByRole('radio', { name: 'Foot of the page' }).click(); await put.click();
  await p.getByText('There’s no room for the words at the foot of page 1.').waitFor({ timeout: 60000 }); await p.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await p.locator('.wds-list li').count(), 43, 'the list is still here');
  return known(s);
}
