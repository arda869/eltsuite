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
      // Its name is ready to type over, and Enter goes to its text.
      await t.keyboard.type('Week 2'); await t.keyboard.press('Enter'); await t.keyboard.type('New words here');
      assert.deepEqual(await text(), ['New words here'], 'after Enter the words go into the new tab, spaces too');
      assert.match(await t.locator('.dn-tab.on').innerText(), /^Week 2/, 'and it has the name typed');
      assert.equal(await t.locator('.dn-tab').count(), 2, 'and adds no other tab');
      await tab('Tab 1').click(); await t.waitForTimeout(1400);
      assert.ok(Math.abs(await down() - place) < 4, `back where it was: ${place}, now ${await down()}`);
      assert.ok(Math.abs(await caret() - y) < 4);
      await t.keyboard.type('!'); assert.ok((await text()).some((x) => x.endsWith('First tab words!')), 'the cursor is where it was, and typing goes on');
      await t.keyboard.press('Control+z'); await t.keyboard.press('Control+z'); await t.waitForTimeout(300);
      assert.equal((await text()).some((x) => x.includes('First tab words')), false, 'Undo still takes back what was written before the other tab was opened');
      await tab('Week 2').click(); await t.waitForTimeout(900);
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
      await t.getByRole('button', { name: 'Add a tab' }).click(); await t.waitForTimeout(700); await t.keyboard.press('Enter') /* its name is ready to type over, and Enter goes to its text */; await t.keyboard.type('These words are in the second tab, and there are enough of them to keep.'); await t.waitForTimeout(600);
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
      await pick(t, 'File', 'Print'); await t.getByText('Your browser stopped the print page from opening.').waitFor();
    },
    'on the start page and in the File menu, what is done shows at once': async () => {
      await fresh('Start page', P('Words.')); await t.goto(base + '/collab'); const row = () => t.locator('.af-row, .af-card, [data-pick]').filter({ hasText: /Start page|New name/ }).first();
      await row().waitFor(); const slow = (n, code) => faults('mockfs-faults', ...['update', 'transaction'].map((op) => ({ op, path: '', count: n, delay: 1500, ...(code ? { code } : {}) })));
      await row().click({ button: 'right' }); await t.getByRole('menuitem', { name: 'Rename' }).click(); await t.getByRole('dialog').getByRole('textbox').fill('New name'); await slow(1); await t.keyboard.press('Enter'); await t.waitForTimeout(300);
      assert.match(await row().innerText(), /New name/, 'the new name is there before it is kept'); await t.waitForTimeout(1900);
      await slow(1, 'unavailable'); await row().click({ button: 'right' }); await t.getByRole('menuitem', { name: 'Delete' }).click(); await t.waitForTimeout(300);
      assert.equal(await row().count(), 0, 'gone at once'); await t.locator('.undo-toast', { hasText: 'Deleted “New name”.' }).waitFor();
      await t.getByText('We couldn’t delete “New name”.').waitFor(); await t.locator('.ask-scrim').getByRole('button').last().click();
      assert.equal(await row().count(), 1, 'back, because it could not be kept'); assert.equal(await t.locator('.undo-toast').count(), 0);
      await faults('mockfs-faults'); await t.waitForTimeout(300);
    },
    'sharing that isn’t saved says so, and Undo gives access back': async () => {
      const id = await fresh('Sharing', P('Words.')); await share(id, 't-lena', 'edit', 'Lena Park'); await t.waitForTimeout(300);
      await t.getByRole('button', { name: 'Share', exact: true }).click(); const role = t.getByRole('button', { name: 'What Lena Park can do', exact: true });
      const members = () => t.evaluate((id) => JSON.parse(localStorage.mockfs)['sharedDocs/' + id], id).then((d) => [d.memberIds.includes('t-lena'), d.members['t-lena']?.role]);
      const item = (name) => t.getByRole('menuitem', { name }).or(t.getByRole('menuitemradio', { name })).or(t.getByRole('option', { name })).last();
      await faults('mockfs-faults', { op: 'update', path: 'sharedDocs/' + id, count: 9, code: 'unavailable' });
      await role.click(); await item(/view/i).click(); await t.getByText('We couldn’t change what Lena Park can do.').waitFor(); await faults('mockfs-faults'); await t.locator('.ask-scrim').getByRole('button').last().click();
      assert.deepEqual(await members(), [true, 'edit']);
      await role.click(); await item(/Remove/).click(); await until(members, [false, null], 'access goes at once');
      await t.locator('.undo-toast', { hasText: 'You’ve stopped sharing “Sharing” with Lena Park.' }).getByRole('button', { name: 'Undo' }).click();
      await until(members, [true, 'edit'], 'Undo gives back exactly what she had');
    },
    'a comment that can’t be resolved is back, and says so': async () => {
      const id = await fresh('Comments', P('The cat sat on the mat.')), key = await t.evaluate((id) => JSON.parse(localStorage.mockfs)['sharedDocs/' + id].docKey, id);
      await ed(t, (e) => { e.view.focus(); e.commands.setTextSelection({ from: 5, to: 8 }); }); await t.getByRole('button', { name: 'Add a comment', exact: true }).first().click();
      await t.getByPlaceholder(/omment/).last().fill('Which cat?'); await t.keyboard.press('Control+Enter'); await t.waitForTimeout(500);
      const marks = () => ed(t, (e) => { let n = 0; e.state.doc.descendants((x) => { if (x.marks.some((m) => m.type.name === 'comment')) n++; }); return n; }); const lit = await marks(); assert.ok(lit > 0);
      await t.getByRole('tab', { name: /^Comments/ }).click(); await t.waitForTimeout(300);
      await faults('mockrtdb-faults', { path: `collab/${key}/c/`, count: 1, delay: 500, code: 'unavailable' });
      await t.getByText('Which cat?').click(); await t.getByRole('button', { name: /done|resolve/i }).first().click(); await t.getByText('We couldn’t mark the comment as done.').waitFor();
      await until(marks, lit, 'it is on its words again');
    },
    'tabs move by dragging, from the keyboard and from their menu, with Undo, for people who can edit': async () => {
      const id = await fresh('Order', P('Tab one words.')), tabs = (p = t) => p.locator('.dn-tab-btn').allInnerTexts(), saysMoved = t.locator('.undo-toast', { hasText: 'Moved the tab' });
      for (const n of [2, 3, 4]) { await t.getByRole('button', { name: 'Add a tab' }).click(); await t.waitForTimeout(500); await t.keyboard.press('Enter'); await t.keyboard.type(`Tab ${n} words.`); await t.waitForTimeout(200); }
      await share(id, 't-lena', 'edit', 'Lena Park'); const other = await as('t-lena'); await open(other, id); assert.deepEqual(await tabs(other), ['Tab 1', 'Tab 2', 'Tab 3', 'Tab 4']);
      // The first text goes last, by its mouse.
      const box = (name) => tab(name).boundingBox(), from = await box('Tab 1'), to = await box('Tab 3');
      await t.mouse.move(from.x + 60, from.y + 18); await t.mouse.down(); await t.mouse.move(from.x + 62, from.y + 30, { steps: 4 }); await t.mouse.move(to.x + 60, to.y + to.height - 6, { steps: 10 }); await t.waitForTimeout(200);
      assert.equal(await t.locator('.dn-tab.dragging').innerText(), 'Tab 1'); assert.equal(await t.locator('.dn-tab.drop-after').innerText(), 'Tab 3', 'a line shows where it goes');
      if (process.env.DRAG_SHOT) await t.screenshot({ path: process.env.DRAG_SHOT });
      await t.mouse.up(); await until(() => tabs(), ['Tab 2', 'Tab 3', 'Tab 1', 'Tab 4']); await until(() => tabs(other), ['Tab 2', 'Tab 3', 'Tab 1', 'Tab 4'], 'for everybody');
      assert.equal(await t.locator('.dn-tab.dragging, .dn-tab.drop-after, .dn-tab.drop-before').count(), 0); assert.deepEqual(await text(), ['Tab 4 words.'], 'the open tab stays open');
      await saysMoved.getByRole('button', { name: 'Undo' }).click(); await until(() => tabs(other), ['Tab 1', 'Tab 2', 'Tab 3', 'Tab 4'], 'Undo, for everybody');
      // From the keyboard: it keeps the focus, so it can go on.
      await tab('Tab 4').focus(); await t.keyboard.press('Alt+ArrowUp'); await until(() => tabs(), ['Tab 1', 'Tab 2', 'Tab 4', 'Tab 3']); await t.keyboard.press('Alt+ArrowUp'); await until(() => tabs(), ['Tab 1', 'Tab 4', 'Tab 2', 'Tab 3']);
      await until(() => t.evaluate(() => document.activeElement?.textContent), 'Tab 4'); await t.keyboard.press('Control+z'); await until(() => tabs(), ['Tab 1', 'Tab 2', 'Tab 4', 'Tab 3']);
      await t.getByRole('button', { name: 'More for Tab 1' }).click(); await t.getByRole('menuitem', { name: 'Move down' }).click(); await until(() => tabs(), ['Tab 2', 'Tab 1', 'Tab 4', 'Tab 3']);
      // Both at once: nothing doubles, nothing goes.
      await Promise.all([[t, 'Tab 3'], [other, 'Tab 4']].map(async ([p, name]) => { await p.locator('.dn-tab-btn', { hasText: name }).focus(); await p.keyboard.press('Alt+ArrowUp'); }));
      await until(async () => { const a = await tabs(), b = await tabs(other); return a.join() === b.join() && [...a].sort().join(); }, 'Tab 1,Tab 2,Tab 3,Tab 4');
      const order = await tabs(), words = { 'Tab 1': 'Tab one words.', 'Tab 2': 'Tab 2 words.', 'Tab 3': 'Tab 3 words.', 'Tab 4': 'Tab 4 words.' };
      for (const name of order) { await tab(name).click(); await until(() => text(), [words[name]]); }
      // A link to a tab opens that tab, wherever it is now, and an address without one still opens the first text.
      await t.waitForTimeout(600); await open(t, id + '?tab=' + (await t.evaluate(() => new URL(location.href).searchParams.get('tab') ?? 'default'))); assert.deepEqual(await tabs(), order); assert.deepEqual(await text(), [words[order.at(-1)]]);
      await open(t, id); assert.deepEqual(await text(), ['Tab one words.']);
      // Somebody who can’t edit has the tabs, and nothing to move them with.
      for (const role of ['suggest', 'comment', 'view']) {
        await share(id, 't-lena', role, 'Lena Park'); await other.goto(`${base}/doc/${id}`); await other.locator('.dn-tab-btn').nth(3).waitFor(); await other.waitForTimeout(500);
        assert.deepEqual([await other.locator('.dn-tab-btn[draggable=true]').count(), await other.locator('.dn-more').count()], [0, 0], role);
        await other.locator('.dn-tab-btn').first().focus(); await other.keyboard.press('Alt+ArrowDown'); await other.waitForTimeout(300); assert.deepEqual(await tabs(other), order, role);
      }
      await other.close(); assert.deepEqual(await tabs(), order);
    },
    'a comment goes at once and Undo brings it back as it was': async () => {
      const id = await fresh('Taken out', P('The cat sat on the mat.')), key = await t.evaluate((id) => JSON.parse(localStorage.mockfs)['sharedDocs/' + id].docKey, id);
      const kept = () => t.evaluate((key) => Object.values(JSON.parse(localStorage.mockrtdb).collab[key].c ?? {}), key), marks = () => ed(t, (e) => { let n = 0; e.state.doc.descendants((x) => { if (x.marks.some((m) => m.type.name === 'comment')) n++; }); return n; });
      await ed(t, (e) => { e.view.focus(); e.commands.setTextSelection({ from: 5, to: 8 }); }); await t.getByRole('button', { name: 'Add a comment', exact: true }).first().click();
      await t.getByPlaceholder(/omment/).last().fill('Which cat?'); await t.keyboard.press('Control+Enter'); await t.waitForTimeout(500);
      await share(id, 't-lena', 'comment', 'Lena Park'); await t.evaluate((key) => { const all = JSON.parse(localStorage.mockrtdb), c = Object.values(all.collab[key].c)[0]; c.r = { r1: { by: 't-lena', name: 'Lena Park', color: '#275', text: 'The black one', at: c.at + 1, re: { teacher1: '👍' } } }; localStorage.mockrtdb = JSON.stringify(all); }, key);
      await open(t, id); const was = await kept(), lit = await marks(); assert.equal(was.length, 1); assert.equal(Object.keys(was[0].r).length, 1); assert.ok(lit);
      await t.getByRole('tab', { name: /^Comments/ }).click(); const item = t.getByText('Which cat?');
      const del = async () => { if (!(await t.locator('.cx-talk').count())) await item.first().click(); await t.locator('.cx-talk').getByRole('button', { name: 'More options' }).first().click(); await t.getByRole('menuitem', { name: 'Delete', exact: true }).click(); };
      await t.evaluate(() => sessionStorage.setItem('mockDeleted', '1500')); await del(); await t.waitForTimeout(300);
      assert.equal(await t.getByRole('dialog', { name: /Delete/ }).count(), 0, 'nothing to answer first'); assert.equal(await item.count(), 0, 'gone before it is kept'); assert.equal((await kept()).length, 1);
      await until(async () => (await kept()).length, 0); assert.equal(await marks(), 0); await t.evaluate(() => sessionStorage.removeItem('mockDeleted'));
      await t.locator('.undo-toast', { hasText: 'Deleted the comment.' }).getByRole('button', { name: 'Undo' }).click(); await until(kept, was, 'its author, words, times, answer and reaction');
      await item.first().waitFor(); assert.equal(await marks(), lit, 'on its words again');
      // It can’t be kept: it is back, and says so.
      await t.evaluate(() => sessionStorage.setItem('mockDeleted', 'down')); await del(); await t.getByText('We couldn’t delete the comment.').waitFor(); await t.locator('.ask-scrim').getByRole('button').last().click(); await t.evaluate(() => sessionStorage.removeItem('mockDeleted'));
      assert.deepEqual(await kept(), was); assert.equal(await marks(), lit); assert.ok(await item.count()); assert.equal(await t.locator('.undo-toast').count(), 0);
    },
    'My Files: a document opens in the viewer, several download, and a copy says it is being made': async () => {
      const file = (name) => t.locator('[data-sel]').filter({ hasText: name }).first(), menu = async (name, what) => { await file(name).click({ button: 'right' }); await t.locator('.ctx-menu').getByText(what, { exact: true }).click(); };
      await fresh('Viewed here', P('One page of words.')); await fresh('Beside it', P('More words.')); await t.goto(base + '/my-files?show=files'); await file('Viewed here').waitFor();
      let got = 0; t.on('download', () => got++);
      await menu('Viewed here', 'Download'); const pv = t.locator('.pv'); await pv.waitFor(); assert.equal(got, 0, 'nothing is downloaded yet'); assert.equal((await jobs()).length, 0, 'the panel has gone');
      assert.equal(await pv.getByRole('textbox').first().inputValue().catch(() => 'Viewed here'), 'Viewed here');
      if (process.env.PV_SHOT) { await t.waitForTimeout(1500); await t.screenshot({ path: process.env.PV_SHOT }); }
      const [one] = await Promise.all([t.waitForEvent('download'), pv.getByRole('button', { name: 'Download', exact: true }).click()]); assert.equal(one.suggestedFilename(), 'Viewed here.pdf');
      await pv.getByRole('button', { name: /^Close/ }).first().click(); await pv.waitFor({ state: 'detached' });
      await file('Viewed here').click(); await file('Beside it').click({ modifiers: ['Control'] });
      const [two] = await Promise.all([t.waitForEvent('download'), t.getByRole('button', { name: 'Download', exact: true }).first().click()]); assert.match(two.suggestedFilename(), /\.zip$/); assert.equal(await pv.count(), 0);
      await t.keyboard.press('Escape'); await faults('mockfs-faults', ...['add', 'set'].map((op) => ({ op, path: 'sharedDocs', count: 1, delay: 1500 })));
      await menu('Beside it', 'Make a copy'); await t.locator('.fj header').getByText('Making a copy…').waitFor(); if (process.env.COPY_SHOT) await t.screenshot({ path: process.env.COPY_SHOT }); assert.ok((await jobs()).some((j) => /^Beside it \| Making a copy…$/.test(j)), String(await jobs()));
      await t.locator('.fj header').getByText('1 copy made').waitFor(); await file('Beside it (copy)').waitFor(); await t.locator('.fj').getByRole('button', { name: 'Open Beside it' }).click(); await ready(t); assert.deepEqual(await text(), ['More words.']);
      // From the document itself, the copy opens when it is ready. One that fails says why, with Try again.
      await faults('mockfs-faults', ...['add', 'set'].map((op) => ({ op, path: 'sharedDocs', count: 1, delay: 300, code: 'unavailable' }))); const here = t.url(); await pick(t, 'File', 'Make a copy');
      await t.getByText('We couldn’t make the copy. The file itself is as it was.').waitFor(); assert.equal(t.url(), here); await faults('mockfs-faults'); await t.getByRole('button', { name: /^Try .* again$/ }).click(); await t.waitForURL((u) => u.href !== here); await ready(t); assert.equal((await jobs()).length, 0);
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
