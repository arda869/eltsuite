// Mail merge in a Collab document, in a real browser: a class's learners, fields, looking at each person, a document
// and a PDF with a page each, a pasted table and a CSV file, an organisation's rule on names, Word and back, a
// learner, a phone. Run: node test/collab-merge-ui.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { collabDoc, P, T, until } from './collab-doc-kit.mjs';
const F = (name, ...marks) => ({ type: 'mergeField', attrs: { name }, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) });
await collabDoc(Number(process.env.MERGE_PORT || 5956), async ({ d, ctx, base, setDoc, shot, menuPick, editor, json, ready, errors }) => {
  const pane = d.getByRole('dialog', { name: 'Mail merge' }), page = d.locator('.cd-host .ProseMirror'), seen = () => page.innerText().then((t) => t.replace(/\u200b/g, ''));
  const choose = async (name) => { await pane.getByRole('button', { name: 'Class', exact: true }).or(pane.locator('.mm-part').first().locator('[aria-haspopup=listbox]')).first().click(); await d.getByRole('option', { name }).first().click(); await pane.getByRole('group', { name: 'People' }).waitFor(); };
  const open = async () => { await menuPick('Tools', 'Mail merge…'); await pane.waitFor(); };
  const add = (n) => pane.getByRole('button', { name: `Add ${n}`, exact: true }).click();
  const C = (...c) => ({ type: 'paragraph', attrs: { textAlign: 'center' }, content: c });

  // A certificate for each learner of a class.
  await setDoc({ type: 'heading', attrs: { level: 1, textAlign: 'center' }, content: [T('Certificate of achievement')] }, C(T('This is to say that')), C(T('X', 'bold')), C(T('finished the course “Better writing”.')));
  await open(); await pane.getByText('No emails are sent.').waitFor(); assert.ok(await pane.getByRole('button', { name: 'Make a document' }).isDisabled());
  await choose('Demo class');
  assert.deepEqual(await pane.locator('.mm-field').allInnerTexts(), ['First name', 'Full name', 'First name and initial', 'Class', 'Level', 'Teacher'], 'no email address is offered');
  assert.equal(await pane.locator('.mm-people label:not(.mm-all)').count(), 6);
  await editor((e) => { let at = 0; e.state.doc.descendants((n, p) => { if (n.text === 'X') at = p; }); e.chain().focus().setTextSelection({ from: at, to: at + 1 }).run(); });
  await add('Full name'); await until(async () => (await seen()).includes('«Full name»') || seen(), 'the field goes in');
  assert.deepEqual(await editor((e) => { let m = null; e.state.doc.descendants((n) => { if (n.type.name === 'mergeField') m = n.marks.map((x) => x.type.name); }); return m; }), ['bold'], 'like the words it takes the place of');
  await d.keyboard.press('Control+z'); await until(async () => !(await seen()).includes('«Full name»') || seen(), 'one undo'); await d.keyboard.press('Control+y'); await until(async () => (await seen()).includes('«Full name»') || seen(), 'and back');
  assert.ok(await page.locator('strong .mf').count(), 'still bold after undo and redo'); assert.equal(await d.locator('.older-banner').count(), 0);
  await editor((e) => { e.commands.focus('end'); }); await add('Class'); await until(async () => (await seen()).includes('«Class»') || seen(), 'another');
  await pane.getByRole('button', { name: 'Next person' }).click(); await until(async () => (await seen()).includes('Ana Silva') || seen(), 'shows the first'); await pane.getByText('1 of 6').waitFor(); await shot('merge');
  assert.ok(!JSON.stringify(await json()).includes('Ana Silva'), 'only on this screen');
  await pane.getByRole('button', { name: 'Next person' }).click(); await until(async () => (await seen()).includes('Ken Ho') || seen(), 'and the next');
  await pane.getByRole('checkbox', { name: 'Tom Baker' }).uncheck(); await pane.getByText('5 people, each starting on a new page.').waitFor();
  await pane.getByRole('button', { name: 'Show the fields' }).click(); await until(async () => (await seen()).includes('«Full name»') || seen(), 'the fields again');

  // As a PDF, and as a document.
  await pane.getByRole('button', { name: 'Make a PDF' }).click(); const pdf = d.getByRole('dialog', { name: /\(5 people\)/ }); await pdf.waitFor({ timeout: 90000 }); await d.waitForTimeout(1500); await shot('merge-pdf');
  const [got] = await Promise.all([d.waitForEvent('download'), pdf.getByRole('button', { name: 'Download' }).click()]); assert.equal((await PDFDocument.load(readFileSync(await got.path()))).getPageCount(), 5, 'a page each');
  await d.keyboard.press('Escape'); await d.getByRole('button', { name: 'Close without saving' }).click(); await pdf.waitFor({ state: 'detached' });
  assert.ok(await pane.isVisible());
  await pane.getByRole('button', { name: 'Make a document' }).click(); const link = pane.getByRole('link', { name: /\(5 people\)/ }); await link.waitFor({ timeout: 60000 }); await shot('merge-made');
  const file = await d.evaluate((href) => JSON.parse(localStorage.mockfs)['sharedDocs/' + href.split('/').pop()], await link.getAttribute('href')); assert.deepEqual([file.owner, file.memberIds, file.kind], ['teacher1', [], 'doc'], 'the teacher’s own, shared with nobody');
  const [two] = await Promise.all([ctx.waitForEvent('page'), link.evaluate((a) => { window.open(a.href); })]); // the stand-in keeps who is signed in per window
  two.on('pageerror', (e) => errors.push(e.message)); await two.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor?.getText().includes('Sara Lee'), null, { timeout: 120000 });
  const made = await two.evaluate(() => document.querySelector('.cd-host .ProseMirror').editor.getJSON()); assert.equal(made.content.filter((n) => n.type === 'docPageBreak').length, 4); assert.ok(!JSON.stringify(made).includes('mergeField') && !JSON.stringify(made).includes('Tom Baker')); assert.ok(JSON.stringify(made).includes('Demo class')); assert.ok(await two.locator('.cd-host strong').filter({ hasText: 'Sara Lee' }).count(), 'in bold');
  await two.waitForTimeout(1500); if (process.env.SHOTS) await two.screenshot({ path: process.env.SHOTS + '/merge-document.png' });
  await two.reload(); await two.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor?.getText().includes('Sara Lee'), null, { timeout: 120000 }); await two.close();
  assert.ok(JSON.stringify(await json()).includes('mergeField'), 'the first document keeps its fields');

  // A pasted table, and a field it doesn't have.
  await pane.getByRole('button', { name: 'A table' }).click(); await pane.getByRole('textbox', { name: 'Table' }).fill('just words'); await pane.getByRole('button', { name: 'Use this table' }).click(); await pane.getByText('We couldn’t find a table in that.').waitFor();
  await pane.getByRole('textbox', { name: 'Table' }).fill('Full name\tHours\nJosé Pérez\t40\nAylin Ç\t'); await pane.getByRole('button', { name: 'Use this table' }).click(); await pane.getByText('2 people, 2 columns').waitFor(); await pane.getByText('«Class» isn’t in this table').waitFor(); await shot('merge-table');
  await pane.getByRole('button', { name: 'Use another table' }).click(); await pane.locator('input[type=file]').setInputFiles({ name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from('Full name,Class\r\n"Lee, Ann",B2\r\n') }); await pane.getByText('1 person, 2 columns').waitFor();
  await pane.getByRole('button', { name: 'Next person' }).click(); await until(async () => (await seen()).includes('Lee, Ann') || seen(), 'from the file'); await d.keyboard.press('Escape'); await pane.waitFor({ state: 'detached' }); await until(async () => (await seen()).includes('«Full name»') || seen(), 'closing shows the fields');
  await d.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await open(); await choose('Demo class'); await shot('merge-dark'); await d.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); await pane.getByRole('button', { name: 'Close mail merge' }).click();

  // Word, and back.
  const files = await d.evaluate(async () => {
    const [{ docxBlob, docBodyHtml, EXPORT_DEFAULT }, { docxToHtml }, { unzipSync, strFromU8 }] = await Promise.all(['/src/collab/export.ts', '/src/lib/docxImport.ts', '/@id/fflate'].map((p) => import(p)));
    const json = document.querySelector('.cd-host .ProseMirror').editor.getJSON(), docx = await docxBlob(structuredClone(json), 'T', { ...EXPORT_DEFAULT, title: false });
    return { xml: strFromU8(unzipSync(new Uint8Array(await docx.arrayBuffer()))['word/document.xml']), back: await docxToHtml(new File([docx], 't.docx')), html: docBodyHtml(json, 'T', EXPORT_DEFAULT) };
  });
  assert.ok(files.xml.includes(' MERGEFIELD &quot;Full name&quot; '), 'a merge field in the file'); assert.match(files.back.html, /<strong><span data-merge-field="Full name"><\/span><\/strong>|<b><span data-merge-field="Full name"><\/span><\/b>/); assert.ok(!files.back.html.includes('«')); assert.match(files.html, /<strong>«Full name»<\/strong>/);
  await editor((e, html) => { e.commands.setContent(html); }, files.back.html); assert.equal((JSON.stringify(await json()).match(/"mergeField"/g) ?? []).length, 2);
  // As Word itself writes one, over several runs.
  const word = await d.evaluate(async () => {
    const { markFields } = await import('/src/collab/merge/word.ts'), W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', c = (t) => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`;
    const x = new DOMParser().parseFromString(`<w:body ${W}><w:p><w:r><w:t>Dear </w:t></w:r>${c('begin')}<w:r><w:instrText> MERGEFIELD First</w:instrText></w:r><w:r><w:instrText>_Name \\* MERGEFORMAT </w:instrText></w:r>${c('separate')}<w:r><w:rPr><w:b/></w:rPr><w:t>«First_Name»</w:t></w:r>${c('end')}<w:r><w:t>, page </w:t></w:r>${c('begin')}<w:r><w:instrText> PAGE </w:instrText></w:r>${c('separate')}<w:r><w:t>1</w:t></w:r>${c('end')}<w:fldSimple w:instr=" MERGEFIELD Town "><w:r><w:t>«Town»</w:t></w:r></w:fldSimple></w:p></w:body>`, 'application/xml');
    markFields(x.documentElement); return new XMLSerializer().serializeToString(x);
  });
  assert.match(word, /<w:r><w:rPr><w:b\/><\/w:rPr><w:mergeName w:val="First Name"\/><\/w:r>/); assert.match(word, /w:val="Town"/); assert.match(word, / PAGE /); assert.ok(!word.includes('«'));

  // An organisation that lets first names show, and no more. A class the teacher can only look at isn't offered.
  await d.evaluate(() => { const f = JSON.parse(localStorage.mockfs), id = JSON.parse(localStorage.mockdemo).classId; f['orgs/strict'] = { name: 'Strict', adminEmails: [], teachers: {}, policy: { nameChoices: ['first'], emailChoices: ['off'] } }; f['classes/' + id].org = 'strict'; f['classes/look'] = { ...f['classes/' + id], name: 'Someone else’s', teacherId: 'other', teacherIds: ['teacher1'], coTeachers: { teacher1: { role: 'viewer', email: '', name: '' } } }; localStorage.mockfs = JSON.stringify(f); });
  await d.reload(); await ready(); await d.waitForTimeout(1200); await open(); await pane.locator('.mm-part').first().locator('[aria-haspopup=listbox]').click(); assert.equal(await d.getByRole('option', { name: /Someone else/ }).count(), 0); await d.getByRole('option', { name: 'Demo class' }).click(); await pane.locator('.mm-field').first().waitFor();
  assert.deepEqual(await pane.locator('.mm-field').allInnerTexts(), ['First name', 'Class', 'Level', 'Teacher']); assert.ok(!(await pane.innerText()).includes('Silva'), 'nor in the list');

  // A phone, and someone who only looks.
  await d.setViewportSize({ width: 390, height: 780 }); await d.waitForTimeout(600); if (!(await pane.isVisible())) { await d.locator('.cd-bar, .cd-phonebar').getByRole('button', { name: 'Menu' }).or(d.getByRole('button', { name: 'Menu', exact: true })).first().click(); await d.getByRole('menuitem', { name: 'Tools' }).click(); await d.getByRole('menuitem', { name: 'Mail merge…' }).click(); await pane.waitFor(); }
  await shot('merge-phone'); const b = await pane.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= 390 && b.y >= 0 && b.y + b.height <= 780, JSON.stringify(b)); assert.ok(await d.evaluate(() => document.documentElement.scrollWidth <= 391));
  await d.keyboard.press('Escape'); await d.setViewportSize({ width: 1440, height: 900 }); await d.waitForTimeout(500);
  await d.locator('.cd-mode button').first().click(); await d.getByRole('option', { name: /^Viewing/ }).first().click(); await until(async () => (await d.locator('.cd-view').first().innerText()).includes('«Full name»') || (await d.locator('.cd-view').first().innerText()), 'the field is there to read');
  console.log('PASS mail merge: class, fields, looking, PDF, document, table, file, Word and back, rules on names, phone, viewing');
});
