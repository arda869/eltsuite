// Equations in a Collab document, in a real browser: made from the menu, typed, built with the buttons, in the line and
// on a line of their own, undo, print, PDF, the Word file and back, viewing, dark and a phone.
// Run: node test/collab-equations-ui.mjs (EQUATIONS_PORT, SHOTS=<folder>, REUSE=1).
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { collabDoc, P, T, until } from './collab-doc-kit.mjs';
await collabDoc(Number(process.env.EQUATIONS_PORT || 5955), async ({ ready, d, ctx, setDoc, shot, menuPick, editor, json, pane }) => {
  const all = async () => { const out = []; const walk = (n) => { if (n.type === 'equation') out.push({ source: n.attrs.source, display: n.attrs.display }); n.content?.forEach(walk); }; walk(await json()); return out; };
  const box = pane.getByRole('textbox', { name: 'Equation', exact: true });
  // An empty paragraph: on its own line, ready to type in. Enter goes back to the words.
  await setDoc({ type: 'paragraph' }); await editor((e) => { e.commands.focus('start'); }); await menuPick('Insert', 'Equation'); await box.waitFor();
  await until(() => box.evaluate((e) => document.activeElement === e || document.activeElement.outerHTML.slice(0, 200)), 'ready to type in');
  await d.keyboard.type('x = (-b +- sqrt(b^2 - 4ac))/(2a)'); await until(async () => (await d.locator('.cd-host .eq math msqrt').count()) === 1, 'drawn as it is typed');
  assert.deepEqual(await all(), [{ source: 'x = (-b +- sqrt(b^2 - 4ac))/(2a)', display: true }]); await shot('equation-typed');
  assert.equal((await json()).content[0].attrs.textAlign, 'center'); await d.keyboard.press('Enter'); await d.keyboard.type(' ok'); assert.ok((await editor((e) => e.getText())).endsWith(' ok'));
  // Built with the buttons: each place in turn with Tab.
  await setDoc(P('Speed is found like this, and the answer is in metres.')); await editor((e) => { e.commands.focus(27); }); await menuPick('Insert', 'Equation'); await until(() => box.evaluate((e) => document.activeElement === e), 'ready');
  await pane.getByRole('button', { name: 'Fraction', exact: true }).click(); await d.keyboard.type('distance'); await d.keyboard.press('Tab'); await d.keyboard.type('time'); await until(async () => (await all())[0]?.source === '\\frac{distance}{time}' || (await all()), 'built');
  await d.keyboard.type('}'); await d.keyboard.press('Backspace');
  // The group's list is the suite's own list.
  assert.equal((await all())[0].display, false, 'in the line of words');
  // On its own line, and one undo.
  await pane.getByRole('radio', { name: 'On its own line' }).click(); await until(async () => (await json()).content.length === 3, 'three paragraphs'); await shot('equation-pane');
  await editor((e) => { e.commands.focus(); }); await d.keyboard.press('Control+z'); await until(async () => (await json()).content.length === 1 || (await json()).content.length, 'one undo');
  // A click only selects; a command we don't know is said.
  const before = JSON.stringify(await json()); await d.locator('.cd-host .eq-node').click(); assert.equal(JSON.stringify(await json()), before);
  await d.locator('.cd-host .eq-node').dblclick(); await box.waitFor(); await box.fill('\\foo'); await pane.getByText('We don’t know \\foo.').waitFor();

  // On paper, in the PDF, in a Word file and back.
  const eq = (source, display = false) => ({ type: 'equation', attrs: { source, display } });
  await setDoc({ type: 'heading', attrs: { level: 1 }, content: [T('Numbers in the news')] }, P('The average of the class is ', eq('\\bar{x} = \\frac{\\sum x}{n}'), ', and ', eq('a^2 + b^2 = c^2'), ' is known as the theorem of Pythagoras. Half is ', eq('1/2'), ' of it all, and the words carry on after it to the next line.'),
    { type: 'paragraph', attrs: { textAlign: 'center' }, content: [eq('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', true)] }, { type: 'paragraph', attrs: { textAlign: 'center' }, content: [eq('\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}, \\quad \\int_0^1 x^2 \\, dx = \\frac{1}{3}', true)] },
    { type: 'paragraph', attrs: { textAlign: 'center' }, content: [eq('\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix} \\ne \\begin{cases} x & "if" x > 0 \\\\ -x & "if not" \\end{cases}', true)] },
    P(eq('"subject" + "verb" + "object"'), ' and ', eq('2"H"_2 + "O"_2 \\to 2"H"_2"O"')),
    { type: 'textBox', attrs: { label: 'Remember' }, content: [P('Speed is ', eq('"speed" = \\frac{"distance"}{"time"}'), '.')] },
    { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [P('A quarter')] }, { type: 'tableCell', content: [P(eq('1/4'))] }] }] }, P('The end.'));
  await d.waitForTimeout(800); await editor((e) => { e.commands.focus('end'); }); await shot('equations');
  const boxes = () => d.locator('.cd-host .eq math').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; })); assert.ok((await boxes()).every(([w, h]) => w > 4 && h > 8), 'each is drawn');
  assert.ok(await d.evaluate(() => document.fonts.check('16px "STIX Two Math"')), 'in our own maths font');
  await d.evaluate(() => { window.open = ((o) => () => { const w = o('about:blank', '_blank', 'width=900,height=1000'); w.print = () => { w.__printed = 1; }; return w; })(window.open); });
  const [paper] = await Promise.all([ctx.waitForEvent('page'), menuPick('File', 'Print')]);
  await paper.waitForFunction(() => window.__printed, null, { timeout: 60000 }); assert.equal(await paper.locator('.eq math').count(), 10, 'each once on paper'); if (process.env.SHOTS) { await paper.waitForTimeout(500); await paper.screenshot({ path: process.env.SHOTS + '/equations-print.png', fullPage: true }); } await paper.close();
  const files = await d.evaluate(async () => {
    const [{ docxBlob, docBodyHtml, EXPORT_DEFAULT, prepareDocumentPrint }, { LAYOUT_DEFAULT }, { htmlToPdf }, { docxToHtml }, { unzipSync, strFromU8 }] = await Promise.all(['/src/collab/export.ts', '/src/collab/documentLayout.ts', '/src/lib/folderExport.ts', '/src/lib/docxImport.ts', '/@id/fflate'].map((p) => import(p)));
    const json = document.querySelector('.cd-host .ProseMirror').editor.getJSON(), o = { ...EXPORT_DEFAULT, title: false, pageNumbers: false, layout: { ...LAYOUT_DEFAULT, paged: true } };
    const docx = await docxBlob(structuredClone(json), 'T', o), back = await docxToHtml(new File([docx], 't.docx')), j = structuredClone(json); await prepareDocumentPrint(j, ''); const pdf = await htmlToPdf(docBodyHtml(j, 'T', o), null, o.layout, 'T'), b64 = (u) => { let s = ''; for (const c of u) s += String.fromCharCode(c); return btoa(s); };
    const bytes = new Uint8Array(await docx.arrayBuffer()); return { xml: strFromU8(unzipSync(bytes)['word/document.xml']), back, docx: b64(bytes), pdf: b64(new Uint8Array(pdf)) };
  });
  if (process.env.KEEP) { writeFileSync(process.env.KEEP + '/t.docx', Buffer.from(files.docx, 'base64')); writeFileSync(process.env.KEEP + '/t.pdf', Buffer.from(files.pdf, 'base64')); }
  assert.equal((files.xml.match(/<m:oMath[ >]/g) ?? []).length, 9, 'real equations (a box with more than words is a picture)'); assert.equal((files.xml.match(/<m:oMathPara /g) ?? []).length, 3); assert.ok(!files.back.lost.join().includes('Equation'));
  const was = await all(); await editor((e, html) => { e.commands.setContent(html); }, files.back.html); await d.waitForTimeout(500); const back = await all(); assert.equal(back.length, 9); assert.deepEqual(back.map((a) => a.display), was.filter((a) => !a.source.startsWith('"speed"')).map((a) => a.display));

  // Its colour is there for everyone, and after opening the document again.
  await editor((e) => { let at = 0; e.state.doc.descendants((n, p) => { if (n.type.name === 'equation' && !at) at = p; }); e.chain().setTextSelection({ from: at, to: at + 1 }).setMark('textColor', { color: '#b3261e' }).run(); }); await d.waitForTimeout(1500); await d.reload(); await ready(); await d.waitForTimeout(1200);
  assert.equal(await editor((e) => { let c = null; e.state.doc.descendants((n) => { if (n.type.name === 'equation' && !c) c = n.marks.find((m) => m.type.name === 'textColor')?.attrs.color ?? 'none'; }); return c; }), '#b3261e');

  // Dark, viewing, a phone.
  await d.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot('equations-dark'); await d.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Viewing/ }).first().click(); await until(async () => (await d.locator('.cd-view .eq math').count()) === 9 || (await d.locator('.cd-view').first().innerHTML()).slice(0, 600), 'someone who can only view sees them');
  await d.setViewportSize({ width: 390, height: 780 }); await d.waitForTimeout(800); await shot('equations-phone'); assert.ok(await d.evaluate(() => document.documentElement.scrollWidth <= 391), 'nothing runs off a phone');
  console.log('PASS equations: typed, built, undo, own line, print, PDF, Word and back, viewing, phone');
});
