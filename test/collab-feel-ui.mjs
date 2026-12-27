// How a Collab document feels to work in, in a real browser with Firebase simulated (test/mock): the cursor stays in
// sight, each tab keeps its place, what takes time says so, what fails says so, and what is deleted can come back.
// Run: node test/collab-feel-ui.mjs (COLLAB_FEEL_PORT for the port, BASE_URL to use a server that is running).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const port = process.env.COLLAB_FEEL_PORT || '5377', base = process.env.BASE_URL || 'http://127.0.0.1:' + port;
const server = process.env.BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
let browser;
const until = async (f, want, what) => { let got; for (let i = 0; i < 100; i++) { got = await f(); if (JSON.stringify(got) === JSON.stringify(want)) return; await new Promise((r) => setTimeout(r, 100)); } assert.deepEqual(got, want, what); };
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }), errors = [];
  await ctx.addInitScript(() => { window.print = () => { window.__printed = true; }; });
  const watch = (p) => { p.setDefaultTimeout(30000); p.setDefaultNavigationTimeout(180000); p.on('pageerror', (e) => errors.push(e.message)); return p; };
  const t = watch(await ctx.newPage());
  await t.goto(base + '/dev.html?seed&as=teacher&colleagues');
  await t.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });

  const T = (text) => ({ type: 'text', text }), P = (text) => ({ type: 'paragraph', content: text ? [T(text)] : [] });
  const ed = (p, f, arg) => p.evaluate(`(${f})(document.querySelector('.cd-host .ProseMirror').editor, ${JSON.stringify(arg ?? null)})`);
  const ready = async (p) => { await p.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor, null, { timeout: 120000 }); await p.waitForTimeout(700); };
  const open = async (p, id) => { await p.goto(`${base}/doc/${id}`); await ready(p); };
  const put = async (p, ...content) => { await ed(p, (e, c) => { e.commands.setContent({ type: 'doc', content: c }); }, content); await p.waitForTimeout(400); };
  const pick = async (p, top, ...path) => {
    await p.locator('.dp-bar, .dp').first().getByRole('menuitem', { name: top, exact: true }).click();
    for (const [i, name] of path.entries()) {
      const menu = p.locator('.document-menu-popup').last();
      await menu.getByRole('menuitem', { name, exact: true }).or(menu.getByRole('menuitemradio', { name, exact: true })).or(menu.getByRole('menuitemcheckbox', { name, exact: true })).first().click();
      if (i < path.length - 1) await p.locator('.document-submenu').nth(i).waitFor();
    }
    await p.waitForTimeout(250);
  };
  const fresh = async (title, ...content) => { const id = await t.evaluate(async (title) => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', title), title); await open(t, id); if (content.length) await put(t, ...content); return id; };
  const share = (id, uid, role, name) => t.evaluate(async ([id, uid, role, name]) => { const f = await import('/test/mock/firestore.ts'), r = f.doc({}, 'sharedDocs', id), d = (await f.getDoc(r)).data(), members = { ...d.members, [uid]: { role, name, kind: 'teacher' } }; await f.updateDoc(r, { members, memberIds: Object.keys(members) }); }, [id, uid, role, name]);
  const as = async (uid) => { const p = watch(await ctx.newPage()); await p.goto(base + '/404.html').catch(() => {}); await p.evaluate((u) => { const a = JSON.parse(localStorage.mockauth), d = JSON.parse(localStorage.mockfs)['users/' + u]; if (!a[u]) { a[u] = { uid: u, email: d.email, displayName: d.displayName }; localStorage.mockauth = JSON.stringify(a); } sessionStorage.setItem('mockuid', u); }, uid); return p; };

  const PX = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="190"><rect width="300" height="190" fill="#7aa"/></svg>').toString('base64');
  const long = (n) => Array.from({ length: n }, (_, i) => [{ type: 'heading', attrs: { level: 2 }, content: [T(`Part ${i + 1}`)] }, ...[0, 1, 2, 3].map((k) => P(`${i + 1}.${k} ` + 'The learners read the text, then they talk about it in pairs. '.repeat(5))), ...(i % 2 ? [] : [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src: PX, size: 'm' } }] }])]).flat();
  const text = (p = t) => ed(p, (e) => { const out = []; e.state.doc.forEach((n) => { let s = ''; n.descendants((c) => { if (c.isText) s += c.text; else if (c.isInline) s += `<${c.type.name}>`; }); out.push(s); }); return out; });
  const at = (words, end = true) => ed(t, (e, [w, end]) => { let pos = -1; e.state.doc.descendants((n, p) => { if (pos < 0 && n.isText && n.text.startsWith(w)) pos = p + (end ? n.text.length : 0); }); e.view.focus(); e.commands.setTextSelection(pos); }, [words, end]);
  const caret = () => ed(t, (e) => Math.round(e.view.coordsAtPos(e.state.selection.head).top)), bar = () => t.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.cd-host')).getPropertyValue('--cd-bar-bottom')));
  const down = () => t.evaluate(() => { let e = document.querySelector('.cd-host'); while (e && !/auto|scroll/.test(getComputedStyle(e).overflowY)) e = e.parentElement; return Math.round((e ?? document.documentElement).scrollTop); });
  const jobs = async () => (await t.locator('.fj li').allInnerTexts()).map((x) => x.replace(/\n+/g, ' | '));
  const paste = (p, ...files) => p.evaluate(async (files) => { const d = new DataTransfer(); for (const [name, big] of files) { if (big === null) { d.items.add(new File(['not a picture'], name, { type: 'image/heic' })); continue; } const c = document.createElement('canvas'); c.width = c.height = big; c.getContext('2d').fillRect(0, 0, 9, 9); d.items.add(new File([await new Promise((r) => c.toBlob(r))], name, { type: 'image/png' })); } document.querySelector('.cd-host .ProseMirror').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, files);
  // Reading a picture takes this long, as a large one from a phone does.
  const slowPictures = (ms) => t.evaluate((ms) => { const real = window.__bitmap ??= window.createImageBitmap; window.createImageBitmap = async (...a) => { await new Promise((r) => setTimeout(r, ms)); return real(...a); }; }, ms);
  const faults = (key, ...f) => t.evaluate(([key, f]) => sessionStorage.setItem(key, JSON.stringify(f)), [key, f]);
  const tab = (name) => t.locator('.dn-tab-btn', { hasText: name });

  let bad = 0;
  const cases = {
    'the line being written is never under the bar': async () => {
      await fresh('Caret', ...long(12));
      await at('9.1'); await t.keyboard.press('Control+Home'); await at('9.1'); await t.keyboard.press('ArrowUp');
      const seen = [], top = await bar();
      for (let i = 0; i < 60; i++) { await t.keyboard.press('ArrowUp'); if (i % 4 === 0) { let y = await caret(); for (let n = 0; n < 10 && y < top; n++) { await t.waitForTimeout(40); y = await caret(); } seen.push(y); } }
      assert.ok(top > 60, 'there is a bar over the page');
      assert.ok(Math.min(...seen) >= top, `going up, the cursor stays below the bar (${top}): ${seen}`);
      // Undo of a change that is out of sight goes to it, in full view.
      await at('2.1'); await t.keyboard.type(' Changed'); await t.waitForTimeout(700); await ed(t, (e) => { e.commands.setTextSelection(e.state.doc.content.size - 2); e.commands.scrollIntoView(); }); await t.waitForTimeout(200);
      await t.keyboard.press('Control+z'); await t.waitForTimeout(500);
      assert.equal((await text()).some((x) => x.includes('Changed')), false, 'undone');
    },
    'a new tab is ready to write in, and each tab keeps its place and its Undo': async () => {
      await fresh('Tabs', ...long(14));
      await at('11.2'); await t.keyboard.type(' First tab words'); await ed(t, (e) => e.commands.scrollIntoView()); await t.waitForTimeout(700);
      const place = await down(), y = await caret(); assert.ok(place > 500, 'well down the page');
      await t.getByRole('button', { name: 'Add a tab' }).click(); await t.waitForTimeout(700);
      await t.keyboard.type('New words here');
      assert.deepEqual(await text(), ['New words here'], 'typing at once goes into the new tab, spaces too');
      assert.equal(await t.locator('.dn-tab').count(), 2, 'and adds no other tab');
      await tab('Tab 1').click(); await t.waitForTimeout(1400);
      assert.ok(Math.abs(await down() - place) < 4, `back where it was: ${place}, now ${await down()}`);
      assert.ok(Math.abs(await caret() - y) < 4);
      await t.keyboard.type('!'); assert.ok((await text()).some((x) => x.endsWith('First tab words!')), 'the cursor is where it was, and typing goes on');
      await t.keyboard.press('Control+z'); await t.keyboard.press('Control+z'); await t.waitForTimeout(300);
      assert.equal((await text()).some((x) => x.includes('First tab words')), false, 'Undo still takes back what was written before the other tab was opened');
      await tab('Tab 2').click(); await t.waitForTimeout(900);
      await t.keyboard.press('Control+z'); await t.waitForTimeout(300); assert.deepEqual(await text(), [''], 'and in the other tab, what was written there');
      await t.keyboard.press('Control+y'); await t.waitForTimeout(300); assert.deepEqual(await text(), ['New words here']);
    },
    'what is being read stays where it is: somebody else writes further up, and the page is zoomed': async () => {
      const id = await fresh('Together', ...long(12)); await share(id, 't-lena', 'edit', 'Lena Park');
      const l = await as('t-lena'); await open(l, id); await t.bringToFront(); await pick(t, 'View', 'Page layout', 'Pages'); await t.waitForTimeout(900);
      await at('8.1'); await ed(t, (e) => e.commands.scrollIntoView()); await t.waitForTimeout(500);
      const y = await caret();
      for (let i = 0; i < 8; i++) { await ed(l, (e) => { let p = -1; e.state.doc.descendants((n, q) => { if (p < 0 && n.isText && n.text.startsWith('2.1')) p = q + n.text.length; }); e.chain().insertContentAt(p, ' More words from Lena, to make this paragraph longer than it was before.'.repeat(4)).run(); }); await t.waitForTimeout(250); }
      assert.ok(Math.abs(await caret() - y) < 6, `the line being written stays: ${y}, now ${await caret()}`);
      await t.keyboard.type('mine'); assert.ok((await text()).some((x) => x.endsWith('mine')));
      const first = () => t.evaluate(() => { const top = parseFloat(getComputedStyle(document.querySelector('.cd-host')).getPropertyValue('--cd-bar-bottom')) + 40; return [...document.querySelectorAll('.cd-host .ProseMirror > *')].find((b) => b.getBoundingClientRect().bottom > top)?.textContent.slice(0, 5); }), was = await first();
      for (const way of ['out', 'out', 'out', 'in', 'in']) { await t.getByRole('button', { name: 'Zoom ' + way }).click(); await t.waitForTimeout(250); assert.equal(await first(), was, 'zoom ' + way + ': the same lines are at the top'); }
      await l.close();
    },
    'renaming a tab: Enter goes on writing, Escape keeps the old name': async () => {
      await fresh('Names', P('Words.'));
      await tab('Tab 1').dblclick(); await t.getByLabel('Tab name').fill('Answers'); await t.keyboard.press('Enter'); await t.keyboard.type('X');
      assert.deepEqual(await t.locator('.dn-tab-btn').allInnerTexts(), ['Answers']); assert.match((await text())[0], /X/, 'writing goes on in the text');
      await tab('Answers').dblclick(); await t.getByLabel('Tab name').fill('Other'); await t.keyboard.press('Escape'); await t.waitForTimeout(200);
      assert.deepEqual(await t.locator('.dn-tab-btn').allInnerTexts(), ['Answers']);
    },
    'a deleted tab goes at once and Undo brings it back': async () => {
      const id = await fresh('Deleting', P('Tab one words.'));
      await t.getByRole('button', { name: 'Add a tab' }).click(); await t.waitForTimeout(700); await t.keyboard.type('These words are in the second tab, and there are enough of them to keep.'); await t.waitForTimeout(600);
      await t.getByRole('button', { name: 'More for Tab 2' }).click(); await t.getByRole('menuitem', { name: 'Delete' }).click(); await t.waitForTimeout(700);
      assert.equal(await t.getByRole('dialog').count(), 0, 'nothing to answer first');
      assert.deepEqual(await t.locator('.dn-tab-btn').allInnerTexts(), ['Tab 1']); assert.deepEqual(await text(), ['Tab one words.']);
      await t.locator('.undo-toast', { hasText: 'Deleted the tab “Tab 2”.' }).getByRole('button', { name: 'Undo' }).click(); await t.waitForTimeout(900);
      assert.deepEqual(await t.locator('.dn-tab-btn').allInnerTexts(), ['Tab 1', 'Tab 2']);
      assert.deepEqual(await text(), ['These words are in the second tab, and there are enough of them to keep.'], 'with its words, open again');
      await t.waitForTimeout(500); await open(t, id); assert.equal(await t.locator('.dn-tab').count(), 2, 'and it is saved');
      const kept = await t.evaluate((id) => { const key = JSON.parse(localStorage.mockfs)['sharedDocs/' + id].docKey; return Object.values(JSON.parse(localStorage.mockrtdb).collab[key].versions ?? {}).map((v) => v.name); }, id);
      assert.deepEqual(kept.filter((x) => x.startsWith('Before')), ['Before “Tab 2” was deleted'], 'the version history has it too');
    },
    'pasted pictures go where they were pasted, and writing goes on': async () => {
      await fresh('Pictures', P('One.'), P('Two.'));
      await slowPictures(900); await at('One.'); await paste(t, ['a.png', 60]);
      await t.waitForTimeout(500); assert.deepEqual(await jobs(), ['a.png | Adding…'], 'it says it is being added');
      await at('Two.'); await t.keyboard.type(' More'); await t.waitForTimeout(900); await t.keyboard.type(' words');
      assert.deepEqual(await text(), ['One.', '<picture>', 'Two. More words'], 'after “One.”, and nothing written is lost');
      await slowPictures(0); await at('Two.'); await paste(t, ['b.png', 60]); await t.waitForTimeout(500); await t.keyboard.type('After');
      assert.match((await text()).join('|'), /Two\. More words\|<picture>\|?After/, 'typing after a picture writes after it, never over it');
      await at('One.'); await paste(t, ['good.png', 60], ['phone.heic', null], ['also good.png', 60]); await t.waitForTimeout(700);
      assert.equal((await text())[1], '<picture><picture>', 'the ones that can be read go in');
      assert.ok((await jobs()).some((x) => /^!? ?\|? ?phone\.heic \| We couldn’t read this picture\. Save it as a JPG or PNG, then add it again\.$/.test(x)), String(await jobs()));
    },
    'downloads and print say what they are doing': async () => {
      await fresh('Downloads', ...long(6));
      const file = t.waitForEvent('download'); await pick(t, 'File', 'Download', 'Word document (.docx)');
      assert.match((await jobs()).join(), /Downloads\.docx/, 'it shows from the first moment'); await file;
      await t.locator('.fj li[data-state="done"]').waitFor();
      await pick(t, 'File', 'Download', 'PDF'); const said = new Set();
      for (let i = 0; i < 400 && !(await t.locator('.pdfv, .pdf-prev, [role="dialog"]').count()); i++) { (await jobs()).forEach((x) => said.add(x)); await t.waitForTimeout(60); }
      assert.ok([...said].some((x) => /Downloads\.pdf \| Page \d+ of \d+/.test(x)), 'page by page: ' + [...said]);
      assert.equal((await jobs()).some((x) => x.includes('.pdf')), false, 'and then it is on the screen, not in the list');
      await t.keyboard.press('Escape'); await t.waitForTimeout(300);
      await t.evaluate(() => { window.__open = window.open; window.open = () => null; });
      await pick(t, 'File', 'Print'); await t.getByText('Your browser stopped the page to print from opening.').waitFor();
    },
    'on the start page and in the File menu, what is done shows at once': async () => {
      await fresh('Start page', P('Words.')); await t.goto(base + '/collab'); const row = () => t.locator('.af-row, .af-card, [data-pick]').filter({ hasText: /Start page|New name/ }).first();
      await row().waitFor(); const slow = (n, code) => faults('mockfs-faults', ...['update', 'transaction'].map((op) => ({ op, path: '', count: n, delay: 1500, ...(code ? { code } : {}) })));
      await row().click({ button: 'right' }); await t.getByRole('menuitem', { name: 'Rename' }).click(); await t.getByRole('dialog').getByRole('textbox').fill('New name'); await slow(1); await t.keyboard.press('Enter'); await t.waitForTimeout(300);
      assert.match(await row().innerText(), /New name/, 'the new name is there before it is kept'); await t.waitForTimeout(1900);
      await slow(1, 'unavailable'); await row().click({ button: 'right' }); await t.getByRole('menuitem', { name: 'Delete' }).click(); await t.waitForTimeout(300);
      assert.equal(await row().count(), 0, 'gone at once'); await t.locator('.undo-toast', { hasText: 'Deleted “New name”.' }).waitFor();
      await t.getByText('We couldn’t delete “New name” just now.').waitFor(); await t.locator('.ask-scrim').getByRole('button').last().click();
      assert.equal(await row().count(), 1, 'back, because it could not be kept'); assert.equal(await t.locator('.undo-toast').count(), 0);
      await faults('mockfs-faults'); await t.waitForTimeout(300);
    },
    'sharing that isn’t saved says so, and Undo gives access back': async () => {
      const id = await fresh('Sharing', P('Words.')); await share(id, 't-lena', 'edit', 'Lena Park'); await t.waitForTimeout(300);
      await t.getByRole('button', { name: 'Share', exact: true }).click(); const role = t.getByRole('button', { name: 'What Lena Park can do', exact: true });
      const members = () => t.evaluate((id) => JSON.parse(localStorage.mockfs)['sharedDocs/' + id], id).then((d) => [d.memberIds.includes('t-lena'), d.members['t-lena']?.role]);
      const item = (name) => t.getByRole('menuitem', { name }).or(t.getByRole('menuitemradio', { name })).or(t.getByRole('option', { name })).last();
      await faults('mockfs-faults', { op: 'update', path: 'sharedDocs/' + id, count: 1, code: 'unavailable' });
      await role.click(); await item(/view/i).click(); await t.getByText('We couldn’t change what Lena Park can do just now.').waitFor(); await t.locator('.ask-scrim').getByRole('button').last().click();
      assert.deepEqual(await members(), [true, 'edit']);
      await role.click(); await item(/Remove/).click(); await until(members, [false, null], 'access goes at once');
      await t.locator('.undo-toast', { hasText: 'You’ve stopped sharing “Sharing” with Lena Park.' }).getByRole('button', { name: 'Undo' }).click();
      await until(members, [true, 'edit'], 'Undo gives back exactly what she had');
    },
    'a comment that can’t be resolved is back, and says so': async () => {
      const id = await fresh('Comments', P('The cat sat on the mat.')), key = await t.evaluate((id) => JSON.parse(localStorage.mockfs)['sharedDocs/' + id].docKey, id);
      await ed(t, (e) => { e.view.focus(); e.commands.setTextSelection({ from: 5, to: 8 }); }); await t.keyboard.press('Control+Alt+m');
      await t.getByPlaceholder(/omment/).last().fill('Which cat?'); await t.keyboard.press('Control+Enter'); await t.waitForTimeout(500);
      const marks = () => ed(t, (e) => { let n = 0; e.state.doc.descendants((x) => { if (x.marks.some((m) => m.type.name === 'comment')) n++; }); return n; }); const lit = await marks(); assert.ok(lit > 0);
      await t.getByRole('tab', { name: /^Comments/ }).click(); await t.waitForTimeout(300);
      await faults('mockrtdb-faults', { path: `collab/${key}/c/`, count: 1, delay: 500, code: 'unavailable' });
      await t.getByText('Which cat?').click(); await t.getByRole('button', { name: /done|resolve/i }).first().click(); await t.getByText('We couldn’t mark the comment as done just now.').waitFor();
      await until(marks, lit, 'it is on its words again');
    },
  };
  for (const [name, run] of Object.entries(cases)) if (!only || name.includes(only)) try { await run(); console.log('PASS', name); } catch (e) { bad++; console.log('FAIL', name, String(e.message).slice(0, 700)); if (process.env.SHOTS) await t.screenshot({ path: `${process.env.SHOTS}/${name.replace(/\W+/g, '-')}.png` }); await t.keyboard.press('Escape').catch(() => {}); }
  assert.deepEqual(errors, [], 'no errors on any page');
  assert.equal(bad, 0, `${bad} failed`);
  console.log('PASS how a document feels to work in');
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid); } catch { /* already gone */ }
}
