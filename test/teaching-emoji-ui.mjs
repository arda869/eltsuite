// Our own teaching emoji and the whole set of pictures, in a real browser with Firebase simulated: a teacher picks one
// in a chat, reacts with one and finds “lost”; copies and files have the words; a learner sees them but is not offered
// the staffroom ones; only the pictures in sight are fetched, and never one for a flag.
// Run: node test/teaching-emoji-ui.mjs (EMOJI_PORT to change the port; SHOTS=<folder> for pictures at 2x)
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { strFromU8, unzipSync } from 'fflate';
import { TEACHING } from '../functions/emoji/teaching.js';

const port = process.env.EMOJI_PORT || '5362', base = 'http://127.0.0.1:' + port, SHOTS = process.env.SHOTS, by = (id) => TEACHING.find((e) => e.id === 'teaching-' + id).char;
const LOST = by('im-lost'), GOT = by('got-it'), MARKING = by('marking'), PRIVATE = /[\uee10-\ueeff]/;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
const until = async (f, what) => { let got; for (let i = 0; i < 100; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };
const NONE = /\/emoji\/[^/]+\.(svg|json)/;
const step = (s) => console.log('ok', s);
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: SHOTS ? 2 : 1 }), errors = [], asked = [], failed = [];
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  const p = await ctx.newPage(), kb = p.keyboard;
  p.setDefaultTimeout(120000); p.setDefaultNavigationTimeout(180000); p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/emoji/')) { asked.push(u.pathname.slice(7)); if (!r.ok() || (u.pathname.endsWith('.svg') && !/svg/.test(r.headers()['content-type'] ?? ''))) failed.push(u.pathname); } });
  const shot = async (name, clip) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(500); await p.screenshot({ timeout: 180000, path: `${SHOTS}/${name}.png`, ...(clip ? { clip } : {}) }); } };
  const pop = p.locator('.em-pop'), find = pop.getByRole('combobox', { name: 'Find an emoji' }), cell = pop.getByRole('option'), CHAT = '.chat-box .ProseMirror';
  const drawn = (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => [e.textContent, getComputedStyle(e).backgroundImage.includes('/emoji/')]), sel);
  const allOurs = (sel) => until(async () => { const d = (await drawn(sel)).filter(([, ours]) => !ours); return !d.length || d; }, 'our pictures in ' + sel);

  await p.goto(base + '/dev.html?seed&as=teacher');
  await p.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await p.evaluate(({ LOST, classId }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), at = Date.now() - 60000;
    const chat = (id, other, name, role) => {
      fs['chats/' + id] = { members: ['teacher1', other], names: { teacher1: 'Arda', [other]: name }, roles: { teacher1: 'teacher', [other]: role }, kind: 'dm', createdBy: 'teacher1', at, lastAt: at + 900, ...(role === 'learner' ? { classId } : {}), last: { id: 'three', text: 'Sorry ' + LOST, name, by: other } };
      const msg = (n, text, extra) => { fs[`chats/${id}/msgs/${n}`] = { by: other, name, role, at: at + 100 * Object.keys(fs).length % 800, text, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, blocks: 0, mentions: [], ...extra }; };
      msg('one', 'Your class was great today 😀 👩🏽‍🏫 🫱🏻‍🫲🏿 See you in 🇬🇧 or 🏴‍☠️', { at: at + 100, reactions: { thumbsup: [other], '🎉': [other] } });
      msg('two', 'I finished the reading ❤️', { at: at + 200 });
      msg('three', 'Sorry ' + LOST, { at: at + 300 });
    };
    chat('emoji', 'teacher2', 'Sofia', 'teacher');
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, { LOST, classId: demo.classId });
  await p.goto(base + '/people?c=emoji'); await p.locator(CHAT).click();
  await until(async () => { const d = await drawn('.bub e-moji'); return d.length >= 7 && d.every(([t, ours]) => ours === !/🇬🇧|🏴‍☠️/u.test(t)) || d; }, 'old messages have the new pictures, and a flag is the device’s own');
  assert.equal(await p.locator('.bub e-moji.own').first().getAttribute('aria-label'), 'I’m lost');
  step('old messages');

  // The picker by the chat: Teaching first, and only what is in sight is fetched.
  const open = async () => {
    const tool = p.locator('.chat').getByRole('button', { name: 'Emoji', exact: true }).first();
    if (!(await tool.isVisible())) { await p.locator('.chat-box').getByRole('button', { name: 'Add', exact: true }).click(); await p.locator('[role^=menuitem]', { hasText: 'Show formatting' }).click(); await p.locator('.chat-editor .toolbar').waitFor(); for (const x of ['.tb-more-arrow:not(.on)', '.tb-more-tools:not(.on)']) if (await p.locator('.chat-editor ' + x).isVisible()) await p.locator('.chat-editor ' + x).click(); }
    await tool.click(); await cell.first().waitFor(); };
  const before = asked.length; await open(); await allOurs('.em-pop .em-cell e-moji'); await allOurs('.em-pop .em-tones e-moji');
  assert.equal(await pop.locator('.em-cap').first().innerText(), 'Teaching'); assert.equal(await cell.first().getAttribute('aria-label'), 'Good try');
  assert.equal(await pop.getByRole('option', { name: 'Marking' }).count(), 1, 'a teacher is offered the staffroom ones');
  assert.ok(asked.length - before < 140, 'only the rows in sight are fetched: ' + (asked.length - before));
  const box = async () => { const b = await pop.boundingBox(); return { x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16 }; };
  await shot('picker-and-chat');
  for (const g of ['Teaching', 'Faces', 'People', 'Animals and nature', 'Food and drink', 'Travel and places', 'Activities', 'Things', 'Signs', 'Flags']) {
    await pop.getByRole('button', { name: g, exact: true }).click();
    await until(async () => (await pop.locator('.em-groups [aria-current]').getAttribute('aria-label')) === g, g);
    if (g !== 'Flags') await until(async () => (await p.evaluate(() => { const l = document.querySelector('.em-list').getBoundingClientRect(); return [...document.querySelectorAll('.em-cell e-moji')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom && !getComputedStyle(e).backgroundImage.includes('/emoji/'); }).map((e) => e.textContent); })).filter((c) => g !== 'Signs' || c !== '🏁').length === 0, 'every one is ours in ' + g);
    else assert.ok((await drawn('.em-cell e-moji')).some(([, ours]) => !ours));
    if (SHOTS) await shot('picker-' + g.toLowerCase().replace(/ /g, '-'), await box());
  }
  // From top to bottom: it draws only the rows in sight, and keeps up.
  const scroll = () => p.evaluate(async () => { const l = document.querySelector('.em-list'); let worst = 0, late = 0, n = 0, last = performance.now(); for (let y = 0; y < l.scrollHeight; y += 200) { l.scrollTop = y; await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); worst = Math.max(worst, now - last); if (now - last > 50) late++; n++; last = now; } return { worst: Math.round(worst), late, frames: n, cells: document.querySelectorAll('.em-cell').length }; });
  const slow = await scroll(), again = await scroll(); assert.ok(slow.cells < 120, 'cells ' + slow.cells); console.log('   scrolling the whole list, a new row of pictures each frame:', JSON.stringify(slow), 'and again:', JSON.stringify(again));
  await p.waitForTimeout(800); assert.deepEqual(failed, [], 'no request fails'); assert.equal(asked.filter((a) => /^1f[13]f?[ef4].*(1f1|1f3f4)|^1f1[ef]\w-1f1/.test(a)).length, 0, 'none for a flag');
  // The skin tones, two people too.
  await pop.getByRole('radio', { name: 'Medium dark' }).click(); await find.fill('handshake'); await until(async () => (await cell.first().innerText()) === '🤝🏾', 'in the tone chosen'); await allOurs('.em-pop .em-cell e-moji');
  await pop.getByRole('radio', { name: 'No skin tone' }).click();
  step('the picker');

  await find.fill('lost'); await until(async () => (await cell.first().getAttribute('aria-label')) === 'I’m lost', 'found by its name'); await kb.press('Enter');
  const inChat = (f) => p.evaluate(`(${f})(document.querySelector('${CHAT}').editor)`);
  await until(async () => (await inChat((e) => e.getText())) === LOST, 'picked'); await allOurs(CHAT + ' e-moji');
  await kb.type(' and :got_i'); await p.locator('.emoji-menu').getByRole('option', { name: 'Got it' }).waitFor(); await kb.press('Enter');
  await kb.type(' :coffee_first:'); await until(async () => { const t = await inChat((e) => e.getText()); return t === `${LOST} and ${GOT} ${by('coffee-first')}` || t; }, 'by its short name');
  // A copy has the words, and gives the emoji back here.
  await kb.press('Control+a'); await kb.press('Control+c');
  const clip = await p.evaluate(async () => { const [i] = await navigator.clipboard.read(); return Promise.all(['text/plain', 'text/html'].map(async (t) => (await i.getType(t)).text())); });
  assert.equal(clip[0].trim(), '(I’m lost) and (Got it) (Coffee first)'); assert.ok(clip[1].includes('(Got it)') && !PRIVATE.test(clip[1]), clip[1]);
  await kb.press('Delete'); await kb.press('Control+v'); await until(async () => { const t = await inChat((e) => e.getText()); return t === `${LOST} and ${GOT} ${by('coffee-first')}` || t; }, 'pasted back');
  await p.getByRole('button', { name: 'Send', exact: true }).click();
  await until(() => p.evaluate((w) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, m]) => k.startsWith('chats/emoji/msgs/') && m.text === w), `${LOST} and ${GOT} ${by('coffee-first')}`), 'sent');
  step('picked, typed, copied, pasted and sent');

  // A reaction.
  const theirs = p.locator('.bub:not(.mine)').first();
  const react = async (word, name) => { await theirs.hover(); await theirs.getByRole('button', { name: 'React', exact: true }).click(); await theirs.getByRole('button', { name: 'More emoji' }).click(); await find.fill(word); await until(async () => (await cell.first().getAttribute('aria-label')) === name, name); await kb.press('Enter'); };
  await react('got it', 'Got it'); await react('marking', 'Marking');
  await until(() => p.evaluate(([a, b]) => { const r = JSON.parse(localStorage.getItem('mockfs'))['chats/emoji/msgs/one'].reactions; return (r[a]?.[0] === 'teacher1' && r[b]?.[0] === 'teacher1') || r; }, [GOT, MARKING]), 'kept'); await allOurs('.bub-react e-moji');
  await p.mouse.move(2, 400); await shot('chat');
  await p.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await open(); await allOurs('.em-pop .em-cell e-moji'); assert.ok(await p.evaluate(() => { const r = document.querySelector('.em-groups'); return r.scrollWidth <= r.clientWidth; }), 'the tabs fit, with Recently used'); await pop.getByRole('button', { name: 'Teaching', exact: true }).click(); await shot('chat-dark'); await kb.press("Escape"); await p.evaluate(() => { delete document.documentElement.dataset.theme; });
  step('reactions');

  // Files made from a document with one in it: the words, in each.
  const files = await p.evaluate(async (GOT) => {
    const doc = { type: 'doc', content: [{ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Well done ' + GOT }] }, { type: 'paragraph', content: [{ type: 'text', text: `Yes${GOT}` }] }] }, bytes = async (b) => [...new Uint8Array(await b.arrayBuffer())];
    const [x, w, f, h] = await Promise.all([import('/src/collab/export.ts'), import('/src/lib/worksheet.ts'), import('/src/lib/worksheetHtml.ts'), import('/src/emoji/pictures.ts')]);
    await h.loadHave();
    const task = w.flattenTask({ title: 'A ' + GOT, instructions: 'Read ' + GOT, content: doc });
    return { doc: await bytes(await x.docxBlob(doc, 'Title ' + GOT, x.EXPORT_DEFAULT, null)), lesson: await bytes(await w.lessonDocx('Title ' + GOT, [{ kind: 'task', task }], { header: true, key: false, paper: 'A4', columns: 1, origin: location.origin })), print: h.emojiHtml(x.docBodyHtml(doc, 'Title ' + GOT, x.EXPORT_DEFAULT)), pdf: await bytes(new Blob([await (await import('/src/lib/folderExport.ts')).htmlToPdf(x.docBodyHtml(doc, 'Title ' + GOT, x.EXPORT_DEFAULT), null, undefined, 'Title ' + GOT)])), paper: f.worksheetHtml('Title ' + GOT, [{ kind: 'task', task }], { header: true, key: false, paper: 'A4', columns: 1, origin: location.origin }) };
  }, GOT);
  for (const k of ['doc', 'lesson']) { const zip = unzipSync(new Uint8Array(files[k])), all = Object.keys(zip).filter((n) => n.endsWith('.xml')).map((n) => strFromU8(zip[n])).join(''); assert.ok(all.includes('(Got it)') && !PRIVATE.test(all), 'Word: ' + k); }
  for (const k of ['print', 'paper']) assert.ok(/<img class="e-pic" src="[^"]*ee17\.svg[^"]*" alt="\(Got it\)"/.test(files[k]) && !PRIVATE.test(files[k]), k);
  if (SHOTS) writeFileSync(`${SHOTS}/document.pdf`, new Uint8Array(files.pdf)); assert.equal(Buffer.from(files.pdf.slice(0, 5)).toString(), '%PDF-');
  assert.equal(await p.evaluate((g) => { const was = document.title, a = document.createElement('a'); document.title = 'Unit ' + g; a.download = g + '.csv'; const now = [document.title, a.download]; document.title = was; return now.join(); }, GOT), 'Unit (Got it),(Got it).csv');
  step('Word, print and PDF, a file’s name and the tab’s');

  // A plain box of several lines has the words.
  await p.evaluate(() => { const t = document.createElement('textarea'); t.id = 'plain'; t.style.cssText = 'position:fixed;left:40px;bottom:12px;width:300px;height:80px;z-index:9999'; document.body.append(t); t.focus(); });
  await kb.type('Yes :got_it:'); await until(async () => (await p.locator('#plain').inputValue()) === 'Yes (Got it)' || p.locator('#plain').inputValue(), 'the words in a plain box');
  step('a plain box');

  // With no pictures to be had, the words are on the page, never an empty box.
  await p.route(NONE, (r) => r.abort()); await p.goto(base + '/people?c=emoji'); await p.locator('.bub e-moji.own').first().waitFor();
  await until(async () => (await p.evaluate(() => getComputedStyle(document.querySelector('.bub e-moji.own'), '::before').content)) === '"(Got it)"', 'its words with no picture'); await until(() => p.evaluate(() => [...document.querySelectorAll('.bub e-moji.own')].filter((e) => e.getBoundingClientRect().width < parseFloat(getComputedStyle(e).fontSize) * 2.5).length === 0), 'whole, not cut off'); await shot('no-pictures');
  await p.unroute(NONE); step('without the pictures');

  // A learner sees them all, and is offered all but the staffroom ones, also from “Recently used” on a shared computer.
  const name = await p.evaluate(({ words, classId }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), [path, u] = Object.entries(fs).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && v.classId === classId), key = u.learnerId, at = Date.now() - 50000;
    fs['chats/mine'] = { members: ['teacher1', key], names: { teacher1: 'Arda', [key]: u.displayName }, roles: { teacher1: 'teacher', [key]: 'learner' }, kind: 'dm', createdBy: 'teacher1', classId, at, lastAt: at, last: { id: 'one', text: words, name: 'Arda', by: 'teacher1' } };
    fs['chats/mine/msgs/one'] = { by: 'teacher1', name: 'Arda', role: 'teacher', at, text: words, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] }, blocks: 0, mentions: [], reactions: { [words.at(-1)]: ['teacher1'] } };
    localStorage.setItem('mockfs', JSON.stringify(fs)); localStorage.setItem('ll.emoji.recent', words.at(-1) + ' 😀');
    return u.displayName;
  }, { words: 'I am still ' + MARKING, classId: demo.classId });
  await p.goto(base + '/dev.html?as=' + encodeURIComponent(name)); await p.waitForFunction(() => !!window.__mockDone, null, { timeout: 180000 });
  await p.goto(base + '/messages?c=mine'); await p.locator(CHAT).click(); await until(async () => (await p.locator('.bub e-moji.own').count()) === 2 || p.locator('.bub e-moji.own').count(), 'a learner sees a staffroom one'); await allOurs('.bub e-moji');
  await open();
  assert.equal(await pop.locator('.em-cap').first().innerText(), 'Recently used'); assert.equal(await pop.getByRole('option', { name: 'Marking' }).count(), 0, 'not in the ones used last');
  await pop.getByRole('button', { name: 'Teaching', exact: true }).click(); await pop.getByRole('option', { name: 'Irregular verb' }).waitFor(); await shot('picker-learner');
  for (const e of TEACHING.filter((x) => x.staff)) { await find.fill(e.name); await p.waitForTimeout(80); assert.equal(await pop.getByRole('option', { name: e.name, exact: true }).count(), 0, e.name); }
  await kb.press('Escape'); await p.locator(CHAT).click(); await kb.type(':marking: :lost:'); await until(async () => { const t = await inChat((e) => e.getText()); return t === ':marking: ' + LOST || t; }, 'nor by its short name');
  step('a learner is not offered the staffroom ones');
  assert.deepEqual(errors, []);
  console.log('Teaching emoji: passed.');
} finally {
  await browser?.close();
  try { process.kill(-server.pid); } catch { /* stopped */ }
}
