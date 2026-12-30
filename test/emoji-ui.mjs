// Emoji in a real browser with Firebase simulated (test/mock) and ten pictures of our own (test/fixtures/emoji): typing
// a colon in a lesson, a Collab document, a chat and a comment box, :) and undo, what is left alone, pasting, the
// picker, old icons, and reactions. Run: node test/emoji-ui.mjs (EMOJI_PORT to change the port, or EMOJI_BASE for a
// server that is running; SHOTS=<folder> for pictures at 2x, with ART=<folder> for the drawings to use in them).
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const port = process.env.EMOJI_PORT || '5361', base = process.env.EMOJI_BASE || 'http://127.0.0.1:' + port, SHOTS = process.env.SHOTS, ART = process.env.ART || 'test/fixtures/emoji';
const server = process.env.EMOJI_BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
const until = async (f, what) => { let got; for (let i = 0; i < 100; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };
const step = (s) => console.log('ok', s);
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }), errors = [];
  await ctx.route((u) => u.pathname.startsWith('/emoji/'), (r) => {
    const f = path.join(ART, path.basename(new URL(r.request().url()).pathname));
    return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: f.endsWith('.svg') ? 'image/svg+xml' : 'application/json' }) : r.fulfill({ status: 404, body: '' });
  });
  const p = await ctx.newPage(), kb = p.keyboard;
  p.setDefaultTimeout(30000); p.setDefaultNavigationTimeout(180000); p.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name, clip) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.mouse.move(2, 400); await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${name}.png`, ...(clip ? { clip } : {}) }); } };
  /** Nothing a screen reader or keyboard would trip over, in one part of the page. */
  const axe = async (sel, what) => {
    await p.addScriptTag({ content: readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') });
    assert.deepEqual(await p.evaluate(async (sel) => (await window.axe.run(sel, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 160)), sel), [], what);
  };
  const list = p.locator('.emoji-menu'), option = list.getByRole('option'), on = list.locator('[aria-selected="true"]');
  /** Ours is drawn over the character, which is still there and takes the same place. */
  const drawn = (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => { const s = getComputedStyle(e); return e.textContent + (s.backgroundImage.includes('/emoji/') && s.webkitTextFillColor === 'rgba(0, 0, 0, 0)' ? ' ours' : ''); }).join(), sel);
  const inside = async (l, what) => { const b = await l.boundingBox(), v = p.viewportSize(); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width && b.y + b.height <= v.height, what + ' is on the screen: ' + JSON.stringify(b)); };
  /** The writing rules, in an editor that is empty and has the focus. `text` gives its words. */
  const rules = async (text, empty) => {
    const is = (want, what) => until(async () => { const t = (await text()).trimEnd(); return t === want || t; }, what);
    // Two letters open the list, best matches first; arrows and Enter choose.
    await kb.type('Well done :s'); await p.waitForTimeout(200);
    assert.equal(await list.count(), 0, 'one letter opens nothing');
    await kb.type('mile'); await list.waitFor();
    await until(async () => { const n = await option.first().getAttribute('aria-label'); return n === 'Grinning face with smiling eyes' || n; }, 'the exact name first');
    await inside(list, 'the list');
    await kb.press('ArrowDown');
    const second = await on.getAttribute('aria-label');
    assert.equal(second, await option.nth(1).getAttribute('aria-label'), 'the arrow moves the choice');
    await kb.press('ArrowUp'); await kb.press('Enter');
    await is('Well done 😄', 'Enter chooses');
    assert.equal(await list.count(), 0);
    // Tab chooses too; Escape closes and it stays closed for that colon; the closing colon chooses an exact name.
    await kb.type(' :thumbsu'); await list.waitFor(); await kb.press('Tab'); await is('Well done 😄 👍', 'Tab chooses');
    await kb.type(' :part'); await list.waitFor(); await kb.press('Escape'); await until(async () => (await list.count()) === 0, 'Escape closes it');
    await kb.type('y'); await p.waitForTimeout(250); assert.equal(await list.count(), 0, 'it stays closed'); await is('Well done 😄 👍 :party', 'Escape leaves the words');
    await kb.type(' :heart:'); await is('Well done 😄 👍 :party ❤️', 'the closing colon');
    await empty();
    for (const [typed, want] of [[':thumbsup:', '👍'], [':+1:', '👍'], [':smiley:', '😃'], [':smile:', '😄'], [':tada:', '🎉'], [':bulb:', '💡']]) { await kb.type(typed); await is(want, typed); await empty(); }
    // Signs become emoji, and one Undo gives them back.
    await kb.type('Hello :)'); await is('Hello 🙂', ':)'); await kb.press('Control+z'); await is('Hello :)', 'Undo gives the characters back'); await kb.type(' ok'); await is('Hello :) ok', 'and they stay');
    await empty();
    await kb.type(':D ;) :( <3 '); await is('😃 😉 🙁 ❤️', 'the other signs');
    await empty();
    // Ordinary writing.
    const plain = 'At 10:30 or 3:2, note:this and Anna: hello (see: a) <30 words, https://a.eu/b:cd';
    await kb.type(plain); await p.waitForTimeout(250); assert.equal(await list.count(), 0); await is(plain, 'ordinary colons are left alone');
    await empty();
  };

  await p.goto(base + '/dev.html?seed&as=teacher');
  await p.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await p.waitForTimeout(500);

  // ------------------------------------------------------------------ a lesson
  const T = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks } : {}) }), P = (...content) => ({ type: 'paragraph', content });
  const old = { type: 'doc', content: [P(T('An old icon '), { type: 'icon', attrs: { name: 'thumbsup', tone: 'accent' } }, T(' and an emoji 🎉 and one we have no picture of 🐙.')), P()] };
  await p.evaluate(async (task) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts'), at = `classes/${d.classId}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(JSON.parse(localStorage.getItem('mockfs')))) if (k.startsWith(at)) await fs.deleteDoc(fs.doc({}, k));
    await addTask(d.classId, d.itemId, 0, 'task', task);
  }, { title: 'Good news 🎉', instructions: 'Read it 😀', content: old });
  const lesson = `${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`;
  await p.goto(lesson).catch(() => p.goto(lesson));
  await p.locator('.task-row').first().click(); await p.locator('.task-frame').first().waitFor();
  // At rest a task is as learners see it.
  const rest = p.locator('.lesson-task-surface__preview'), three = async (sel) => { const d = await drawn(sel); return d === '👍 ours,🎉 ours,🐙' || d; };
  await until(() => three('.lesson-task-surface__preview p e-moji'), 'as learners see it: the old icon and the emoji are ours; one with no picture is the character');
  await until(async () => (await drawn('.task-row e-moji')) === '🎉 ours' || drawn('.task-row e-moji'), 'in the title of the task');
  const LES = '#under-test';
  for (let i = 0; i < 40 && !(await p.locator('.task-frame .ProseMirror:not(.instr-editor)').first().isVisible()); i++) { if (await rest.isVisible()) await rest.click({ position: { x: 8, y: 8 } }); await p.waitForTimeout(500); }
  await p.evaluate(() => { [...document.querySelectorAll('.task-frame .ProseMirror:not(.instr-editor)')].find((x) => x.getClientRects().length).id = 'under-test'; });
  const inLesson = (f, arg) => p.evaluate(`(${f})(document.querySelector('${LES}').editor, ${JSON.stringify(arg ?? null)})`);
  await until(() => three(`${LES} e-moji`), 'the same while it is being written');
  await until(async () => (await drawn('.instr-editor e-moji')) === '😀 ours' || drawn('.instr-editor e-moji'), 'and in the instruction');
  assert.equal(await p.locator(`${LES} .emo-node e-moji`).getAttribute('aria-label'), 'Thumbs up');
  step('an old icon and an emoji are drawn as ours in a lesson');

  // On paper: pictures in the page, with the character as their words; one with no picture is the character.
  const paper = await p.evaluate(async (content) => {
    const [{ flattenTask }, { worksheetHtml }] = await Promise.all([import('/src/lib/worksheet.ts'), import('/src/lib/worksheetHtml.ts')]);
    return worksheetHtml('Good news 🎉', [{ kind: 'task', task: flattenTask({ title: 'Good news 🎉', instructions: 'Read it 😀', content }) }], { header: true, key: false, paper: 'A4', columns: 1, origin: location.origin });
  }, old);
  assert.ok(/<img class="e-pic" src="[^"]*\/emoji\/1f44d\.svg[^"]*" alt="👍"/.test(paper) && /alt="🎉"[^>]*> and one we have no picture of 🐙/.test(paper) && paper.includes('<title>Good news 🎉</title>'), 'our pictures on paper');
  if (SHOTS) {
    const jpg = await p.evaluate(async (html) => (await (await import('/src/lib/pdfMake.ts')).worksheetPictures(html, { max: 1, pixelRatio: 2 })).pages[0], paper);
    mkdirSync(SHOTS, { recursive: true }); writeFileSync(`${SHOTS}/sheet-in-a-pdf.jpg`, Buffer.from(jpg.split(',')[1], 'base64'));
  }
  step('on paper');

  const empty = async () => { await inLesson((e) => { e.chain().focus().setContent({ type: 'doc', content: [{ type: 'paragraph' }] }).run(); }); };
  await p.locator(LES).first().click(); await empty(); await p.waitForTimeout(300);
  await rules(() => inLesson((e) => e.getText()), empty);
  // The “/” menu, a gap, and words that are a link.
  await kb.type('/'); await p.locator('.slash-float, .slash-menu').first().waitFor(); await kb.press('Escape'); await empty();
  await kb.type('I ___'); await until(async () => (await p.locator(`${LES} .gap-node, ${LES} [data-gap], ${LES} .gap`).count()) > 0, 'three underscores still make a gap'); await kb.press('Escape'); await empty();
  step('the colon list, signs, Undo and what is left alone, in a lesson');

  // Pasted from somewhere else: characters, and a picture with the emoji as its words.
  const paste = (html, text) => p.evaluate(([sel, html, text]) => { const d = new DataTransfer(); if (html) d.setData('text/html', html); d.setData('text/plain', text); document.querySelector(sel).dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, [LES, html, text]);
  await paste('', 'From a chat 😀'); await until(async () => (await inLesson((e) => e.getText())).includes('From a chat 😀'), 'pasted'); await until(async () => (await drawn(`${LES} e-moji`)) === '😀 ours' || drawn(`${LES} e-moji`), 'a pasted emoji is ours');
  await empty();
  await paste('<p>Hi <img alt="👏" src="https://example.invalid/x.png"> all</p>', 'Hi 👏 all'); await until(async () => { const t = (await inLesson((e) => e.getText())).trim(); return t === 'Hi 👏 all' || t; }, 'an emoji that was a picture');
  step('pasting');

  // The picker: words, arrows, Enter, the skin tone, groups.
  await empty();
  const openPicker = async () => { await p.locator('.toolbar').getByRole('button', { name: 'Emoji', exact: true }).first().click(); await p.locator('.em-pop [role="option"]').first().waitFor(); };
  const pop = p.locator('.em-pop'), find = pop.getByRole('combobox', { name: 'Find an emoji' }), cell = pop.getByRole('option');
  await openPicker(); await inside(pop, 'the picker');
  assert.ok(await cell.count() < 120, 'only the rows in sight are drawn');
  await until(() => find.evaluate((e) => e === document.activeElement), 'the search has the focus');
  await shot('picker-lesson');
  await axe('.em-pop', 'the picker is accessible');
  await pop.getByRole('button', { name: 'Animals and nature' }).click(); await pop.getByRole('option', { name: 'Monkey face' }).waitFor();
  await pop.getByRole('radio', { name: 'Medium', exact: true }).click();
  await find.fill('zzqq'); await pop.getByRole('status').getByText('No emoji with that name. Try another word.').waitFor();
  await find.fill('thumbs'); await until(async () => (await cell.first().getAttribute('aria-label')) === 'Thumbs up', 'searching');
  assert.equal(await cell.first().innerText(), '👍🏽', 'in the skin tone chosen');
  await kb.press('ArrowRight'); assert.equal(await pop.locator('[aria-selected="true"]').getAttribute('aria-label'), await cell.nth(1).getAttribute('aria-label')); await kb.press('ArrowLeft');
  await kb.press('Enter');
  await until(async () => { const t = (await inLesson((e) => e.getText())).trim(); return t === '👍🏽' || t; }, 'picked'); assert.equal(await pop.count(), 0, 'it closes');
  assert.ok(await p.locator(LES).evaluate((e) => e === document.activeElement), 'and the cursor is back in the text');
  await openPicker(); assert.equal(await pop.locator('.em-cap').first().innerText(), 'Recently used'); assert.equal(await cell.first().getAttribute('aria-label'), 'Thumbs up'); assert.equal(await pop.getByRole('radio', { name: 'Medium', exact: true }).getAttribute('aria-checked'), 'true', 'the tone is remembered');
  await pop.getByRole('radio', { name: 'No skin tone' }).click();
  await kb.press('Escape'); await until(async () => (await pop.count()) === 0, 'Escape closes the picker');
  step('the picker');
  if (SHOTS) {
    await inLesson((e, c) => { e.commands.setContent(c); e.commands.focus('end'); }, { type: 'doc', content: [P(T('Well done, everyone 👏 🎉 Your stories were great 😀')), P(T('For next time ✍️ read the text on page 12 and bring one question. '))] });
    await kb.type(':smi'); await list.waitFor(); await shot('colon-lesson'); await kb.press('Escape');
  }

  // ------------------------------------------------------------------ a Collab document
  await p.goto(base + '/archive').catch(() => p.goto(base + '/archive'));
  await p.locator('text=+ New').first().click({ timeout: 120000 });
  await p.click('[role=menuitem]:has-text("Collab document")'); await p.waitForURL(/\/doc\//);
  const ready = () => p.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor, null, { timeout: 120000 });
  await ready(); await p.waitForLoadState('networkidle').catch(() => {}); await p.reload(); await ready();
  await p.locator('.cd-host .ProseMirror').click(); await p.waitForTimeout(1200);
  const inDoc = (f) => p.evaluate(`(${f})(document.querySelector('.cd-host .ProseMirror').editor)`);
  const clear = async () => { await inDoc((e) => { e.chain().focus().clearContent().run(); }); await p.waitForTimeout(600); };
  await rules(() => inDoc((e) => e.getText()), clear);
  await kb.type('Seen by everyone 😀'); await until(async () => (await drawn('.cd-host .ProseMirror e-moji')) === '😀 ours' || drawn('.cd-host .ProseMirror e-moji'), 'ours in a document');
  assert.equal(await inDoc((e) => JSON.stringify(e.getJSON()).includes('Seen by everyone 😀')), true, 'the document holds the character');
  step('the same in a Collab document');

  // ------------------------------------------------------------------ a chat
  await p.evaluate(() => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), at = Date.now() - 60000;
    fs['chats/emoji'] = { members: ['teacher1', 'teacher2'], names: { teacher1: 'Arda', teacher2: 'Sofia' }, roles: { teacher1: 'teacher', teacher2: 'teacher' }, kind: 'dm', createdBy: 'teacher1', at, lastAt: at + 200, last: { id: 'one', text: 'Hi 😀', name: 'Sofia', by: 'teacher2' } };
    const msg = (text, extra) => ({ by: 'teacher2', name: 'Sofia', role: 'teacher', at: at + 100, text, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, blocks: 0, mentions: [], ...extra });
    fs['chats/emoji/msgs/one'] = msg('Your class was great today 😀', { reactions: { thumbsup: ['teacher2'], '🎉': ['teacher2'] } });
    localStorage.setItem('mockfs', JSON.stringify(fs));
  });
  await p.goto(base + '/people?c=emoji');
  const CHAT = '.chat-box .ProseMirror';
  await p.locator(CHAT).click(); await p.waitForTimeout(800);
  await until(async () => { const d = await drawn('.bub e-moji'); return (d.startsWith('😀 ours,👍 ours,🎉 ours')) || d; }, 'a message, an old reaction and a new one');
  const inChat = (f) => p.evaluate(`(${f})(document.querySelector('${CHAT}').editor)`);
  await rules(() => inChat((e) => e.getText()), () => inChat((e) => { e.chain().focus().clearContent().run(); }));
  await kb.type('See you tomorrow :wav'); await list.waitFor(); await inside(list, 'the list over the chat box'); await axe('.emoji-menu', 'the list is accessible'); await shot('colon-chat');
  await kb.press('Enter'); await until(async () => (await inChat((e) => e.getText())) === 'See you tomorrow 👋', 'Enter chooses, it doesn’t send');
  await kb.type(' <3'); await kb.press('Enter');
  await until(() => p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, m]) => k.startsWith('chats/emoji/msgs/') && m.text === 'See you tomorrow 👋 ❤️')), 'sent, with the heart');
  step('a chat');

  // Reactions: one of the quick ones, and one from the picker.
  const theirs = p.locator('.bub:not(.mine)').first();
  await theirs.hover(); await theirs.getByRole('button', { name: 'React', exact: true }).click(); await theirs.locator('.bub-emo button').nth(1).click();
  await theirs.hover(); await theirs.getByRole('button', { name: 'React', exact: true }).click(); await theirs.getByRole('button', { name: 'More emoji' }).click(); await cell.first().waitFor(); await inside(pop, 'the picker by a message');
  await find.fill('clap'); await until(async () => (await cell.first().getAttribute('aria-label')) === 'Clapping hands', 'found'); await kb.press('Enter');
  await until(() => p.evaluate(() => { const r = JSON.parse(localStorage.getItem('mockfs'))['chats/emoji/msgs/one'].reactions; return (r.love?.[0] === 'teacher1' && (r['👏'] ?? r.clap)?.[0] === 'teacher1') || r; }), 'both are kept');
  await until(async () => { const n = await theirs.locator('.bub-react').count(); return n === 4 || n; }, 'four reactions');
  await shot('chat-reactions');
  step('reactions');
  // A phone's width: both stay on the screen.
  await p.setViewportSize({ width: 390, height: 700 }); await p.goto(base + '/people?c=emoji'); await p.locator(CHAT).click(); await p.waitForTimeout(600);
  await kb.type('A long line of words that ends far to the right :smi'); await list.waitFor(); await p.waitForTimeout(300); await inside(list, 'the list on a phone'); await shot('colon-chat-phone'); await kb.press('Escape');
  // There a message opens its own sheet, and all the emoji are a sheet from below too.
  const below = p.locator('.pho-sheet').last(); await theirs.locator('.bub-box').click(); await below.getByRole('button', { name: 'More emoji' }).click();
  await p.locator('.em-sheet [role="option"]').first().waitFor(); await p.waitForTimeout(400); await inside(p.locator('.em-sheet'), 'the picker on a phone'); await shot('picker-chat-phone'); await kb.press('Escape');
  await p.setViewportSize({ width: 1440, height: 900 });
  step('on a phone');

  // ------------------------------------------------------------------ the class notebook
  await p.goto(`${base}/class/${demo.classId}`); await p.getByRole('button', { name: 'Class notebook' }).click(); await p.locator('.cnb-sheet').waitFor({ timeout: 60000 }); await p.waitForTimeout(500);
  const sheet = await p.locator('.cnb-sheet').boundingBox();
  await p.mouse.click(sheet.x + 80, sheet.y + 160); await p.locator('.cnb-note .ProseMirror').waitFor(); await p.waitForTimeout(300);
  const inNote = (f) => p.evaluate(`(${f})(document.querySelector('.cnb-note .ProseMirror').editor)`);
  await rules(() => inNote((e) => e.getText()), async () => { await inNote((e) => { e.chain().focus().clearContent().run(); }); await p.waitForTimeout(600); });
  step('a class notebook');

  // ------------------------------------------------------------------ a plain box of several lines
  await p.goto(`${base}/class/${demo.classId}`); await p.getByText('Discussion', { exact: true }).first().waitFor(); await p.waitForTimeout(500);
  await p.evaluate(() => { const t = document.createElement('textarea'); t.id = 'plain'; t.rows = 4; t.style.cssText = 'position:fixed;left:40px;bottom:12px;width:300px;z-index:99'; document.body.append(t); t.focus(); });
  await rules(() => p.locator('#plain').inputValue(), async () => { await p.locator('#plain').press('Control+a'); await kb.press('Delete'); });
  // One-line boxes are left as they are.
  await p.evaluate(() => { const t = document.createElement('input'); t.id = 'line'; t.style.cssText = 'position:fixed;left:400px;bottom:12px;z-index:99'; document.body.append(t); t.focus(); });
  await kb.type('Title :) :smile: :smi'); await p.waitForTimeout(300); assert.equal(await p.locator('#line').inputValue(), 'Title :) :smile: :smi'); assert.equal(await list.count(), 0);
  step('a comment box, and a one-line box left alone');
  // Names, titles and everything else the app shows comes the same way.
  await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')), k = Object.keys(fs).find((k) => /^classes\/[^/]+$/.test(k)); fs[k].name = 'B1 Evening 🎉'; localStorage.setItem('mockfs', JSON.stringify(fs)); });
  await p.goto(base + '/classes'); await until(async () => (await drawn('main e-moji, #root e-moji')).includes('🎉 ours') || drawn('#root e-moji'), 'a class name');
  step('a class name');

  assert.deepEqual(errors, []);
  console.log('Emoji: passed.');
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid); } catch { /* stopped */ }
}
