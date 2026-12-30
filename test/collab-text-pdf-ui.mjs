// The PDF of a Collab document with page extras, page numbers in its text and split words, in a real browser.
// Run: node test/collab-text-pdf-ui.mjs
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withDocument, P, H, LONG } from './collab-text-kit.mjs';

await withDocument(async ({ d, base }) => {
  const content = { type: 'doc', content: [{ type: 'toc', attrs: { pages: true } }, H(1, 'At the market'), P(LONG.repeat(10)), P(LONG.repeat(14)), H(1, 'After the market', { anchor: 'x' }), P(LONG)] };
  const got = await d.evaluate(async ([doc, root]) => {
    const [{ htmlToPdf }, { docBodyHtml, EXPORT_DEFAULT }, { LAYOUT_DEFAULT }, extras] = await Promise.all(['src/lib/folderExport.ts', 'src/collab/export.ts', 'src/collab/documentLayout.ts', 'src/collab/word/pageExtrasCore.ts'].map((f) => import(`${root}/${f}`)));
    const layout = { ...LAYOUT_DEFAULT, paged: true, pt: 10.5, watermark: { text: 'Draft' }, pageBorder: { line: 'solid', pt: 1.5, color: '#2f5fa8' }, lineNumbers: { every: 5, each: 'doc' }, hyphenate: true, language: 'en-GB' };
    const pdf = await htmlToPdf(docBodyHtml(doc, 'Test', { ...EXPORT_DEFAULT, layout }), null, layout, 'Test');
    // Words the browser split keep their hyphen in the text that is drawn, and the lines stay where they were.
    const box = document.createElement('div'); box.lang = 'en-GB'; box.style.cssText = 'position:absolute;left:0;top:0;width:90px;font:16px/20px serif;hyphens:auto'; box.innerHTML = '<p>The internationalisation of <b>representation</b>s</p>'; document.body.append(box);
    const before = box.offsetHeight, can = extras.canHyphenate('en-GB'); extras.writeHyphens(box); box.style.hyphens = 'manual';
    const after = box.offsetHeight, text = box.textContent; box.remove();
    return { pdf: [...pdf], can, before, after, text };
  }, [content, base]);
  const data = new Uint8Array(got.pdf); if (process.env.SHOTS) await writeFile(process.env.SHOTS + '/extras.pdf', data);
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'), pdf = await getDocument({ data }).promise, pages = [];
  for (let i = 1; i <= pdf.numPages; i++) pages.push((await (await pdf.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ').replace(/\s+/g, ' '));
  const at = pages.findIndex((p, i) => i && p.includes('After the market')) + 1;
  assert.ok(at >= 2, 'the second heading is on a later page'); assert.match(pages[0], new RegExp(`After the market ?${at}\\b`), 'the contents give its page');
  assert.match(pages.join(' '), /\b5\b.*\b10\b/); assert.equal(got.before, got.after, 'the written hyphens change no line');
  if (got.can) assert.match(got.text, /-​/); else assert.ok(!got.text.includes('​'));
  console.log(`The PDF: pass (${pages.length} pages${got.can ? '' : '; this browser has no hyphenation'})`);
});
