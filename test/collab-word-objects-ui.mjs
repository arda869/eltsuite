// Things that stand free, equations and merge fields together with styles, references, page extras and the rest of a
// Word file: on paper (Print and the PDF, pages laid out again for their numbers) and out to Word and back.
// Run: node test/collab-word-objects-ui.mjs (COLLAB_TEXT_PORT changes the port; SHOTS=<folder> takes pictures)
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { withDocument, P, H, T, LONG } from './collab-text-kit.mjs';

const place = (more) => ({ wrap: 'square', side: 'both', from: 'text', x: 0, y: 0, gap: 12, rot: 0, z: 0, ...more });
const shape = (kind, more) => ({ type: 'docShape', attrs: { kind, w: 150, h: 90, fill: 'gold', line: 'ink', lw: 1, dash: '', text: '', alt: '', ...more } });
const eq = (source, more = {}) => ({ type: 'equation', attrs: { source, display: false, ...more } }), field = (name) => ({ type: 'mergeField', attrs: { name } }), xref = (target, show, last) => ({ type: 'crossRef', attrs: { target, show, last } });
await withDocument(async ({ d, base, set, editor, shot }) => {
  const picture = await d.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#7fa8c9'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#fbf1c9'; g.fillRect(40, 40, 120, 80); return c.toDataURL('image/png'); });
  const li = (...c) => ({ type: 'listItem', content: [{ type: 'paragraph', content: c }] });
  const content = [
    P('Shapes and sums', { pstyle: 'title' }), { type: 'toc', attrs: { pages: true } }, H(1, 'At the market', { anchor: 'h1' }),
    P([{ type: 'picture', attrs: { src: picture, w: 200, alt: 'A stall', place: place({ x: 300 }) } }, T('Dear '), field('First name'), T(', '), T(LONG)]),
    P([shape('ellipse', { fill: 'green', place: place({ wrap: 'behind', x: 60, y: 6 }) }), T(LONG)]),
    P([T('Area is '), eq('\\frac{1}{2}bh'), T(' and see page '), xref('h2', 'page', '1'), T('.')], { pstyle: 'quote' }),
    P([eq('x=\\sqrt{2}', { display: true })]),
    { type: 'orderedList', attrs: { listType: '1', start: 1 }, content: [li(T('Dear '), field('Class')), li(T('Solve '), eq('x^2=9'))] },
    { type: 'textBox', attrs: { style: 'box', tone: 'mist' }, content: [P([T('In the box '), eq('a+b'), T(' for '), field('Class')])] },
    { type: 'textBox', attrs: { style: 'box', tone: 'mist', place: place({ x: 0, w: 200 }) }, content: [P('Beside the words')] }, P(LONG),
    ...Array.from({ length: 6 }, () => P(LONG.repeat(3))),
    H(2, 'After', { anchor: 'h2' }), P([shape('star5', { text: 'Now', place: place({ x: 420 }) }), T(LONG)]),
  ];
  await set(content);
  await shot('word-with-objects');
  const got = await d.evaluate(async (root) => {
    const [{ docxBlob, docBodyHtml, printDoc, prepareDocumentPrint, EXPORT_DEFAULT }, { LAYOUT_DEFAULT }, { docxToHtml }, { htmlToPdf }] = await Promise.all(['src/collab/export.ts', 'src/collab/documentLayout.ts', 'src/lib/docxImport.ts', 'src/lib/folderExport.ts'].map((f) => import(`${root}/${f}`)));
    const doc = document.querySelector('.cd-host .ProseMirror').editor.getJSON(), layout = { ...LAYOUT_DEFAULT, paged: true, watermark: { text: 'Draft' }, pageBorder: { line: 'solid', pt: 1, color: '#2f5fa8' } }, o = { ...EXPORT_DEFAULT, title: false, layout };
    const blob = await docxBlob(structuredClone(doc), 'T', o), back = await docxToHtml(blob, 'T.docx');
    const j = structuredClone(doc); await prepareDocumentPrint(j, ''); const pdf = await htmlToPdf(docBodyHtml(j, 'T', o), null, layout, 'T');
    window.__print = () => void printDoc(structuredClone(doc), 'T', o);
    // As text: a list of a million numbers is more than the browser hands over.
    const b64 = (u) => { let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); };
    return { file: b64(new Uint8Array(await blob.arrayBuffer())), pdf: b64(new Uint8Array(pdf)), back };
  }, base);
  got.file = Buffer.from(got.file, 'base64'); got.pdf = Buffer.from(got.pdf, 'base64');
  if (process.env.SHOTS) { await writeFile(process.env.SHOTS + '/together.docx', got.file); await writeFile(process.env.SHOTS + '/together.pdf', got.pdf); }
  const [paper] = await Promise.all([d.context().waitForEvent('page'), d.evaluate(() => { setTimeout(window.__print, 50); })]); await paper.waitForSelector('.pgx'); await paper.waitForTimeout(500);
  Object.assign(got, await paper.evaluate(() => {
    const pages = [...document.querySelectorAll('.pgx')], where = (sel) => pages.map((p) => p.querySelectorAll(':scope > ' + sel).length);
    const thing = pages.flatMap((p, i) => [...p.children].filter((x) => x.style.zIndex === '1' || x.style.zIndex === '-1').map((x) => { const r = x.getBoundingClientRect(), b = p.getBoundingClientRect(); return { page: i + 1, x: Math.round(r.left - b.left), y: Math.round(r.top - b.top), z: x.style.zIndex, words: x.textContent.trim() }; }));
    const nums = [...document.querySelectorAll('[data-pages-for]')].map((x) => x.textContent), after = pages.findIndex((p) => [...p.querySelectorAll('h2')].some((x) => x.textContent === 'After')) + 1;
    return { thing, nums, after, count: pages.length, marks: where('svg'), left: document.querySelectorAll('.pgx-view [data-place]').length };
  }));
  await shot('word-with-objects-print', paper); await paper.close();
  console.log(JSON.stringify({ thing: got.thing, nums: got.nums, after: got.after, count: got.count, lost: got.back.lost }));
  // On paper: every thing once, on its page, and the numbers in the text are those pages.
  assert.equal(got.thing.length, 4 + 0, 'each thing is on paper once'); assert.equal(got.left, 0); assert.equal(got.thing.filter((t) => t.z === '-1').length, 1);
  assert.ok(got.after > 1); assert.ok(got.nums.length >= 3 && got.nums.at(-1) === String(got.after), 'page numbers: ' + got.nums + ' / ' + got.after); assert.equal(got.thing.find((t) => t.words === 'Now').page, got.after);
  assert.ok(got.marks.every((n) => n >= 1), 'the page’s border and watermark are on every page');
  // The PDF breaks where print does (its last line, who made it, can need a page more).
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'), pdf = await getDocument({ data: new Uint8Array(got.pdf) }).promise, words = [];
  for (let i = 1; i <= pdf.numPages; i++) words.push((await (await pdf.getPage(i)).getTextContent()).items.map((x) => x.str).join(' '));
  assert.ok(pdf.numPages === got.count || pdf.numPages === got.count + 1, 'pages: ' + pdf.numPages); assert.match(words[0], /After\s+2/); assert.match(words[0], /Beside the words/); assert.match(words[got.after - 1], /After/); assert.match(words[got.after - 1], /Now/);

  // Out to Word and back.
  const nodes = (type) => editor((e, t) => { const out = []; e.state.doc.descendants((n, _p, up) => { if (n.type.name === t) out.push({ a: n.attrs, up: up.type.name, style: up.attrs.pstyle ?? null, align: up.attrs.textAlign ?? null, text: n.textContent }); }); return out; }, type);
  const before = { eq: await nodes('equation'), field: await nodes('mergeField') };
  await editor((e, html) => { e.commands.setContent(html); }, got.back.html); await d.waitForTimeout(900);
  await shot('word-with-objects-back');
  assert.deepEqual((await nodes('equation')).map((n) => [n.a.source.replace(/\s/g, ''), n.a.display, n.up, n.style]), before.eq.map((n) => [n.a.source.replace(/\s/g, ''), n.a.display, n.up, n.style]), 'equations');
  assert.deepEqual((await nodes('mergeField')).map((n) => n.a.name), before.field.map((n) => n.a.name), 'merge fields');
  assert.deepEqual((await nodes('picture')).map((n) => [n.a.alt, n.a.place?.wrap, Math.round(n.a.w)]), [['A stall', 'square', 200]]);
  assert.deepEqual((await nodes('docShape')).map((n) => [n.a.kind, n.a.fill, n.a.text, n.a.place?.wrap]), [['ellipse', 'green', '', 'behind'], ['star5', 'gold', 'Now', 'square']]);
  assert.deepEqual((await nodes('textBox')).map((n) => [n.text, !!n.a.place]), [['In the box  for ', false], ['Beside the words', true]]);
  assert.equal((await nodes('toc')).length, 1); assert.equal((await nodes('crossRef')).length, 1); assert.equal(got.back.start.layout.watermark.text, 'Draft');
  assert.deepEqual(got.back.lost, []);
  console.log('Objects, equations and merge fields with styles and references, to Word and back: pass');
});
