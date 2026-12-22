// Undo never takes a page change back on its own: the file has already changed, so Undo would leave a
// page list that no longer matches it (a blank page, or a turned page drawn at the wrong shape).
// Needs the dev server on 5197 (or PDF_PORT), as the other PDF browser tests.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
const base = `http://localhost:${process.env.PDF_PORT || 5197}`;
const b = await chromium.launch();
try {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  p.setDefaultTimeout(60000);
  await p.goto(`${base}/dev.html?seed&as=teacher`);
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
  const undo = p.getByRole('button', { name: /^Undo/ });
  const more = async (n, item) => { await p.getByRole('button', { name: `Page ${n}: more` }).click({ force: true }); await p.getByRole('menuitem', { name: item }).click(); };
  // Undo by the button (off) and by the keys (does nothing).
  const cannotUndo = async (what) => {
    await p.waitForFunction(() => !document.querySelector('.pdff-th-more')?.disabled);
    assert.equal(await undo.isEnabled(), false, `${what}: Undo is off`);
    await p.locator('.pdff .ProseMirror').first().focus(); await p.keyboard.press('Control+z'); await p.waitForTimeout(500);
  };
  // The file and the page list agree: the same count and the same shapes, also after a reload.
  const agrees = async (want, what) => {
    await p.waitForTimeout(1500); await p.reload(); await p.waitForFunction(() => !!window.__mockDone); await thumbs(want);
    // The page list shows first; the pages themselves take their places once the file is open.
    await p.waitForFunction((n) => document.querySelectorAll('.pdf-pagewrap').length === n, want);
    const r = await p.evaluate(async (id) => {
      const m = await import('/src/pdf/pdfData.ts');
      const sizes = await m.pageSizes(await m.openPdf(await m.loadPdf('file:' + id, '', Date.now())));
      return { file: sizes.map((s) => s.w > s.h), shown: [...document.querySelectorAll('.pdf-pagewrap')].map((e) => e.clientWidth > e.clientHeight) };
    }, id);
    assert.deepEqual(r.shown, r.file, `${what}: the pages shown match the file`);
    assert.equal(r.file.length, want, `${what}: pages in the file`);
    return r;
  };
  await more(4, 'Delete page'); await p.getByRole('button', { name: 'Delete page' }).last().click(); await thumbs(3);
  await cannotUndo('after deleting a page'); await agrees(3, 'after deleting a page');
  await more(1, 'Turn right'); await p.waitForFunction(() => { const e = document.querySelector('.pdf-pagewrap'); return e && e.clientWidth > e.clientHeight; });
  await cannotUndo('after turning a page'); const r = await agrees(3, 'after turning a page');
  assert.equal(r.file[0], true, 'the turned page stays turned');
  console.log('PASS Undo leaves page changes alone');
} finally { await b.close(); }
