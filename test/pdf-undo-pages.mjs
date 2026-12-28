// Undo and Redo of page changes: the file, the page list and the notes always go together. Each change
// is undone, and redone, and the saved file read back after a reload. Then two teachers at once.
// Needs the dev server on 5197 (or PDF_PORT), as the other PDF browser tests.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { demoReady } from './demo-ready.mjs';
const base = `http://localhost:${process.env.PDF_PORT || 5197}`;
const b = await chromium.launch();
try {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.setDefaultTimeout(60000);
  await demoReady(p, `${base}/dev.html?seed&as=teacher`);
  await p.waitForFunction(() => !!window.__mockDone && !!localStorage.mockdemo && !!localStorage.mockfs, null, { timeout: 120000 });
  // A server started a moment ago reloads the page once, when it first meets the PDF code. Get that over with.
  for (let i = 0; i < 3; i++) {
    const ready = await p.evaluate(() => Promise.all([import('/src/pdf/pdfData.ts'), import('/src/pdf/pageTools.ts'), import('/src/lib/sharedDocs.ts')]).then(([m]) => m.openPdf(new Uint8Array()).catch(() => null)).then(() => true)).catch(() => false);
    await p.waitForTimeout(1500);
    if (ready) break;
  }
  await p.waitForFunction(() => !!window.__mockDone && !!localStorage.mockfs);
  const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 4; i++) doc.addPage([595, 842]).drawText(`Page ${i} of the worksheet`, { x: 60, y: 760, size: 24, font });
  const b64 = Buffer.from(await doc.save()).toString('base64');
  const id = await p.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const { openPdf, pageSizes, saveFilePdf } = await import('/src/pdf/pdfData.ts'); const { newSharedDoc } = await import('/src/lib/sharedDocs.ts');
    const pages = await pageSizes(await openPdf(bytes)); const id = await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'pdf', 'Four pages'); await saveFilePdf(id, bytes, pages); return id;
  }, b64);
  await p.evaluate((id) => { history.pushState({}, '', '/doc/' + id); dispatchEvent(new PopStateEvent('popstate')); }, id);
  const thumbs = (n) => p.waitForFunction((n) => document.querySelectorAll('.pdff-th').length === n, n);
  await thumbs(4);
  const tab = (q) => ({
    undo: q.getByRole('button', { name: /^Undo \(/ }), redo: q.getByRole('button', { name: /^Redo \(/ }),
    // The list of pages is brought to the page first: a menu closes when what is under it scrolls.
    more: async (n, item) => { const b = q.getByRole('button', { name: `Page ${n}: more` }); await b.scrollIntoViewIfNeeded(); await q.waitForTimeout(300); await b.click({ force: true }); await q.getByRole('menuitem', { name: item, exact: true }).click(); },
  });
  const { undo, redo, more } = tab(p);
  // What the saved file holds, page by page: its number ("-" for a blank page) and "L" when on its side.
  const file = (q) => q.evaluate(async (id) => {
    const m = await import('/src/pdf/pdfData.ts');
    const { doc, getDoc } = await import('/test/mock/firestore.ts');
    const rev = (await getDoc(doc({}, 'sharedDocs', id, 'pdf', 'info'))).data()?.rev ?? 0;
    const pdf = await m.openPdf((await m.loadPdf('file:' + id, '', rev)).slice()), sizes = await m.pageSizes(pdf), out = [];
    for (let n = 1; n <= sizes.length; n++) { const t = (await (await pdf.getPage(n)).getTextContent()).items.map((i) => i.str).join(''); out.push((/Page (\d)/.exec(t)?.[1] ?? '-') + (sizes[n - 1].w > sizes[n - 1].h ? 'L' : '')); }
    return out.join(' ');
  }, id);
  const settled = (q) => q.waitForFunction(() => !document.querySelector('.pdff-busy') && !document.querySelector('.pdff-th-more')?.disabled);
  // The page list and the saved file agree with what is wanted.
  const reads = async (want, what, q = p) => {
    const sides = want.split(' ').map((x) => x.endsWith('L'));
    await q.waitForFunction((sides) => { const l = [...document.querySelectorAll('.pdf-pagewrap')]; return l.length === sides.length && document.querySelectorAll('.pdff-th').length === sides.length && l.every((e, i) => (e.clientWidth > e.clientHeight) === sides[i]); }, sides).catch(async (e) => { const n = await q.evaluate(() => [document.querySelectorAll('.pdf-pagewrap').length, document.querySelectorAll('.pdff-th').length]); throw new Error(`${what}: the pages shown never became ${want}: ${n[0]} pages, ${n[1]} in the list. ${e.message}`); });
    await settled(q);
    assert.equal(await file(q), want, `${what}: the saved file`);
  };
  const reload = async (want, what) => { await p.waitForFunction(() => !!document.querySelector('.cd-saved.saved')); await p.reload(); await p.waitForFunction(() => !!window.__mockDone); await thumbs(want.split(' ').length); await reads(want, `${what}, after a reload`); assert.equal(await undo.isEnabled(), false, `${what}: a PDF just opened has nothing to undo`); };
  await settled(p);
  assert.equal(await undo.isEnabled(), false, 'a PDF just opened has nothing to undo');
  // Each change: made, undone, redone, undone; then the file is read again.
  const START = '1 2 3 4';
  for (const [n, item, after] of [[4, 'Delete page', '1 2 3'], [1, 'Delete page', '2 3 4'], [1, 'Turn right', '1L 2 3 4'], [2, 'Add a blank page after', '1 2 - 3 4'], [3, 'Move up', '1 3 2 4']]) {
    const what = `${item}, page ${n}`;
    await more(n, item); await reads(after, what);
    await undo.click(); await reads(START, `Undo of ${what}`);
    await redo.click(); await reads(after, `Redo of ${what}`);
    await undo.click(); await reads(START, `Undo again of ${what}`);
    await reload(START, `Undo of ${what}`);
  }
  // Two changes, taken back one at a time with the keys; the changed file stays changed after a reload.
  await more(1, 'Turn right'); await reads('1L 2 3 4', 'a turn');
  await more(2, 'Delete page'); await reads('1L 3 4', 'a turn and a delete');
  await p.keyboard.press('Control+z'); await reads('1L 2 3 4', 'Ctrl+Z once');
  await p.keyboard.press('Control+z'); await reads(START, 'Ctrl+Z twice');
  await p.keyboard.press('Control+Shift+z'); await reads('1L 2 3 4', 'Ctrl+Shift+Z');
  await reload('1L 2 3 4', 'Redo');
  await more(1, 'Turn left'); await reads(START, 'turned back');
  // A window closed while new pages were going up, with half of them in: the PDF is still whole, and the next change works.
  await p.evaluate(async (id) => {
    const v = await import('/src/pdf/versions.ts'), { doc, getDoc, setDoc } = await import('/test/mock/firestore.ts'), at = (k) => doc({}, 'sharedDocs', id, 'pdf', k), info = (await getDoc(at('info'))).data();
    await v.startWriting(id, info.rev, info.rev + 1);
    await v.keepVersion(id, info.rev, info.pages);
    await setDoc(at('p0'), { part: 0, data: btoa('half of something else') });
    if (await v.startWriting(id, info.rev, info.rev + 2).then(() => true, () => false)) throw new Error('two windows may not change the pages at once');
    await v.stoppedWriting(id);
  }, id);
  await reload(START, 'a page change that stopped half way');
  await more(1, 'Turn right'); await reads('1L 2 3 4', 'the next change'); await undo.click(); await reads(START, 'and its Undo');
  // Two teachers. A page one deletes and brings back keeps what the other wrote in between.
  await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'users', 't-lena'), { role: 'teacher', displayName: 'Lena Park', email: 'lena@harbour.example' }); const a = JSON.parse(localStorage.getItem('mockauth')); a['t-lena'] = { uid: 't-lena', email: 'lena@harbour.example', displayName: 'Lena Park', emailVerified: true }; localStorage.setItem('mockauth', JSON.stringify(a)); });
  await p.evaluate(async (id) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, 'sharedDocs', id), { members: { 't-lena': { name: 'Lena Park', email: 'lena@harbour.example', role: 'edit' } }, memberIds: ['t-lena'] }); }, id);
  const q = await p.context().newPage(); await q.addInitScript(() => sessionStorage.setItem('mockuid', 't-lena')); q.setDefaultTimeout(60000);
  await q.goto(`${base}/doc/${id}`); await q.waitForFunction(() => document.querySelectorAll('.pdff-th').length === 4); await settled(q);
  await more(1, 'Delete page'); await reads('2 3 4', 'one teacher deletes a page'); await reads('2 3 4', 'their colleague sees it', q);
  const box = await q.locator('.pdf-pagewrap').first().boundingBox();
  await q.getByRole('radio', { name: 'Text box' }).click(); await q.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.35);
  await q.locator('.pdf-box').first().waitFor(); await q.keyboard.type('On page two'); await q.keyboard.press('Escape');
  await q.getByRole('radio', { name: 'Select' }).click(); // Text box stays in the hand, and its settings where the page list was, until then
  await p.locator('.pdf-box', { hasText: 'On page two' }).waitFor();
  await undo.click(); await reads(START, 'Undo with a colleague in the file'); await reads(START, 'the colleague sees the page come back', q);
  for (const [t, who] of [[p, 'the teacher'], [q, 'the colleague']]) {
    await t.locator('.pdf-box', { hasText: 'On page two' }).waitFor();
    const on = await t.evaluate(() => { const b = [...document.querySelectorAll('.pdf-box')].find((e) => /On page two/.test(e.textContent)).getBoundingClientRect(); return [...document.querySelectorAll('.pdf-pagewrap')].findIndex((e) => { const r = e.getBoundingClientRect(); return b.top >= r.top && b.top < r.bottom; }) + 1; });
    assert.equal(on, 2, `${who} sees the note still on page 2`);
  }
  // A colleague's page change ends our own Undo: our steps were for pages that are no longer there.
  await more(4, 'Turn right'); await reads('1 2 3 4L', 'our turn');
  await reads('1 2 3 4L', 'our turn, seen by the colleague', q);
  await tab(q).more(3, 'Delete page'); await reads('1 2 4L', 'their delete', q); await reads('1 2 4L', 'their delete, seen here');
  assert.equal(await undo.isEnabled(), false, 'our Undo starts afresh after a colleague’s page change');
  await tab(q).undo.click(); await reads(START + 'L', 'their Undo', q); await reads(START + 'L', 'their Undo, seen here');
  // Versions of the pages kept for Undo go after 30 days, when the PDF is next opened; the PDF itself stays.
  const kept = () => p.evaluate((id) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith(`sharedDocs/${id}/pdf/v`)), id);
  await q.close();
  assert.ok((await kept()).length > 0, 'versions are kept');
  await p.evaluate((id) => { const fs = JSON.parse(localStorage.getItem('mockfs')); for (const [k, v] of Object.entries(fs)) if (new RegExp(`^sharedDocs/${id}/pdf/v\\d+$`).test(k)) v.at -= 31 * 864e5; localStorage.setItem('mockfs', JSON.stringify(fs)); }, id);
  await p.reload(); await p.waitForFunction(() => !!window.__mockDone); await thumbs(4);
  await p.waitForFunction((id) => { const now = JSON.parse(localStorage.getItem('mockfs')), rev = now[`sharedDocs/${id}/pdf/info`].rev; return !Object.keys(now).some((k) => k.startsWith(`sharedDocs/${id}/pdf/v`) && !k.startsWith(`sharedDocs/${id}/pdf/v${rev}`)); }, id, { timeout: 30000 });
  await reads(START + 'L', 'after the old versions went');
  console.log('PASS Undo and Redo of page changes keep the file, the pages and the notes together');
} finally { await b.close(); }
