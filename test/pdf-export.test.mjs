// What a download is made from: a page as it shows (turned, cropped), and a protected PDF, which is never written into.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import { build } from 'esbuild';
import { PDFDocument, PDFName, degrees } from 'pdf-lib';
import { shownPage } from '../src/pdf/shownPage.ts';

const at = ([a, b, c, d, e, f], x, y) => [a * x + c * y + e, b * x + d * y + f];
test('the corners of the page as shown land on the corners of its crop box, whichever way it is turned', async () => {
  const pdf = await PDFDocument.create();
  for (const [angle, topLeft, bottomRight] of [[0, [50, 700], [450, 100]], [90, [50, 100], [450, 700]], [180, [450, 100], [50, 700]], [270, [450, 700], [50, 100]]]) {
    const page = pdf.addPage([600, 800]);
    page.setCropBox(50, 100, 400, 600);
    page.setRotation(degrees(angle));
    const s = shownPage(page);
    assert.deepEqual([s.width, s.height], angle % 180 ? [600, 400] : [400, 600], `${angle}`);
    assert.deepEqual(at(s.to, 0, s.height), topLeft, `${angle}: top left`);
    assert.deepEqual(at(s.to, s.width, 0), bottomRight, `${angle}: bottom right`);
  }
});
test('a whole page needs no transform, and a crop box larger than the page is cut to it', async () => {
  const page = (await PDFDocument.create()).addPage([600, 800]);
  assert.deepEqual(shownPage(page), { width: 600, height: 800, to: null });
  page.setCropBox(-20, -20, 700, 900);
  assert.deepEqual(shownPage(page), { width: 600, height: 800, to: null });
  page.setMediaBox(-300, -400, 600, 800); page.setCropBox(-300, -400, 600, 800);
  assert.deepEqual(shownPage(page).to, [1, 0, 0, 1, -300, -400]);
});
test('a protected PDF is refused with its reason, not written into', async () => {
  const out = 'test/.protected-built.mjs';
  await build({ entryPoints: ['src/pdf/protected.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', external: ['pdf-lib'], plugins: [{ name: 'alone', setup(b) {
    b.onResolve({ filter: /pdf-lib\.esm\.js$/ }, () => ({ path: 'pdf-lib', external: true }));
    b.onResolve({ filter: /^\.\/pdfData$/ }, () => ({ path: 'none', namespace: 'none' }));
    b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const openPdf = null;' }));
  } }] });
  try {
    const { openPages, ProtectedPdf } = await import('./.protected-built.mjs'), plain = await PDFDocument.create();
    plain.addPage();
    assert.equal((await openPages(await plain.save())).getPageCount(), 1);
    plain.context.trailerInfo.Encrypt = plain.context.register(plain.context.obj({ Filter: PDFName.of('Standard'), V: 1, R: 2, P: -44 }));
    await assert.rejects(openPages(await plain.save()), (e) => e instanceof ProtectedPdf && /protected by whoever made it/.test(e.message));
  } finally { await unlink(out).catch(() => {}); }
});
test('a PDF with no changes to its words is copied without being opened to change, so a protected one can be', async () => {
  const out = 'test/.client-built.mjs';
  await build({ entryPoints: ['src/pdf/edit/client.ts'], outfile: out, bundle: true, format: 'esm', platform: 'node', plugins: [{ name: 'alone', setup(b) {
    b.onResolve({ filter: /\/(pdfData|records)$/ }, () => ({ path: 'none', namespace: 'none' }));
    b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export const loadOriginalPdf = async (...a) => a; export const loadPicture = null;' }));
  } }] });
  try { // no Worker here: asking the engine would throw
    assert.deepEqual(await (await import('./.client-built.mjs')).editedFile({ src: 'file:a', rev: 3 }, []), ['file:a', '', 3]);
  } finally { await unlink(out).catch(() => {}); }
});
