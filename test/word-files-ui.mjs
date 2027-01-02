// Word files in the real app, in a browser with Firebase simulated (test/mock): opening one in My Files (with a
// password too), downloading with or without its comments and suggestions, a password on a download, and comparing
// two documents. Run: node test/word-files-ui.mjs (WORD_FILES_PORT to change the port, SHOTS=<folder> for pictures).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';

const port = process.env.WORD_FILES_PORT || '5358', base = 'http://127.0.0.1:' + port, shots = process.env.SHOTS;
const up = () => fetch(base + '/dev.html').then((r) => r.ok, () => false);
const server = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
const until = async (f, what) => { let got; for (let i = 0; i < 150; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };
const say = (t) => console.log('ok ' + t);
try {
  for (let i = 0; i < 240 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1, acceptDownloads: true });
  const errors = [], watch = (p) => { p.setDefaultTimeout(30000); p.setDefaultNavigationTimeout(180000); p.on('pageerror', (e) => errors.push(e.message)); return p; };
  const d = watch(await ctx.newPage());
  const shot = async (name, p = d) => { if (shots) { mkdirSync(shots, { recursive: true }); await p.waitForTimeout(350); await p.screenshot({ path: `${shots}/${name}.png` }); } };
  const ready = (p) => p.waitForFunction(() => document.querySelector('.ProseMirror')?.editor, null, { timeout: 120000 });

  // Two Word files made by the checks’ own pages: one of everything, and the same with a password.
  const h = watch(await ctx.newPage()), files = {};
  for (const [page, key] of [['word-files-check', '__rich'], ['word-lock-check', '__lockedDocx']]) {
    await h.goto(`${base}/test/${page}.html`);
    await h.waitForFunction(() => document.documentElement.dataset.result, null, { timeout: 180000 });
    const said = await h.locator('pre').innerText();
    assert.ok(said.startsWith('PASS'), said);
    files[key] = Buffer.from(await h.evaluate((k) => window[k], key), 'base64');
    say(`${page}: ${said.split('\n').length - 1} checks`);
  }
  await h.close();

  await d.goto(base + '/dev.html?seed&as=teacher');
  await d.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const choose = async (name, buffer) => {
    await d.goto(base + '/archive').catch(() => d.goto(base + '/archive'));
    await d.locator('text=+ New').first().waitFor({ timeout: 120000 });
    await d.locator('input[type=file][multiple]:not([accept])').first().setInputFiles({ name, mimeType: DOCX, buffer });
    const w = d.getByRole('dialog', { name: 'A Word file' });
    await w.waitFor();
    return w;
  };

  // 1. A Word file with a password asks for it, says when it is wrong, and then opens.
  let w = await choose('Market locked.docx', files.__lockedDocx);
  const pass = w.getByLabel('This file has a password');
  await pass.waitFor();
  assert.ok(await w.getByRole('button', { name: 'Make a Collab document' }).isDisabled(), 'nothing to make before it opens');
  await pass.fill('nope'); await pass.press('Enter');
  await w.getByRole('alert').filter({ hasText: 'doesn’t open this file' }).waitFor();
  await shot('open-password');
  await pass.fill('Grün 42 – café'); await w.getByRole('button', { name: 'Open the file' }).click();
  await until(async () => await w.getByRole('button', { name: 'Make a Collab document' }).isEnabled(), 'it opens with the right one');
  assert.ok(!(await d.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes('Grün 42'), 'the password isn’t kept');
  await shot('open-word');
  await w.getByRole('button', { name: 'Make a Collab document' }).click();
  await d.waitForURL(/\/doc\//); await ready(d);
  await until(() => d.evaluate(() => document.querySelector('.ProseMirror').innerText.includes('Before you read')), 'its text');
  await d.waitForTimeout(1500);
  await shot('opened');
  const doc = await d.evaluate(() => document.querySelector('.ProseMirror').innerHTML + JSON.stringify(document.querySelector('.ProseMirror').editor.getJSON()));
  for (const [re, what] of [[/<h1/, 'headings'], [/data-pstyle="title"/, 'the title'], [/"kind":"end"/, 'the endnote'], [/<ins/, 'suggestions'], [/data-comment/, 'comments'], [/<table/, 'the table'], [/tbox-node/, 'the text box'], [/doc-section/, 'the section']]) assert.ok(re.test(doc), what);
  await d.evaluate(() => document.querySelector('.doc-section')?.scrollIntoView({ block: 'center' })); await shot('opened-end');
  await until(async () => { const n = await d.locator('.pg-sheet').count(); return n >= 2 || n; }, 'pages');
  const heads = await d.locator('.cd-page').innerText();
  assert.match(heads, /First page only/, 'the first page’s header');
  assert.match(heads, /City English/, 'the header after it');
  say('a Word file with a password opens with its page, headers, notes, comments and changes');
  // Its comments are under their writers’ names, and nobody can put words in their mouths.
  await d.getByText(/^Comments \(\d+\)$/).first().click();
  const thread = d.locator('.cx-row').filter({ hasText: 'Is it too hard?' }).first();
  await thread.waitFor();
  assert.match(await thread.innerText(), /Marta Silva/);
  await thread.locator('.cx-row-go').click(); const talk = d.locator('.cx-pop'); await talk.waitFor();
  assert.match(await talk.innerText(), /Marta Silva/); assert.match(await talk.innerText(), /From the Word file/); await shot('comments'); await d.keyboard.press('Escape');
  // The copy it started from goes once the document has its own.
  const id = d.url().match(/\/doc\/([^/?#]+)/)[1];
  await until(() => d.evaluate((id) => { const fs = JSON.parse(localStorage.getItem('mockfs')); return !Object.keys(fs).some((k) => k.startsWith(`sharedDocs/${id}/start/`)); }, id), 'the starting copy goes');
  await d.reload(); await ready(d);
  await until(() => d.evaluate(() => document.querySelector('.ProseMirror').innerText.includes('Before you read')), 'and the document is still all there');
  await until(() => d.locator('.cd-page').innerText().then((t) => /City English/.test(t)), 'with its headers');
  say('what it started from is not kept');

  // 2. The download asks what to keep when there is something to keep.
  const pick = async (page, top, ...path) => {
    const one = page.locator('.document-menu-one'); if (await one.isVisible()) { await one.click(); await page.waitForTimeout(300); const more = page.locator('.ctx-sheet').getByRole('menuitem', { name: 'More', exact: true }); if (await more.count()) await more.click(); for (const name of [top, ...path]) await page.getByRole('menuitem', { name, exact: true }).last().click(); return; } // on a phone the menus are in one
    await page.getByRole('menuitem', { name: top, exact: true }).click();
    for (const [i, name] of path.entries()) { const m = page.locator('.document-menu-popup').last(); await m.getByRole('menuitem', typeof name === 'string' ? { name, exact: true } : { name }).click(); if (i < path.length - 1) await page.locator('.document-submenu').nth(i).waitFor(); }
  };
  const got = async (page, act) => { const [f] = await Promise.all([page.waitForEvent('download'), act()]); return { name: f.suggestedFilename(), bytes: readFileSync(await f.path()) }; };
  const inWord = (b) => Object.entries(unzipSync(b)).filter(([k]) => /xml$/.test(k)).map(([, v]) => strFromU8(v)).join('\n');
  const win = d.getByRole('dialog', { name: 'Download' });
  await pick(d, 'File', 'Download', 'Word document (.docx)');
  await win.waitFor(); await shot('download');
  assert.ok(await win.getByRole('radio', { name: /Keep them/ }).isChecked(), 'keeping them is chosen');
  assert.match(await win.innerText(), /1 comment and 2 suggestions/);
  let f = await got(d, () => win.getByRole('button', { name: 'Download', exact: true }).click());
  assert.match(f.name, /\.docx$/);
  for (const re of [/Is it too hard\?/, /I think it is fine/, /w:author="Marta Silva"/, /<w:ins /, /<w:del /]) assert.match(inWord(f.bytes), re);
  await win.waitFor({ state: 'detached' });
  await pick(d, 'File', 'Download', 'Word document (.docx)');
  await win.getByRole('radio', { name: /A clean copy/ }).check();
  f = await got(d, () => win.getByRole('button', { name: 'Download', exact: true }).click());
  assert.doesNotMatch(inWord(f.bytes), /too hard|Marta|goed|<w:ins |<w:del /, 'a clean copy');
  say('the download keeps comments and suggestions, or leaves them all out');
  // A learner who can only read gets a clean copy, with no question; one who can comment may keep them.
  for (const role of ['view', 'comment']) {
    await d.evaluate(([id, role]) => {
      const fs = JSON.parse(localStorage.getItem('mockfs')), who = Object.keys(fs).find((k) => /^users\/[^/]+$/.test(k) && fs[k].role === 'learner').split('/')[1];
      Object.assign(fs['sharedDocs/' + id], { members: { [who]: { role, name: 'Learner', kind: 'learner' } }, memberIds: [who] });
      localStorage.setItem('mockfs', JSON.stringify(fs)); localStorage.setItem('testlearner', who);
    }, [id, role]);
    const l = watch(await ctx.newPage());
    await l.addInitScript(() => sessionStorage.setItem('mockuid', localStorage.getItem('testlearner')));
    await l.goto(`${base}/doc/${id}`); await l.waitForFunction(() => /Before you read/.test(document.querySelector('.ProseMirror')?.innerText ?? ''), null, { timeout: 120000 });
    await l.waitForTimeout(800); await shot('learner-' + role, l);
    assert.equal(await l.getByRole('menuitem', { name: 'Tools', exact: true }).count() && await (async () => { await l.getByRole('menuitem', { name: 'Tools', exact: true }).click(); const n = await l.getByRole('menuitem', { name: 'Compare documents…' }).count(); await l.keyboard.press('Escape'); return n; })(), 0, 'Compare is for teachers');
    const own = l.getByRole('dialog', { name: 'Download' });
    if (role === 'view') f = await got(l, () => pick(l, 'File', 'Download', 'Word document (.docx)'));
    else {
      await pick(l, 'File', 'Download', 'Word document (.docx)'); await own.waitFor();
      assert.ok(await own.getByRole('radio', { name: /A clean copy/ }).isChecked(), 'a learner starts with a clean copy');
      f = await got(l, () => own.getByRole('button', { name: 'Download', exact: true }).click());
    }
    assert.doesNotMatch(inWord(f.bytes), /too hard|Marta|goed|<w:ins |<w:del /, role + ': clean');
    if (role === 'view') { await pick(l, 'File', 'Download', 'With a password…'); await own.waitFor(); assert.equal(await own.getByRole('radio', { name: /Keep them/ }).count(), 0, 'nothing to keep is offered'); }
    await l.close();
  }
  say('a learner who can only read gets a clean copy');

  // 3. A password on a Word file and on a PDF: typed twice, never kept, and the file is locked.
  await pick(d, 'File', 'Download', 'With a password…');
  await win.getByLabel('Password', { exact: true }).fill('river 7 Ünal'); await win.getByLabel('The same again').fill('river 8');
  await win.getByRole('button', { name: 'Download', exact: true }).click();
  await win.getByRole('alert').filter({ hasText: 'aren’t the same' }).waitFor(); await shot('download-password');
  await win.getByLabel('The same again').fill('river 7 Ünal');
  f = await got(d, () => win.getByRole('button', { name: 'Download', exact: true }).click());
  assert.equal(f.bytes.subarray(0, 8).toString('hex'), 'd0cf11e0a1b11ae1', 'a locked Word file');
  assert.ok(!f.bytes.includes('Before you read'));
  w = await choose('Locked by us.docx', f.bytes);
  await w.getByLabel('This file has a password').fill('river 7 Ünal'); await w.getByRole('button', { name: 'Open the file' }).click();
  await until(async () => await w.getByRole('button', { name: 'Make a Collab document' }).isEnabled(), 'our own locked file opens');
  await d.goto(`${base}/doc/${id}`); await ready(d);
  await until(() => d.evaluate(() => document.querySelector('.ProseMirror').innerText.includes('Before you read')), 'the document again');
  await pick(d, 'File', 'Download', 'With a password…');
  await win.getByRole('radio', { name: 'PDF' }).check();
  assert.ok(await win.getByRole('radio', { name: /Keep them/ }).isDisabled(), 'a PDF is always clean');
  await win.getByLabel('Password', { exact: true }).fill('river 7 Ünal'); await win.getByLabel('The same again').fill('river 7 Ünal');
  f = await got(d, () => win.getByRole('button', { name: 'Download', exact: true }).click());
  assert.match(f.name, /\.pdf$/); assert.ok(f.bytes.includes('/Encrypt') && f.bytes.includes('/AESV3'), 'a locked PDF');
  if (shots) writeFileSync(`${shots}/locked.pdf`, f.bytes);
  assert.ok(!(await d.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes('river 7'), 'the password isn’t kept');
  say('a Word file and a PDF can have a password');

  // 4. Comparing: with an earlier version, and with another document. A new document has the differences.
  const words = () => d.evaluate(() => document.querySelector('.ProseMirror').innerText), cmp = d.getByRole('dialog', { name: 'Compare documents' });
  const put = (html) => d.evaluate((h) => document.querySelector('.ProseMirror').editor.commands.setContent(h), html);
  const make = async (title, html) => {
    await d.goto(base + '/archive'); await d.locator('text=+ New').first().click({ timeout: 120000 });
    await d.click('[role=menuitem]:has-text("Collab document")'); await d.waitForURL(/\/doc\//); await ready(d); await put(html);
    const name = d.getByRole('textbox', { name: /title|name/i }).first(); await name.fill(title); await name.press('Enter'); await d.waitForTimeout(1500);
    return d.url().match(/\/doc\/([^/?#]+)/)[1];
  };
  const oldId = await make('Market plan, May', '<h1>Market day</h1><p>We goed to the market on Monday.</p><p>This paragraph goes.</p><ul><li><p>Apples</p></li><li><p>Pears</p></li></ul>');
  const before = await words();
  const newId = await make('Market plan, June', '<h1>Market day</h1><p>We went to the market on Friday.</p><ul><li><p>Apples</p></li><li><p>Plums and figs</p></li><li><p>Bread</p></li></ul><p>A new end.</p>');
  const now = await words();
  await pick(d, 'Tools', 'Compare documents…'); await cmp.waitFor();
  await cmp.getByRole('radio', { name: /Market plan, May/ }).waitFor(); await shot('compare');
  await cmp.getByRole('searchbox').fill('may'); await cmp.getByRole('radio', { name: /Market plan, May/ }).check();
  await cmp.getByRole('button', { name: 'Compare', exact: true }).click();
  await cmp.getByRole('button', { name: 'Open it' }).waitFor(); await shot('compare-done');
  assert.match(await cmp.innerText(), /\d+ additions/);
  await cmp.getByRole('button', { name: 'Open it' }).click();
  await d.waitForURL((u) => !u.pathname.includes(newId)); await ready(d);
  await until(async () => /goed/.test(await words()) && /went/.test(await words()), 'both words are there'); await d.waitForTimeout(800); await shot('compared');
  const bothId = d.url().match(/\/doc\/([^/?#]+)/)[1];
  await pick(d, 'Tools', 'Review suggestions', /^Accept all/); // every change taken: the newer one
  await until(async () => (await words()) === now || [await words(), now], 'accepted, it is the newer document');
  await pick(d, 'Edit', 'Undo');
  await until(async () => /goed/.test(await words()), 'one undo brings them back');
  await pick(d, 'Tools', 'Review suggestions', /^Reject all/);
  await until(async () => (await words()) === before || [await words(), before], 'rejected, it is the older one');
  for (const [i, was] of [[oldId, before], [newId, now]]) { await d.goto(`${base}/doc/${i}`); await ready(d); await until(async () => (await words()) === was || await words(), 'the documents compared are as they were'); }
  assert.ok(bothId !== oldId && bothId !== newId);
  // An earlier version of the same document.
  await pick(d, 'File', 'Version history…');
  await d.getByRole('button', { name: 'Save version' }).click();
  const naming = d.getByRole('dialog').filter({ hasText: 'Name the current version' });
  await naming.getByRole('textbox').fill('First draft'); await naming.getByRole('button', { name: 'Save version' }).click();
  await d.locator('.dh-pick', { hasText: 'First draft' }).waitFor();
  await d.getByRole('button', { name: 'Close version history' }).click();
  await put('<h1>Market day</h1><p>We went to the sea on Friday.</p>'); await d.waitForTimeout(600);
  await pick(d, 'Tools', 'Compare documents…');
  await cmp.getByRole('tab', { name: 'An earlier version' }).click();
  await cmp.getByRole('radio', { name: /First draft/ }).check(); await shot('compare-version');
  await cmp.getByRole('button', { name: 'Compare', exact: true }).click(); await cmp.getByRole('button', { name: 'Open it' }).click();
  await d.waitForURL((u) => !u.pathname.includes(newId)); await ready(d);
  await until(async () => /A new end/.test(await words()) && /sea/.test(await words()), 'the version and the document');
  say('two documents, or a version, are compared in a new one');

  // 5. Small and dark, the windows fit.
  await d.emulateMedia({ colorScheme: 'dark' }); await d.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await d.setViewportSize({ width: 390, height: 780 }); await d.waitForTimeout(500);
  await d.keyboard.press('Escape'); await shot('phone');
  const fits = () => d.evaluate(() => { const b = document.querySelector('.wf-win').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth; });
  // A document opens to be read on a phone: Edit brings the menus that change or check it, Tools among them.
  await d.getByRole('button', { name: 'Edit', exact: true }).click(); await d.getByRole('button', { name: 'Done', exact: true }).waitFor();
  await pick(d, 'Tools', 'Compare documents…'); await cmp.waitFor(); await shot('compare-phone-dark'); assert.ok(await fits(), 'Compare fits a phone');
  await cmp.getByRole('button', { name: 'Close' }).first().click();
  await pick(d, 'File', 'Download', 'With a password…'); await win.waitFor(); await shot('download-phone-dark'); assert.ok(await fits(), 'Download fits a phone');
  say('the windows fit a phone, in the dark');
  assert.deepEqual(errors, []);
  console.log('PASS');
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid); } catch { /* gone */ }
}
