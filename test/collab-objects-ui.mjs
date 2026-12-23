// Things that stand free on a Collab document's page, in a real browser with Firebase simulated: making a shape,
// choosing how the words go round it, dragging, undo, Pages and Pageless, print, PDF, the Word file and back,
// viewing, dark and a phone. Run: node test/collab-objects-ui.mjs (OBJECTS_PORT, SHOTS=<folder>, REUSE=1).
import assert from 'node:assert/strict';
import { collabDoc, P, T, until } from './collab-doc-kit.mjs';
const L = 'Markets are places where people meet as well as shop. In many towns the weekly market is the busiest day of all, and stallholders know their regular customers by name. ';
await collabDoc(Number(process.env.OBJECTS_PORT || 5951), async ({ d, ctx, setDoc, shot, menuPick, editor, pane, json, base }) => {
  const pl = (o) => ({ side: 'both', from: 'text', x: 0, y: 0, gap: 12, z: 0, rot: 0, ...o });
  const png = await d.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#88b0a0'; x.fillRect(0, 0, 400, 300); x.fillStyle = '#eeeedd'; x.arc(200, 150, 90, 0, 7); x.fill(); return c.toDataURL('image/png'); });
  const find = async (type) => { const out = []; const walk = (n) => { if (n.type === type) out.push(n); n.content?.forEach(walk); }; walk(await json()); return out; };
  // No line of words lies under a thing the words go round.
  const clear = (sel) => d.evaluate((sel) => {
    const el = document.querySelector('.cd-host ' + sel), r = el.getBoundingClientRect(), hits = [];
    for (const p of document.querySelectorAll('.cd-host .ProseMirror > p')) { const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); for (let t = w.nextNode(); t; t = w.nextNode()) { if (el.contains(t)) continue; const g = document.createRange(); g.selectNodeContents(t); for (const b of g.getClientRects()) if (b.width > 1 && b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1) hits.push([b.left, b.top, b.width].map(Math.round).join()); } }
    return hits.length ? hits.join(' ') : true;
  }, sel);

  // 1. A shape from the Insert menu stands over the words; its settings are in the pane.
  await setDoc(P(L.repeat(2)), P(L.repeat(5)), P(L.repeat(4)), P(L.repeat(4)));
  await editor((e) => { e.commands.focus(400); });
  await menuPick('Insert', 'Shape', 'Star');
  await until(async () => (await find('docShape')).length === 1, 'a shape');
  const place = pane.locator('.pl-wraps');
  await place.waitFor();
  const wrap = (name) => place.getByRole('radio', { name: new RegExp('^' + name) });
  assert.equal(await wrap('In front').getAttribute('aria-checked'), 'true');
  const shape = d.locator('.cd-host .node-docShape'), at = async () => { const b = await shape.boundingBox(); return [b.x, b.y, b.width, b.height].map(Math.round); };

  // 2. The words go round it on both sides, then on one, then above and below. A click only selects.
  await wrap('Square').click(); await d.waitForTimeout(300);
  await pane.getByRole('button', { name: 'Middle', exact: true }).click(); await d.waitForTimeout(500);
  await until(() => clear('.node-docShape .shp'), 'no words under it');
  assert.ok(await d.locator('.cd-host .wrap-gap').count() > 3);
  await shot('objects-square');
  const before = JSON.stringify(await json()), stood = await at();
  await d.locator('.cd-host .ProseMirror > p').last().click(); await shape.click(); await d.waitForTimeout(300);
  assert.equal(JSON.stringify(await json()), before, 'a click changes nothing'); assert.deepEqual(await at(), stood);
  await wrap('Top and bottom').click(); await d.waitForTimeout(400); await until(() => clear('.node-docShape .shp'), 'none beside it');
  // Undo takes back one step.
  await d.keyboard.press('Control+z'); await until(async () => (await find('docShape'))[0].attrs.place.wrap === 'square', 'undo is one step');

  // 3. Dragging by its six dots; a shape stays where it is dropped, and one undo brings it back.
  const grip = async () => { await shape.click(); const g = d.locator('.el-rail .el-grip').first(); await g.waitFor(); return g.boundingBox(); };
  let g = await grip(); const from = await at(), was = (await find('docShape'))[0].attrs.place;
  await d.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await d.mouse.down(); await d.mouse.move(g.x + 60, g.y + 40, { steps: 5 }); await d.mouse.move(g.x + g.width / 2 + 150, g.y + g.height / 2 + 90, { steps: 8 }); await d.mouse.up(); await d.waitForTimeout(700);
  const now = await at();
  assert.ok(Math.abs(now[0] - from[0] - 150) < 12 && Math.abs(now[1] - from[1] - 90) < 12, `it went with the pointer: ${from} to ${now}`);
  await until(() => clear('.node-docShape .shp'), 'the words went round it again');
  await d.keyboard.press('Control+z'); await d.waitForTimeout(400);
  assert.deepEqual((await find('docShape'))[0].attrs.place, was, 'one undo puts it back');

  // 4. In Pages: fixed to the page it stays there when the text above grows.
  await menuPick('View', 'Page layout', 'Pages'); await d.locator('.pg-paper').waitFor(); await d.waitForTimeout(700);
  await shape.click(); await pane.getByRole('button', { name: 'Stays on the page' }).or(pane.getByRole('radio', { name: 'Stays on the page' })).click(); await d.waitForTimeout(500);
  assert.equal((await find('docShape'))[0].attrs.place.from, 'page');
  const y = async () => d.evaluate(() => Math.round(document.querySelector('.cd-host .node-docShape').getBoundingClientRect().top - document.querySelector('.pg-paper').getBoundingClientRect().top));
  const y0 = await y();
  await editor((e) => { e.commands.insertContentAt(0, { type: 'paragraph', content: [{ type: 'text', text: 'One more line at the top.' }] }); }); await d.waitForTimeout(700);
  assert.ok(Math.abs((await y()) - y0) < 2, 'it stays on the page');

  // 5. A page of everything: picture, shapes and a box, on paper and in the files.
  await setDoc(P(L.repeat(2)), { type: 'paragraph', content: [{ type: 'picture', attrs: { src: png, alt: 'A stall', w: 200, place: pl({ wrap: 'square', x: 200, y: 30 }) } }, T(L.repeat(5))] },
    { type: 'paragraph', content: [{ type: 'docShape', attrs: { kind: 'star5', w: 120, h: 116, fill: 'gold', place: pl({ wrap: 'square', x: 0, y: 10, rot: 15 }) } }, T(L.repeat(4))] },
    { type: 'textBox', attrs: { style: 'info', tone: 'sand', label: 'Tip', place: pl({ wrap: 'square', x: 380, w: 220 }) }, content: [P('Remember to use the past simple.')] }, P(L.repeat(4)),
    { type: 'paragraph', content: [{ type: 'docShape', attrs: { kind: 'ellipse', w: 200, h: 60, text: 'Behind', fill: 'blue', place: pl({ wrap: 'behind', x: 100, y: 10 }) } }, T(L.repeat(3))] },
    { type: 'paragraph', content: [{ type: 'docShape', attrs: { kind: 'wedgeRoundRectCallout', w: 180, h: 90, text: 'Hello there', fill: 'white', place: pl({ wrap: 'tb', x: 200 }) } }, T(L.repeat(6))] }, P(L.repeat(5)),
    { type: 'paragraph', content: [{ type: 'docShape', attrs: { kind: 'arrow2', w: 180, h: 16, line: 'red', lw: 3, place: pl({ wrap: 'front', from: 'page', x: 300, y: 500 }) } }, T(L.repeat(3))] });
  await d.waitForTimeout(1200);
  for (const s of ['.node-picture', '.node-textBox']) await until(() => clear(s), 'no words under ' + s);
  await d.evaluate(() => document.querySelector('.cd-host .ProseMirror > p').scrollIntoView()); await shot('objects-page');
  const screen = await d.evaluate(() => { const pr = document.querySelector('.pg-paper').getBoundingClientRect(), z = pr.width / 794, page = 1123 + 24; return [...document.querySelectorAll('.cd-host [data-place]')].map((e) => { const r = e.getBoundingClientRect(), y = ((r.top + r.bottom) / 2 - pr.top) / z; return [Math.floor(y / page), Math.round(((r.left + r.right) / 2 - pr.left) / z)]; }); });
  await d.evaluate(() => { window.open = ((o) => () => { const w = o('about:blank', '_blank', 'width=900,height=1000'); w.print = () => { w.__printed = 1; }; return w; })(window.open); });
  const [paper] = await Promise.all([ctx.waitForEvent('page'), menuPick('File', 'Print')]);
  await paper.waitForFunction(() => window.__printed, null, { timeout: 60000 });
  const printed = await paper.evaluate(() => [...document.querySelectorAll('.pgx')].map((p) => { const b = p.getBoundingClientRect(); return [...p.querySelectorAll(':scope > .pl-thing')].map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.left + r.right) / 2 - b.left); }); }));
  assert.equal(printed.flat().length, 6, 'each thing once on paper');
  const paperPlaces = printed.flatMap((xs, i) => xs.map((x) => `${i}:${Math.round(x / 6)}`)).sort(), screenPlaces = screen.map(([p, x]) => `${p}:${Math.round(x / 6)}`).sort();
  assert.ok(paperPlaces.every((p, i) => p.split(':')[0] === screenPlaces[i].split(':')[0] && Math.abs(p.split(':')[1] - screenPlaces[i].split(':')[1]) <= 2), `print stands them as the screen does: ${paperPlaces} / ${screenPlaces}`);
  await paper.close();

  const files = await d.evaluate(async () => {
    const [{ docxBlob, docBodyHtml, EXPORT_DEFAULT, prepareDocumentPrint }, { LAYOUT_DEFAULT }, { htmlToPdf }, { docxToHtml }, { unzipSync, strFromU8 }] = await Promise.all(['/src/collab/export.ts', '/src/collab/documentLayout.ts', '/src/lib/folderExport.ts', '/src/lib/docxImport.ts', '/@id/fflate'].map((p) => import(p)));
    const json = document.querySelector('.cd-host .ProseMirror').editor.getJSON(), o = { ...EXPORT_DEFAULT, title: false, pageNumbers: false, layout: { ...LAYOUT_DEFAULT, paged: true } };
    const docx = await docxBlob(structuredClone(json), 'T', o), back = await docxToHtml(new File([docx], 't.docx'));
    const j = structuredClone(json); await prepareDocumentPrint(j, ''); const pdf = await htmlToPdf(docBodyHtml(j, 'T', o), null, o.layout, 'T');
    return { xml: strFromU8(unzipSync(new Uint8Array(await docx.arrayBuffer()))['word/document.xml']), back, pages: (new TextDecoder('latin1').decode(pdf).match(/\/Type \/Page\b/g) ?? []).length, left: document.querySelectorAll('[data-pdfhost]').length };
  });
  const count = (re) => (files.xml.match(re) ?? []).length;
  assert.equal(count(/<wp:anchor /g), 6); assert.equal(count(/<pic:pic/g), 1); assert.equal(count(/<wps:wsp>/g), 5, 'shapes and the box are real ones');
  assert.equal(count(/behindDoc="1"/g), 1); assert.equal(count(/<wp:wrapTopAndBottom/g), 1); assert.match(files.xml, /rot="900000"/); assert.match(files.xml, /Remember to use the past simple/);
  assert.ok(files.pages >= 2, 'PDF pages: ' + files.pages); assert.equal(files.left, 0, 'nothing left on the page after the PDF');
  await editor((e, html) => { e.commands.setContent(html); }, files.back.html); await d.waitForTimeout(800);
  const back = [...await find('picture'), ...await find('textBox'), ...await find('docShape')].map((n) => n.attrs.place);
  assert.deepEqual(back.map((p) => p?.wrap), ['square', 'square', 'square', 'behind', 'tb', 'front'], 'the Word file opens as it was');
  assert.equal(back[2].rot, 15); assert.equal(back[5].from, 'page');
  const kinds = (await find('docShape')).map((n) => [n.attrs.kind, n.attrs.text, n.attrs.fill]);
  assert.deepEqual(kinds, [['star5', '', 'gold'], ['ellipse', 'Behind', 'blue'], ['wedgeRoundRectCallout', 'Hello there', 'white'], ['arrow2', '', '']]);

  // 6. Dark, viewing, and a phone, where they stand in line.
  await d.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot('objects-dark'); await d.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Viewing/ }).first().click(); await d.waitForTimeout(1200);
  await shot('objects-viewing'); assert.ok(await d.locator('.cd-view .wrap-gap').count() > 3, 'the words go round them for someone who can only view');
  await d.setViewportSize({ width: 390, height: 780 }); await d.waitForTimeout(1200); await shot('objects-phone');
  assert.ok(await d.evaluate(() => document.documentElement.scrollWidth <= 391), 'nothing runs off a phone');
  console.log('PASS things that stand free: shapes, words round them, dragging, undo, pages, print, PDF, Word and back, viewing, phone');
});
