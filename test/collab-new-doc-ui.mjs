// How a Collab document starts, in a real browser with Firebase simulated (test/mock): a new one at 10.5 pt with
// nothing on its page (its name is in the bar), an older one still at 12 pt with the same pages, a copy of an older
// one, a document in a lesson, two people opening a new one at once, renaming on a computer and on a phone, and the
// same size and page breaks in Print and the Word file, without the name.
// Run: node test/collab-new-doc-ui.mjs (COLLAB_NEW_PORT to change the port).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';

const port = process.env.COLLAB_NEW_PORT || '5351', base = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
const until = async (f, what) => { let got; for (let i = 0; i < 100; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };
const menuPick = async (page, top, ...path) => {
  await page.getByRole('menuitem', { name: top, exact: true }).click();
  for (const [i, name] of path.entries()) {
    const menu = page.locator('.document-menu-popup').last();
    if (i < path.length - 1) { await menu.getByRole('menuitem', { name, exact: true }).click(); await page.locator('.document-submenu').nth(i).waitFor(); }
    else await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemradio', { name, exact: true })).click();
  }
};
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const errors = [];
  const watch = (p) => { p.setDefaultTimeout(30000); p.setDefaultNavigationTimeout(180000); p.on('pageerror', (e) => errors.push(e.message)); return p; };
  const d = watch(await ctx.newPage());
  await d.goto(base + '/dev.html?seed&as=teacher');
  await d.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  await d.waitForTimeout(500);
  const ready = (p) => p.waitForFunction(() => document.querySelector('.ProseMirror')?.editor, null, { timeout: 120000 });
  const make = async () => {
    await d.goto(base + '/archive').catch(() => d.goto(base + '/archive'));
    await d.locator('text=+ New').first().click({ timeout: 120000 });
    await d.click('[role=menuitem]:has-text("Collab document")');
    await d.waitForURL(/\/doc\//);
    await ready(d);
    return d.url().match(/\/doc\/([^/?#]+)/)[1];
  };
  await make();
  await d.waitForLoadState('networkidle').catch(() => {}); // the dev server prepares packages and reloads once
  // A file as it was before documents had a size of their own.
  const older = (p, id) => p.evaluate((id) => { const fs = JSON.parse(localStorage.getItem('mockfs')); delete fs['sharedDocs/' + id].textSize; localStorage.setItem('mockfs', JSON.stringify(fs)); }, id);
  const bar = (p = d) => p.getByRole('toolbar', { name: 'Formatting', exact: true });
  const size = (p = d) => bar(p).getByRole('textbox', { name: 'Font size', exact: true }).inputValue();
  const write = (p = d) => p.evaluate(() => {
    const L = 'Markets are places where people meet as well as shop. In many towns the weekly market is the busiest day of all. ', t = (text) => [{ type: 'text', text }];
    const cell = (text) => ({ type: 'tableCell', content: [{ type: 'paragraph', content: t(text) }] });
    document.querySelector('.ProseMirror').editor.commands.setContent({ type: 'doc', content: Array.from({ length: 50 }, (_, i) => i % 7 === 3 ? { type: 'heading', attrs: { level: 1 + (i % 3) }, content: t('Heading ' + i) } : i % 11 === 5 ? { type: 'bulletList', content: [1, 2, 3].map((n) => ({ type: 'listItem', content: [{ type: 'paragraph', content: t('Point ' + n) }] })) } : { type: 'paragraph', content: t(`P${i} ` + L.repeat(2 + (i % 4))) }).concat({ type: 'table', content: [1, 2].map(() => ({ type: 'tableRow', content: [cell('One'), cell('Two')] })) }) });
  });
  const pages = (p = d) => p.locator('.pg-sheet').count();
  const textPx = (p = d) => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.ProseMirror p')).fontSize));

  // 1. A new document: 10.5 pt, the cursor in it, and nothing on the page.
  const id = await make();
  await until(async () => (await size()) === '10.5', 'the size box says 10.5');
  assert.equal(await textPx(), 14, 'and the words are 10.5 pt, pageless too');
  await until(() => d.evaluate(() => document.activeElement === document.querySelector('.ProseMirror')), 'the cursor is in the text');
  assert.equal(await d.locator('.cd-page .dp-h1, .cd-page textarea, .cd-page h1').count(), 0, 'no title on the page');
  const name = await d.locator('main h1').textContent();
  assert.ok(name.startsWith('Untitled document'), 'screen readers have the page’s name: ' + name);
  assert.equal(await d.locator('main h1').evaluate((e) => e.offsetWidth), 1, 'which isn’t seen');
  await d.keyboard.type('First words');
  assert.equal(await d.locator('.ProseMirror').innerText(), 'First words');
  await menuPick(d, 'View', 'Page layout', 'Pages');
  await d.locator('.pg-paper').waitFor();
  assert.equal(await textPx(), 14, '10.5 pt on pages');
  const gap = await d.evaluate(() => { const p = document.querySelector('.pg-sheet').getBoundingClientRect(), t = document.querySelector('.ProseMirror > *').getBoundingClientRect(); return (t.top - p.top) / (p.width / 794); });
  assert.ok(Math.abs(gap - 96) < 1.5, 'the text starts at the top margin: ' + gap);
  // Its size steps to whole points, and Page setup has it.
  await d.keyboard.press('ControlOrMeta+a');
  await bar().getByRole('button', { name: 'Increase font size', exact: true }).click();
  await until(async () => (await size()) === '11', 'a step up is 11');
  await d.keyboard.press('ControlOrMeta+z');
  await until(async () => (await size()) === '10.5', 'undone');
  await bar().getByRole('button', { name: 'Decrease font size', exact: true }).click();
  await until(async () => (await size()) === '10', 'a step down is 10');
  await d.keyboard.press('ControlOrMeta+z');
  await menuPick(d, 'File', 'Page setup…');
  const setup = d.getByRole('dialog', { name: 'Page setup' });
  await setup.getByText('Text, header and footer').click();
  assert.match(await setup.innerText(), /10\.5 pt/, 'Page setup says 10.5');
  await d.keyboard.press('Escape');
  await d.reload(); await ready(d);
  await until(async () => (await size()) === '10.5', 'it is kept in the document');

  // 2. On screen, in print and in Word: the same size, the same breaks, no name.
  await write(); await d.waitForTimeout(1200);
  const printed = async () => {
    await d.evaluate(() => { window.__p = ''; window.__was = window.open; window.open = () => ({ document: { write: (s) => { window.__p += s; }, close() {} } }); });
    await menuPick(d, 'File', 'Print');
    await d.waitForFunction(() => window.__p.includes('</html>'));
    return d.evaluate(async () => {
      window.open = window.__was;
      const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:-9999px;width:602px;height:900px'; document.body.append(f);
      f.contentDocument.write(window.__p.replace(/<script[\s\S]*?<\/script>/g, '')); f.contentDocument.close(); await new Promise((r) => setTimeout(r, 600));
      const blocks = (root) => [...root.children].filter((e) => !/STYLE|SCRIPT/.test(e.tagName)), own = (els) => els.map((e) => [e.textContent.slice(0, 9), e.offsetHeight, Math.round(parseFloat(e.ownerDocument.defaultView.getComputedStyle(e).marginTop)), Math.round(parseFloat(e.ownerDocument.defaultView.getComputedStyle(e).marginBottom))]);
      const out = { print: own(blocks(f.contentDocument.body)), html: f.contentDocument.body.textContent }; f.remove();
      out.screen = own([...document.querySelectorAll('.pg-text .ProseMirror > *')].filter((e) => e.offsetHeight));
      return out;
    });
  };
  const same = await printed();
  const screen = same.screen.filter((x) => /^P\d|^Head|^Point|^One/.test(x[0])), print = same.print.filter((x) => /^P\d|^Head|^Point|^One/.test(x[0]));
  assert.equal(screen.length, print.length);
  // A block a page starts with, or one a page break divides, has the room of the break added on screen.
  let broken = 0;
  screen.forEach((x, i) => {
    const y = print[i], extra = [x[1] - y[1], x[2] - y[2]].filter((n) => n > 60).length;
    if (extra) { broken++; return; }
    if (/^One/.test(x[0])) return void assert.ok(Math.abs(x[1] - y[1]) <= 2, 'the table is as tall: ' + x + ' / ' + y);
    assert.deepEqual(x, y, 'the same height and space on screen and in print');
  });
  assert.ok(broken < await pages(), 'only at page breaks: ' + broken);
  assert.ok(!same.html.includes('Untitled'), 'the name isn’t printed');
  const [docx] = await Promise.all([d.waitForEvent('download'), menuPick(d, 'File', 'Download', 'Word document (.docx)')]);
  const zip = unzipSync(new Uint8Array(readFileSync(await docx.path()))), xml = strFromU8(zip['word/document.xml']);
  assert.ok(!xml.includes('Untitled'), 'nor in the Word file');
  assert.match(xml, /<w:sz w:val="21"\/>/, 'which is 10.5 pt');
  const nowPages = await pages();
  // Chosen by hand, 12 pt takes this many pages.
  await menuPick(d, 'File', 'Page setup…'); await setup.getByText('Text, header and footer').click();
  await setup.getByLabel('Default font size', { exact: true }).click();
  await d.getByRole('option', { name: '12 pt', exact: true }).click();
  await setup.getByRole('button', { name: 'Apply page setup', exact: true }).click();
  await until(async () => (await size()) === '12', '12 chosen'); await d.waitForTimeout(1500);
  const at12 = await pages();

  // 3. The same words in an older document, which has no size saved: 12 pt, and as many pages as 12 pt always took.
  const old = await make(); await older(d, old);
  await d.evaluate((id) => { const db = JSON.parse(localStorage.getItem('mockrtdb')); const key = JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id].docKey; const drop = (o) => { for (const k of Object.keys(o ?? {})) if (k === key) delete o[k]; else if (o[k] && typeof o[k] === 'object') drop(o[k]); }; drop(db); localStorage.setItem('mockrtdb', JSON.stringify(db)); }, old);
  await d.reload(); await ready(d);
  await d.waitForTimeout(1000);
  assert.equal(await size(), '12', 'an older document stays at 12');
  await write(); await menuPick(d, 'View', 'Page layout', 'Pages'); await d.waitForTimeout(1500);
  assert.equal(await textPx(), 16);
  const oldPages = await pages();
  assert.equal(oldPages, at12, 'the pages 12 pt takes');
  assert.ok(oldPages > nowPages, `12 pt takes more pages than 10.5: ${oldPages}, ${nowPages}`);
  await d.reload(); await ready(d); await d.waitForTimeout(2500);
  assert.equal(await size(), '12', 'and after opening again');
  assert.equal(await pages(), oldPages);
  await menuPick(d, 'File', 'Page setup…'); await setup.getByText('Text, header and footer').click();
  assert.match(await setup.innerText(), /12 pt/); await d.keyboard.press('Escape');

  // 4. A copy of an older document is a new file with older words: it stays at 12.
  await d.evaluate((id) => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs['sharedDocs/' + id].textSize = 10.5; localStorage.setItem('mockfs', JSON.stringify(fs)); }, old);
  await d.reload(); await ready(d); await d.waitForTimeout(2500);
  assert.equal(await size(), '12', 'a copy keeps the size its words had');
  assert.equal(await pages(), oldPages);

  // 5. A document in a lesson, opened in its own tab: new ones say so in their address, older ones don't.
  for (const [q, want] of [['&s=10.5', '10.5'], ['', '12']]) {
    await d.goto(`${base}/doc/k/lesson-${want.replace('.', '')}?kind=doc&t=Our%20story&m=edit${q}`); await ready(d);
    await until(async () => (await size()) === want, 'a lesson’s document ' + (q ? 'made now' : 'from before'));
  }
  const attrs = await d.evaluate(async () => (await import('/src/editor/CollabNode.tsx')).newCollab().attrs);
  assert.equal(attrs.textSize, 10.5, 'a document added to a lesson starts at 10.5');
  // The rule itself.
  const rule = await d.evaluate(async () => { const { firstLayout: f } = await import('/src/collab/documentLayout.ts'); return [f(10.5, true, null), f(undefined, true, null), f(10.5, false, null), f(10.5, true, { pt: 12, font: 'Arial' }), f(10.5, true, { pt: 14 }), f(10.5, true, { pt: 12, sized: true }), f(undefined, true, { pt: 14 })]; });
  assert.deepEqual(rule, [{ pt: 10.5, sized: true }, null, null, { font: 'Arial', pt: 10.5, sized: true }, { pt: 14, sized: true }, { pt: 12, sized: true }, { pt: 14 }]);

  // 6. Two people open a new one at the same moment.
  const both = await make();
  await d.goto(base + '/archive');
  await d.evaluate((id) => { const db = JSON.parse(localStorage.getItem('mockrtdb')); const key = JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id].docKey; const drop = (o) => { for (const k of Object.keys(o ?? {})) if (k === key) delete o[k]; else if (o[k] && typeof o[k] === 'object') drop(o[k]); }; drop(db); localStorage.setItem('mockrtdb', JSON.stringify(db)); }, both);
  const [e] = await Promise.all([ctx.waitForEvent('page'), d.evaluate(() => void window.open(location.href, '_blank'))]); watch(e);
  await e.waitForLoadState();
  await Promise.all([d.goto(`${base}/doc/${both}`), e.goto(`${base}/doc/${both}`)]);
  await Promise.all([ready(d), ready(e)]);
  await until(async () => (await size(d)) === '10.5' && (await size(e)) === '10.5', 'both see 10.5');
  await e.close();

  // 7. Its name is changed in the bar, on a computer and on a phone.
  for (const [w, to] of [[1440, 'Market day'], [390, 'Market day in spring']]) {
    await d.setViewportSize({ width: w, height: 844 });
    await d.reload(); await ready(d);
    const box = d.getByRole('textbox', { name: 'Title', exact: true });
    if (w === 390) await d.getByRole('button', { name: 'Done', exact: true }).click(); // an empty one opens to be written in, and its name is in the bar after Done
    assert.equal(await box.count(), 1, 'one place for the name at ' + w);
    await box.fill(to); await box.press('Enter');
    await until(async () => (await d.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id].title, both)) === to, 'renamed at ' + w);
    assert.equal(await d.locator('main h1').textContent(), to);
  }
  assert.deepEqual(errors, []);
  console.log('Collab: a new document starts at 10.5 pt with nothing on its page; older ones are as they were.');
} finally {
  await browser?.close().catch(() => {});
  try { process.kill(-server.pid); } catch { /* already gone */ }
}
