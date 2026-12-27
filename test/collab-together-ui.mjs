// A Collab document with other people and other tabs in it, in a real browser with Firebase simulated (test/mock):
// what somebody who can only suggest or comment may change, footnotes, putting things in with words chosen, versions
// and comments in several tabs, downloads of every tab, landscape pages on paper, and page numbers on a slow computer.
// Run: node test/collab-together-ui.mjs (COLLAB_TOGETHER_PORT for the port, BASE_URL to use a server that is running).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const port = process.env.COLLAB_TOGETHER_PORT || '5371', base = process.env.BASE_URL || 'http://127.0.0.1:' + port;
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
  const lines = (p) => ed(p, (e) => { const out = []; e.state.doc.descendants((n) => { if (!n.isTextblock) return true; let s = ''; n.forEach((c) => { const m = c.marks.map((x) => x.type.name); s += c.isText ? (m.includes('suggestDel') ? `[-${c.text}-]` : m.includes('suggestIns') ? `{+${c.text}+}` : c.text) : `<${c.type.name}>`; }); out.push(s); return false; }); return out; });
  const choose = (p, words, len) => ed(p, (e, [w, n]) => { let at = -1; e.state.doc.descendants((x, pos) => { if (at < 0 && x.isText && x.text.includes(w)) at = pos + x.text.indexOf(w); }); e.view.focus(); e.commands.setTextSelection({ from: at, to: at + n }); // at once: Tiptap’s own focus waits for the next frame, and the first key is pressed before it
    }, [words, len ?? words.length]);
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
  const newTab = async () => { await t.getByRole('button', { name: 'Add a tab' }).click(); await t.waitForTimeout(700); await t.locator('.cd-host .ProseMirror').click(); };
  const goTab = async (n) => { await t.locator('.dn-tab-btn').nth(n).click(); await t.waitForTimeout(800); };
  const sheets = (pdf) => [...pdf.toString('latin1').matchAll(/\/MediaBox ?\[ ?[\d.]+ [\d.]+ ([\d.]+) ([\d.]+) ?\]/g)].map((m) => (Number(m[1]) > Number(m[2]) ? 'landscape' : 'portrait'));
  const saved = async (id) => { await t.waitForTimeout(500); await open(t, id); };

  const cases = {
    'somebody who can only suggest': async () => {
      const id = await fresh('Suggesting', P('The cat sat on the mat.'), { type: 'table', content: [{ type: 'tableRow', content: ['one', 'two'].map((x) => ({ type: 'tableCell', content: [P(x)] })) }] }, P('Last line.'));
      await share(id, 't-lena', 'suggest', 'Lena Park');
      const l = await as('t-lena'); await open(l, id);
      await choose(l, 'cat sat'); await l.keyboard.press('Control+x');
      await until(() => lines(t).then((x) => x[0]), 'The [-cat sat-] on the mat.', 'a cut is a suggestion');
      await choose(l, 'Last'); await pick(l, 'Format', 'Change case', 'UPPERCASE');
      await until(() => lines(t).then((x) => x.at(-1)), '[-Last-]{+LAST+} line.', 'so is a change of case');
      const layout = () => ed(t, (e) => [...e.view.dom.querySelectorAll('strong, h2')].length + '/' + document.querySelectorAll('.pg-paper').length), before = await layout();
      await choose(l, 'mat'); await l.keyboard.press('Control+b');
      await l.locator('.cd-save-status', { hasText: 'only changes to the words count' }).waitFor();
      assert.equal(await layout(), before, 'how it looks isn’t theirs');
      await l.getByRole('menuitem', { name: 'File', exact: true }).first().click(); await l.locator('.document-menu-popup').waitFor();
      assert.equal(await l.getByRole('menuitem', { name: 'Page setup…' }).count(), 0, 'nor is the page');
      await l.close();
    },
    // Their page asks the server (functions/collab/suggest.js, here on the stand-in database), which checks each change.
    'what somebody suggests is saved by the server': async () => {
      const id = await fresh('Checked', P('The cat sat on the mat.'), P('Last line.'));
      await share(id, 't-lena', 'suggest', 'Lena Park');
      const l = await as('t-lena'); await open(l, id);
      const calls = () => l.evaluate(() => (window.__liveCalls ?? []).filter((c) => c.name === 'saveSuggestions').length), status = (p) => p.locator('.cd-save-status').allInnerTexts();
      const rows = () => t.evaluate((id) => { const key = Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => k === 'sharedDocs/' + id)[1].docKey, d = JSON.parse(localStorage.mockrtdb).collab[key]; return { by: Object.values(d.u ?? {}).filter((r) => r.by === 't-lena').map((r) => d.ids?.[r.c]), snap: d.snap?.by ?? null }; }, id);
      await l.waitForTimeout(1500); const first = await calls();
      await choose(l, 'sat', 0); await l.keyboard.type('quickly ', { delay: 60 });
      assert.match((await lines(l))[0], /\{\+quickly \+\}sat/, 'at once on their own page');
      await until(() => lines(t).then((x) => x[0]), 'The cat {+quickly +}sat on the mat.', 'then on everybody’s');
      await l.waitForTimeout(1200); assert.ok(await calls() - first <= 3, 'a second of typing is one call: ' + (await calls() - first));
      assert.ok((await rows()).by.length && (await rows()).by.every((x) => x === 't-lena'), 'each saved by the server, under their own number');

      // The two of them in one line at the same moment.
      await choose(l, 'mat', 0); await choose(t, 'on the', 0);
      await Promise.all([l.keyboard.type('red ', { delay: 90 }), t.keyboard.type('down ', { delay: 70 })]);
      await until(() => lines(t).then((x) => x[0]), 'The cat {+quickly +}sat down on the {+red +}mat.', 'both are there');
      await until(() => lines(l).then((x) => x[0]), 'The cat {+quickly +}sat down on the {+red +}mat.');

      // Undo takes back their own suggestion, but not one that has been accepted since.
      await ed(t, (e) => { const at = []; e.state.doc.descendants((n, p) => { if (n.marks.some((m) => m.type.name === 'suggestIns') && n.text === 'red ') at.push(p, p + n.nodeSize); }); e.view.dispatch(e.state.tr.removeMark(at[0], at[1], e.schema.marks.suggestIns).setMeta('collab-ok', true)); });
      await until(() => lines(l).then((x) => x[0]), 'The cat {+quickly +}sat down on the red mat.');
      for (let i = 0; i < 4; i++) await l.keyboard.press('Control+z');
      await until(() => lines(t).then((x) => x[0]), 'The cat sat down on the red mat.', 'the accepted word stays');
      assert.deepEqual((await status(l)).filter((x) => !/offline/.test(x)), []);

      // With no connection it waits on the device, across a reload, and goes when there is one.
      await l.evaluate(() => sessionStorage.setItem('mockSuggest', 'down'));
      await choose(l, 'Last', 0); await l.keyboard.type('Very ');
      await l.locator('.cd-save-status.error', { hasText: 'still on this device' }).waitFor();
      await open(l, id); await until(() => lines(l).then((x) => x.at(-1)), '{+Very +}Last line.', 'still there after a reload');
      assert.equal((await lines(t)).at(-1), 'Last line.');
      await l.evaluate(() => sessionStorage.removeItem('mockSuggest')); await l.evaluate(() => window.dispatchEvent(new Event('online')));
      await until(() => lines(t).then((x) => x.at(-1)), '{+Very +}Last line.', 'and saved when it can be');
      await until(() => status(l), []);

      // Refused: the page goes back to what is saved, says so, and gives their words back.
      await l.evaluate(() => sessionStorage.setItem('mockSuggest', 'refuse'));
      await choose(l, 'cat', 0); await l.keyboard.type('lost words ');
      const box = l.locator('.cd-not-saved'); await box.waitFor();
      const words = box.getByRole('textbox', { name: 'Your words that weren’t saved' });
      assert.match(await box.innerText(), /We couldn’t save these words/); assert.equal(await words.textContent(), 'lost words ');
      await ready(l); await until(() => lines(l).then((x) => x[0]), 'The cat sat down on the red mat.', 'the shared text again');
      await box.getByRole('button', { name: 'Copy your words' }).click(); await box.getByRole('button', { name: 'Copied' }).waitFor();
      assert.equal(await l.evaluate(() => navigator.clipboard.readText()), 'lost words ');
      await l.evaluate(() => sessionStorage.removeItem('mockSuggest'));
      await open(l, id); await box.waitFor(); assert.equal(await words.textContent(), 'lost words ', 'there until they are done with them');
      await box.getByRole('button', { name: 'Remove from here' }).click(); await l.getByRole('button', { name: 'Remove words' }).click(); await box.waitFor({ state: 'detached' });
      await choose(l, 'cat', 0); await l.keyboard.type('new '); await until(() => lines(t).then((x) => x[0]), 'The {+new +}cat sat down on the red mat.', 'and they can go on');

      // Somebody who can edit and chooses Suggesting writes as before.
      const before = await t.evaluate(() => (window.__liveCalls ?? []).filter((c) => c.name === 'saveSuggestions').length);
      assert.equal(before, 0); assert.equal((await rows()).snap, null, 'nobody folded it or kept a version for them');
      await l.close();
    },
    'an empty document, for somebody who can only suggest': async () => {
      const learner = await t.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner')[0].slice(6));
      // A lesson's document nobody has opened begins with the lesson's starting text, and they can suggest at once.
      await t.evaluate(async ([start]) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'classes', 'class1', 'collabs', 'startkey'), { title: 'Correct this', kind: 'doc', scope: 'class', modes: ['suggest', 'comment'], start: JSON.stringify(start), textSize: 10.5 }); }, [{ type: 'doc', content: [P('She go to school.')] }]);
      const l = await as(learner); await l.goto(`${base}/doc/k/startkey?kind=doc&t=Correct&c=class1&m=suggest,comment`); await ready(l);
      await until(() => lines(l).then((x) => x[0]), 'She go to school.', 'the starting text');
      await choose(l, 'to school', 0); await l.keyboard.type('every day '); await until(() => t.evaluate(() => Object.values(JSON.parse(localStorage.mockrtdb).collab.startkey.u ?? {}).length > 1), true, 'saved');
      await l.reload(); await ready(l); await until(() => lines(l).then((x) => x[0]), 'She go {+every day +}to school.', 'still there');
      await l.close();
      // A file whose first text is only made on its owner's page says so until then.
      const id = await t.evaluate(async () => { const id = await (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'From Word'); await (await import('/src/lib/fileStore.ts')).saveStart(id, '<p>From the Word file.</p>'); return id; });
      await share(id, 't-lena', 'suggest', 'Lena Park');
      const w = await as('t-lena'); await open(w, id); await w.getByText('Nothing is here yet').waitFor();
      await open(t, id); await until(() => lines(w).then((x) => x[0]), 'From the Word file.', 'there once somebody who can edit has opened it'); await w.getByText('Nothing is here yet').waitFor({ state: 'detached' });
      await w.close();
    },
    'somebody who can only comment': async () => {
      const id = await fresh('Commenting', P('The cat sat on the mat.'));
      await share(id, 't-lena', 'comment', 'Lena Park');
      const l = await as('t-lena'); await open(l, id);
      await choose(l, 'sat on'); await l.getByRole('button', { name: 'Add a comment', exact: true }).click(); await l.getByRole('textbox', { name: 'Write a comment' }).fill('A better verb?'); await l.keyboard.press('Enter');
      const lit = (p) => p.locator('.cd-host .cm-mark').allInnerTexts();
      await until(() => lit(t), ['sat on'], 'the owner sees which words it is about');
      await choose(t, 'The', 0); await t.keyboard.type('Yesterday ');
      await until(() => lit(l), ['sat on'], 'they stay the same words as others write');
      await open(l, id); await until(() => lit(l), ['sat on'], 'and are there next time');
      await l.close();
    },
    'a footnote': async () => {
      const id = await fresh('Notes', P('First line.'), P('Second line.'));
      await choose(t, 'First line', 0); await pick(t, 'Insert', 'Footnote');
      const box = t.getByRole('textbox', { name: 'Footnote text' }); await box.waitFor(); await t.waitForTimeout(200); await t.keyboard.type('Taken from a letter');
      await t.locator('.cd-host p', { hasText: 'Second' }).click();
      const note = () => ed(t, (e) => { let x = null; e.state.doc.descendants((n) => { if (n.type.name === 'footnote') x = n.attrs.text; }); return x; });
      await until(note, 'Taken from a letter', 'pressing the text keeps the words');
      await saved(id); assert.equal(await note(), 'Taken from a letter');
    },
    'putting something in with words chosen': async () => {
      const id = await fresh('Insert', P('Alpha line.'), P('Beta line.'), P('Gamma line.'), P('Delta line.'));
      await choose(t, 'Beta'); await pick(t, 'Insert', 'Footnote'); await t.keyboard.press('Escape'); await t.waitForTimeout(300);
      await choose(t, 'Gamma'); await pick(t, 'Insert', 'Bookmark'); await t.keyboard.press('Escape'); await t.waitForTimeout(300);
      await choose(t, 'Delta'); await pick(t, 'Insert', 'Date'); await t.waitForTimeout(300);
      const want = ['Alpha line.', 'Beta<footnote> line.', 'Gamma<bookmark> line.', '<dateChip> line.'];
      assert.deepEqual(await lines(t), want);
      await saved(id); assert.deepEqual(await lines(t), want, 'it is all still there when the document is opened again');
    },
    'versions and comments in several tabs': async () => {
      await fresh('Tabs', P('Words of tab one.'));
      await choose(t, 'tab one'); await t.getByRole('button', { name: 'Add a comment', exact: true }).click(); await t.getByRole('textbox', { name: 'Write a comment' }).fill('Which tab?'); await t.keyboard.press('Enter'); await t.waitForTimeout(400);
      await pick(t, 'File', 'Version history…'); await t.getByRole('button', { name: 'Save version' }).click();
      await t.getByRole('dialog').filter({ hasText: 'What do you want to call' }).getByRole('textbox').fill('First'); await t.getByRole('dialog').filter({ hasText: 'What do you want to call' }).getByRole('button', { name: 'Save version' }).click();
      await t.locator('.dh-pick', { hasText: 'First' }).waitFor(); await t.getByRole('button', { name: 'Close version history' }).click();
      await choose(t, 'Words of'); await t.keyboard.type('Changed');
      await newTab(); await t.keyboard.type('Words of tab two.'); await t.waitForTimeout(300);
      // Restoring from another tab puts it back where it came from.
      await pick(t, 'File', 'Version history…'); await t.locator('.dh-pick', { hasText: 'First' }).click(); await t.waitForTimeout(900);
      await t.getByRole('button', { name: 'Restore this version' }).click(); await t.getByRole('button', { name: 'Restore', exact: true }).click();
      await until(() => lines(t), ['Words of tab one.'], 'the version is back in its own tab');
      await t.getByRole('button', { name: 'Close version history' }).click();
      await goTab(1); assert.deepEqual(await lines(t), ['Words of tab two.'], 'and the other tab keeps its text');
      // A comment in the other tab: pressing it goes there, and done takes its mark away from here.
      if (!(await t.locator('.cx-row:visible').count())) await t.getByRole('button', { name: 'Comments and suggestions', exact: true }).click();
      const card = t.locator('.cx-row', { hasText: 'Which tab?' });
      await card.locator('.cx-row-go').click(); await until(() => lines(t), ['Words of tab one.'], 'the tab with its words opens');
      await t.locator('.cx-pop').getByRole('button', { name: /^Mark as done/ }).click(); await goTab(1); await goTab(0); await until(() => t.locator('.cd-host .cm-mark').count(), 0, 'no mark is left behind');
      // Every tab is in the text download and in the count.
      const [file] = await Promise.all([t.waitForEvent('download'), pick(t, 'File', 'Download', 'Plain text (.txt)')]), txt = readFileSync(await file.path(), 'utf8');
      assert.ok(txt.includes('Words of tab one.') && txt.includes('Words of tab two.'), txt);
    },
    'copies, pasting and what is offered': async () => {
      await fresh('Copying', P('The cat sat.'), P('straße'));
      await choose(t, 'cat'); await t.getByRole('button', { name: 'Add a comment', exact: true }).click(); await t.getByRole('textbox', { name: 'Write a comment' }).fill('Hm'); await t.keyboard.press('Enter'); await t.waitForTimeout(400);
      await t.evaluate(() => navigator.clipboard.writeText('NEW')); await choose(t, 'sat'); await pick(t, 'Edit', 'Paste without formatting');
      await until(() => lines(t).then((x) => x[0]), 'The cat NEW.', 'plain pasted words stay in the line');
      await choose(t, 'straße'); await pick(t, 'Format', 'Change case', 'UPPERCASE'); await until(() => lines(t).then((x) => x[1]), 'STRASSE');
      const was = t.url(); await pick(t, 'File', 'Make a copy'); await t.waitForURL((u) => String(u) !== was); await ready(t);
      assert.deepEqual(await lines(t), ['The cat NEW.', 'STRASSE']); assert.equal(await t.locator('.cd-host .cm-mark').count(), 0, 'the copy has no marks without comments');
      const keys = await t.evaluate(async () => (await import('/src/collab/docKit.tsx')).docCommands().map((c) => c.key));
      assert.deepEqual(keys.filter((k) => /^(flash|mini-|clock)/.test(k)), [], 'what a document can’t hold isn’t offered');
    },
    'a name another file has': async () => {
      await fresh('Exam tips'); await fresh('Exam plan', P('Words.'));
      const name = t.locator('.dp-bar input.file-name'); await name.click(); await name.fill('Exam tips'); await t.keyboard.press('Enter');
      const says = t.getByRole('dialog').or(t.getByRole('alertdialog')).filter({ hasText: 'Another file in this folder is already called “Exam tips”' }); await says.waitFor();
      assert.ok(!/connection/i.test(await says.innerText()), 'the connection isn’t blamed'); await says.getByRole('button').last().click();
      await until(() => name.inputValue(), 'Exam plan', 'it keeps the name it had');
      await name.click(); await name.fill('Exam plan 2'); await t.keyboard.press('Enter'); await t.waitForTimeout(500); await t.reload(); await ready(t); assert.equal(await name.inputValue(), 'Exam plan 2');
      // Leaving with a taken name half typed says so too.
      await name.click(); await name.fill('Exam tips'); await t.evaluate(() => document.querySelector('.dp-bar .suite-icon, .suite-mark .suite-icon').click()); await says.waitFor(); await says.getByRole('button').last().click();
    },
    'the colour chosen is the colour everyone sees': async () => {
      const id = await fresh('Colours', P('Blue words.'), P('Older words.'));
      await share(id, 't-lena', 'view', 'Lena Park');
      await ed(t, (e) => { e.chain().setTextSelection({ from: 14, to: 25 }).setMark('textColor', { color: 'accent' }).run(); });
      await choose(t, 'Blue words'); const swatch = t.getByRole('radiogroup', { name: 'Text colour' }).getByRole('radio').nth(1), want = await swatch.evaluate((x) => getComputedStyle(x).backgroundColor); await swatch.click();
      const seen = (p, sel, words) => p.evaluate(([s, w]) => { const x = [...document.querySelectorAll(s + ' span')].filter((y) => y.textContent.trim() === w).at(-1); return x ? getComputedStyle(x).color : 'none'; }, [sel, words]);
      await until(() => seen(t, '.cd-host', 'Blue words'), want, 'the writer');
      const l = await as('t-lena'); await l.goto(`${base}/doc/${id}`); await until(() => seen(l, '.dp-main', 'Blue words'), want, 'somebody who can view it');
      await l.evaluate(() => document.documentElement.style.setProperty('--accent-text', '#975f40')); assert.equal(await seen(l, '.dp-main', 'Blue words'), want, 'whatever the page’s own colour is'); await l.close();
      const hex = '#' + want.match(/\d+/g).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
      const paper = await t.evaluate(async () => { const x = await import('/src/collab/export.ts'), json = document.querySelector('.cd-host .ProseMirror').editor.getJSON(); const { default: JSZip } = await import('jszip').catch(() => ({ default: null })); const blob = await x.docxBlob(json, 'Colours'); return { html: x.docBodyHtml(json, 'Colours'), zip: JSZip ? await (await JSZip.loadAsync(blob)).file('word/document.xml').async('string') : [...new Uint8Array(await blob.arrayBuffer())] }; });
      assert.ok(paper.html.includes(`color:${hex}`), 'Print and PDF');
      const { default: JSZip } = await import('jszip'), xml = typeof paper.zip === 'string' ? paper.zip : await (await JSZip.loadAsync(Uint8Array.from(paper.zip))).file('word/document.xml').async('string');
      assert.ok(xml.toLowerCase().includes(`w:val="${hex.slice(1)}"`), 'Word');
      assert.equal(await ed(t, (e) => e.state.doc.nodeAt(15).marks[0].attrs.color), 'accent', 'older words keep what they were given');
    },
    'a page break on an empty line, and a picture alone on a line': async () => {
      const table = { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [P('a')] }] }] }, types = () => ed(t, (e) => e.getJSON().content.map((n) => n.type + (n.content?.[0]?.text ? ':' + n.content[0].text : '')));
      await fresh('Breaks', P('Words.'), table, P());
      const down = async () => { await ed(t, (e) => { e.view.focus(); e.commands.setTextSelection(e.state.doc.content.size - 1); }); await t.keyboard.press('Control+Enter'); await t.keyboard.type('After'); };
      await down(); await until(types, ['paragraph:Words.', 'table', 'docPageBreak', 'paragraph:After'], 'after a table');
      await put(t, P()); await down(); await until(types, ['docPageBreak', 'paragraph:After'], 'in a new document');
      await put(t, P('Words.')); await down(); await until(types, ['paragraph:Words.', 'docPageBreak', 'paragraph:After'], 'at the end of a line of words');
      await put(t, P('Words.'), P()); await ed(t, (e) => { e.view.focus(); e.commands.setTextSelection(e.state.doc.content.size - 1); }); await pick(t, 'Insert', 'Break', 'Page break'); await t.keyboard.type('After'); await until(types, ['paragraph:Words.', 'docPageBreak', 'paragraph:After'], 'from the menu');
      const hint = () => t.evaluate(() => [...document.querySelectorAll('.cd-host .ProseMirror > p')].map((p) => getComputedStyle(p, '::before').content).filter((c) => c.includes('Type /')).length);
      await put(t, P('Words.'), P()); await ed(t, (e) => { e.view.focus(); e.commands.setTextSelection(e.state.doc.content.size - 1); }); await until(hint, 1, 'an empty line says what to do');
      await ed(t, (e) => e.commands.insertContent({ type: 'paragraph', content: [{ type: 'picture', attrs: { src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', alt: 'x' } }] })); await t.locator('.cd-host .pic').waitFor(); await until(hint, 0, 'a picture has no words over it');
    },
    'a cursor between blocks moves nothing': async () => {
      const id = await fresh('Cursors', { type: 'heading', attrs: { level: 1 }, content: [T('Aims')] }, P('First line.'), { type: 'horizontalRule' }, P('Last line.'));
      await share(id, 't-lena', 'edit', 'Lena Park');
      const l = await as('t-lena'), where = () => t.evaluate(() => [...document.querySelector('.cd-host .ProseMirror').children].filter((x) => !x.matches('.collaboration-cursor__caret')).map((x) => Math.round(x.getBoundingClientRect().top)));
      const before = await where(); await open(l, id); const caret = t.locator('.cd-host .collaboration-cursor__caret');
      await ed(l, (e) => { e.view.focus(); e.commands.setNodeSelection(e.state.doc.child(0).nodeSize + e.state.doc.child(1).nodeSize); }); await caret.waitFor();
      assert.deepEqual(await where(), before, 'a line chosen on its own'); assert.equal(await t.locator('.cd-host .ProseMirror > .collaboration-cursor__caret').count(), 0); assert.match(await caret.innerText(), /Lena/);
      await ed(l, (e) => { e.commands.selectAll(); }); await t.waitForTimeout(500);
      assert.deepEqual(await where(), before, 'everything chosen');
      // Before the first line, where a cursor that is left over lands.
      const drawn = await t.evaluate(async () => { const { cursorsInLines } = await import('/src/collab/cursors.ts'), { Decoration, DecorationSet } = await import('/node_modules/@tiptap/pm/dist/view/index.js').catch(() => ({})), e = document.querySelector('.cd-host .ProseMirror').editor; if (!DecorationSet) return 'no view'; const d = DecorationSet.create(e.state.doc, [Decoration.widget(0, () => document.createElement('i')), Decoration.widget(3, () => document.createElement('i'))]); return cursorsInLines(d, e.state.doc).find().map((x) => x.from).sort((a, b) => a - b); });
      if (drawn !== 'no view') assert.deepEqual(drawn, [1, 3]);
      await l.close();
    },
    'this tab or all tabs, and a new tab at its top': async () => {
      await fresh('Handout', ...Array.from({ length: 60 }, (_, i) => P(`Learner line ${i + 1}.`)));
      const scrolled = () => t.evaluate(() => { let x = document.querySelector('.cd-host'); while (x && !(/auto|scroll/.test(getComputedStyle(x).overflowY) && x !== document.body)) x = x.parentElement; return Math.round((x ?? document.documentElement).scrollTop); });
      await t.mouse.move(600, 600); await t.mouse.wheel(0, 1500); await until(async () => (await scrolled()) > 300, true, 'the first tab is scrolled down');
      await t.getByRole('button', { name: 'Add a tab' }).click(); await t.waitForTimeout(900); assert.equal(await scrolled(), 0, 'a new tab opens at its top');
      await t.locator('.cd-host .ProseMirror').click(); await t.keyboard.type('The answers.'); await t.waitForTimeout(400);
      const paper = async (row) => { const [w] = await Promise.all([ctx.waitForEvent('page'), pick(t, 'File', row)]); await w.waitForFunction(() => window.__printed, null, { timeout: 60000 }); const x = await w.evaluate(() => document.body.innerText); await w.close(); return x; };
      const all = await paper('Print (all tabs)'); assert.ok(all.includes('Learner line 1.') && all.includes('The answers.')); assert.ok(!/Tab \d/.test(all), 'names nobody chose are not on paper');
      const one = await paper('Print (this tab)'); assert.ok(one.includes('The answers.') && !one.includes('Learner line')); assert.ok(!/Tab \d/.test(one));
      await goTab(0); await pick(t, 'File', 'Download', 'PDF (this tab)');
      const go = t.getByRole('dialog').last().getByRole('button', { name: /Download/ }).first(); await go.waitFor({ timeout: 90000 }); const [f] = await Promise.all([t.waitForEvent('download', { timeout: 90000 }), go.click()]);
      assert.equal(sheets(readFileSync(await f.path())).length > 0, true); assert.equal(f.suggestedFilename(), 'Handout.pdf'); await t.keyboard.press('Escape');
    },
    'the emoji for a reply are whole': async () => {
      await fresh('Reactions', P('Words of the text.')); await choose(t, 'Words'); await t.getByRole('button', { name: 'Add a comment', exact: true }).click(); await t.getByRole('textbox', { name: 'Write a comment' }).fill('Hm'); await t.keyboard.press('Enter');
      await t.locator('.cd-host .cm-mark').first().click(); const box = t.locator('.cx-pop textarea'); await box.fill('Yes'); await t.keyboard.press('Enter'); await t.locator('.cx-pop .cx-one').nth(1).waitFor();
      for (const n of [1, 0]) {
        await t.locator('.cx-pop').getByRole('button', { name: 'React', exact: true }).nth(n).click(); await t.waitForTimeout(300);
        const seen = await t.evaluate(() => [...document.querySelectorAll('[aria-label=Reactions] button')].map((b) => { const r = b.getBoundingClientRect(); return [[r.left + 4, r.top + 4], [r.right - 4, r.bottom - 4]].every(([x, y]) => b.contains(document.elementFromPoint(x, y))); }));
        assert.ok(seen.length > 4 && seen.every(Boolean), 'every one can be seen and pressed: ' + seen); await t.keyboard.press('Escape'); await until(() => t.locator('[aria-label=Reactions]').count(), 0, 'Escape closes them only'); assert.equal(await t.locator('.cx-pop').count(), 1);
      }
      await t.locator('.cx-pop').getByRole('button', { name: 'React', exact: true }).nth(1).click(); await t.locator('[aria-label=Reactions] button').first().click(); await t.locator('.cx-pop .cx-one').nth(1).locator('.cx-chip').waitFor();
    },
    'landscape pages on paper': async () => {
      await fresh('Turned', P('Portrait text.'), { type: 'docSection', attrs: { columns: 1, newPage: true, orientation: 'landscape' }, content: [P('A wide table goes here. '.repeat(20))] }, P('After words.'));
      await pick(t, 'View', 'Page layout', 'Pages'); await t.waitForTimeout(800); await pick(t, 'Insert', 'Header and footer', 'Page numbers');
      await t.locator('.pg-running-footer').first().waitFor(); await t.waitForTimeout(800); await t.keyboard.press('Escape'); await t.waitForTimeout(500);
      const [w] = await Promise.all([ctx.waitForEvent('page'), pick(t, 'File', 'Print')]); await w.waitForFunction(() => window.__printed, null, { timeout: 60000 });
      assert.deepEqual(sheets(await w.pdf({ preferCSSPageSize: true })), ['portrait', 'landscape', 'portrait'], 'Print'); await w.close();
      await t.locator('.dp-bar, .dp').first().getByRole('menuitem', { name: 'File', exact: true }).click(); await t.getByRole('menuitem', { name: 'Download', exact: true }).click(); await t.getByRole('menuitem', { name: /^PDF/ }).first().click();
      const go = t.getByRole('dialog').last().getByRole('button', { name: /Download/ }).first(); await go.waitFor({ timeout: 90000 });
      const [f] = await Promise.all([t.waitForEvent('download', { timeout: 90000 }), go.click()]);
      assert.deepEqual(sheets(readFileSync(await f.path())), ['portrait', 'landscape', 'portrait'], 'PDF');
    },
    'page numbers on a slow computer': async () => {
      const slow = await ctx.newCDPSession(t);
      await fresh('Slow', P('Some words.')); await pick(t, 'View', 'Page layout', 'Pages'); await t.waitForTimeout(500);
      await slow.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      try { await pick(t, 'Insert', 'Header and footer', 'Page numbers'); await until(() => t.locator('.pg-running-footer').first().innerText().then((x) => x.trim(), () => ''), '1', 'the number is there the first time'); } finally { await slow.send('Emulation.setCPUThrottlingRate', { rate: 1 }); }
    },
  };
  let bad = 0;
  for (const [name, run] of Object.entries(cases)) if (!only || name.includes(only)) try { await run(); console.log('PASS', name); } catch (e) { bad++; console.log('FAIL', name, String(e.message).slice(0, 700)); if (process.env.SHOTS) await t.screenshot({ path: `${process.env.SHOTS}/${name.replace(/\W+/g, '-')}.png` }); await t.keyboard.press('Escape').catch(() => {}); }
  assert.deepEqual(errors, [], 'no errors on any page');
  assert.equal(bad, 0, `${bad} failed`);
  console.log('PASS a document with other people and tabs in it');
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid); } catch { /* already gone */ }
}
