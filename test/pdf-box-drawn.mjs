// A text box on a PDF is drawn in the download where it stands on the page. Its words are also kept as
// hidden text, so searching the file can't tell whether anyone can see them: this looks at the ink.
import { tool } from './pdf-edit-journey.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

export async function boxDrawn(s, base) {
  const { p } = s;
  await p.setViewportSize({ width: 1440, height: 900 });
  const doc = await PDFDocument.create(); doc.addPage([595.28, 841.89]);
  const id = await p.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const { openPdf, pageSizes, saveFilePdf } = await import('/src/pdf/pdfData.ts'), { newSharedDoc } = await import('/src/lib/sharedDocs.ts');
    const pages = await pageSizes(await openPdf(bytes)), id = await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'pdf', 'A page to write on');
    await saveFilePdf(id, bytes, pages); return id;
  }, Buffer.from(await doc.save()).toString('base64'));
  await p.goto(`${base}/doc/${id}`);
  await p.getByRole('radio', { name: /^Text( box)?$/ }).click();
  const sheet = await p.locator('.pdf-pagewrap').first().boundingBox();
  await p.mouse.click(sheet.x + sheet.width * 0.4, sheet.y + 320);
  await p.locator('.pdf-box').first().waitFor();
  await p.keyboard.type('Bring a pencil');
  const box = p.locator('.pdf-box', { hasText: 'Bring a pencil' }); await box.waitFor(); await p.keyboard.press('Escape');
  const b = await box.boundingBox(), g = await p.locator('.pdf-pagewrap').first().boundingBox();
  const at = { x: (b.x - g.x) / g.width, y: (b.y - g.y) / g.height, w: b.width / g.width, h: b.height / g.height };
  const [f] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), tool(p, 'Download PDF').click()]);
  const ink = await p.evaluate(async ({ b64, at }) => {
    const { openPdf } = await import('/src/pdf/pdfData.ts'), page = await (await openPdf(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))).getPage(1), v = page.getViewport({ scale: 3 }), c = document.createElement('canvas');
    c.width = v.width; c.height = v.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: x, viewport: v }).promise;
    const d = x.getImageData(Math.round(at.x * c.width), Math.round(at.y * c.height), Math.round(at.w * c.width), Math.round(at.h * c.height)).data;
    let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++; return n;
  }, { b64: (await readFile(await f.path())).toString('base64'), at });
  assert.ok(ink > 200, `The words in the text box should be seen in the download: ${ink} dark points.`);
  // The PDF screen's own React warning, allowed by name as in the other PDF journeys.
  for (let i = s.errors.length - 1; i >= 0; i--) if (/flushSync was called from inside a lifecycle method/.test(s.errors[i])) s.errors.splice(i, 1);
  return s;
}
