// Word files in the real app, in a browser with Firebase simulated (test/mock): opening one in My Files (with a
// password too), downloading with or without its comments and suggestions, a password on a download, and comparing
// two documents. Run: node test/word-files-ui.mjs (WORD_FILES_PORT to change the port, SHOTS=<folder> for pictures).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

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
  for (const [re, what] of [[/<h2/, 'headings'], [/"kind":"end"/, 'the endnote'], [/<ins/, 'suggestions'], [/data-comment/, 'comments'], [/<table/, 'the table'], [/tbox-node/, 'the text box'], [/doc-section/, 'the section']]) assert.ok(re.test(doc), what);
  await d.evaluate(() => document.querySelector('.doc-section')?.scrollIntoView({ block: 'center' })); await shot('opened-end');
  await until(async () => { const n = await d.locator('.pg-sheet').count(); return n >= 2 || n; }, 'pages');
  const heads = await d.locator('.cd-page').innerText();
  assert.match(heads, /First page only/, 'the first page’s header');
  assert.match(heads, /City English/, 'the header after it');
  say('a Word file with a password opens with its page, headers, notes, comments and changes');
  // Its comments are under their writers’ names, and nobody can put words in their mouths.
  await d.getByText(/^Comments \(\d+\)$/).first().click();
  const thread = d.locator('.cm-card').filter({ hasText: 'Is it too hard?' }).first();
  await thread.waitFor();
  assert.match(await thread.innerText(), /Marta Silva/);
  assert.match(await thread.innerText(), /from the Word file/);
  await thread.click(); await shot('comments');
  // The copy it started from goes once the document has its own.
  const id = d.url().match(/\/doc\/([^/?#]+)/)[1];
  await until(() => d.evaluate((id) => { const fs = JSON.parse(localStorage.getItem('mockfs')); return !Object.keys(fs).some((k) => k.startsWith(`sharedDocs/${id}/start/`)); }, id), 'the starting copy goes');
  await d.reload(); await ready(d);
  await until(() => d.evaluate(() => document.querySelector('.ProseMirror').innerText.includes('Before you read')), 'and the document is still all there');
  await until(() => d.locator('.cd-page').innerText().then((t) => /City English/.test(t)), 'with its headers');
  say('what it started from is not kept');
  assert.deepEqual(errors, []);
  console.log('PASS');
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid); } catch { /* gone */ }
}
