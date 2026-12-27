// Comments in a real browser with Firebase simulated (test/mock): the conversation opens on its words in a Collab
// document, a lesson file, a live lesson and a training video. Two people at once, somebody who can only look, a phone,
// dark, the keyboard, and what a screen reader is told.
// Run: node test/comments-ui.mjs (COMMENTS_PORT to change the port, COMMENTS_BASE for a server that is already there).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const port = process.env.COMMENTS_PORT || '5379', base = process.env.COMMENTS_BASE || 'http://127.0.0.1:' + port;
const server = process.env.COMMENTS_BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
const until = async (f, what) => { let got; for (let i = 0; i < 80; i++) { got = await f(); if (got === true) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what + ': ' + JSON.stringify(got)); };
const say = (t) => console.log('ok  ' + t);
let browser;
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), errors = [];
  const page = async () => { const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.setDefaultNavigationTimeout(180000); p.on('pageerror', (e) => errors.push(e.message)); return p; };
  const d = await page();
  await d.goto(base + '/dev.html?seed&as=teacher&colleagues');
  await d.waitForFunction(() => !!window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const demo = await d.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  const ready = async (p) => { await p.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor, null, { timeout: 120000 }); await p.waitForTimeout(800); };
  const as = async (uid) => { const p = await page(); await p.goto(base + '/404.html').catch(() => {}); await p.evaluate((u) => { const a = JSON.parse(localStorage.mockauth), x = JSON.parse(localStorage.mockfs)['users/' + u]; if (!a[u]) { a[u] = { uid: u, email: x.email, displayName: x.displayName }; localStorage.mockauth = JSON.stringify(a); } sessionStorage.setItem('mockuid', u); }, uid); return p; };
  const pop = (p) => p.locator('.cx-pop'), write = (p) => p.locator('.cx-pop textarea');
  /** Where the open conversation is: whole inside the window, and clear of its words. */
  const place = (p, words) => p.evaluate((words) => {
    const e = document.querySelector('.cx-pop'); if (!e) return 'none open';
    const r = e.getBoundingClientRect(), lines = [...document.querySelectorAll(words)].flatMap((x) => [...x.getClientRects()]);
    if (!lines.length) return 'no words';
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return 'out of the window';
    return lines.some((l) => l.left < r.right - 1 && l.right > r.left + 1 && l.top < r.bottom - 1 && l.bottom > r.top + 1) ? 'over its words' : true;
  }, words);

  /** No face stands on the words: how far the worst one reaches past the longest line. */
  const facesClear = (p, host) => p.evaluate((host) => {
    const r = document.createRange(), ends = [...document.querySelectorAll(host)].filter((e) => e.getClientRects().length).flatMap((e) => { r.selectNodeContents(e); return [...r.getClientRects()].filter((b) => b.width && b.height < 60).map((b) => b.right); });
    const faces = [...document.querySelectorAll('.cx-dot > :first-child')].map((e) => e.getBoundingClientRect()); if (!faces.length || !ends.length) return 'nothing to look at';
    const over = Math.max(...ends) - Math.min(...faces.map((f) => f.left)); return over <= .5 && faces.every((f) => f.right <= innerWidth) ? true : `${Math.round(over)} px over the words`;
  }, host);

  // 1. A document.
  const id = await d.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Demo Teacher' }, 'doc', 'Markets'));
  await d.goto(`${base}/doc/${id}`); await ready(d);
  const editor = (p, f, arg) => p.evaluate(`(${f})(document.querySelector('.cd-host .ProseMirror').editor, ${JSON.stringify(arg ?? null)})`);
  await editor(d, (e) => { const P = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] }); e.commands.setContent({ type: 'doc', content: [P('First words of the page.'), ...Array.from({ length: 30 }, (_, i) => P(`Paragraph ${i + 1}. Markets are places where people meet as well as shop, and stallholders know their customers by name.`))] }); });
  const choose = (p, words) => editor(p, (e, w) => { let at = -1; e.state.doc.descendants((n, pos) => { if (at < 0 && n.isText && n.text.includes(w)) at = pos + n.text.indexOf(w); }); e.commands.focus(); e.commands.setTextSelection({ from: at, to: at + w.length }); e.commands.scrollIntoView(); }, words);
  const tops = () => d.evaluate(() => [...document.querySelectorAll('.cd-host .ProseMirror > *')].map((e) => Math.round(e.getBoundingClientRect().height * 10 + e.offsetTop)).join());
  const before = await tops();
  await choose(d, 'Paragraph 4'); await d.waitForTimeout(300); await d.getByRole('button', { name: 'Add a comment', exact: true }).click(); await write(d).waitFor(); await d.waitForTimeout(400);
  assert.equal(await d.evaluate(() => document.activeElement?.tagName), 'TEXTAREA', 'the cursor is in the new comment');
  await d.keyboard.type('Half a thought'); await d.keyboard.press('Escape'); await until(async () => (await pop(d).count()) === 0, 'Esc puts it away');
  await d.getByRole('button', { name: 'Your comment, not sent yet' }).click(); assert.equal(await write(d).inputValue(), 'Half a thought', 'unsent words are kept');
  await write(d).fill('Could this be simpler?'); await d.keyboard.press('Enter'); await until(async () => (await d.locator('.cd-host .cm-mark').count()) > 0, 'the words are lit');
  for (const n of [1, 9, 17, 30]) { await d.keyboard.press('Escape'); await choose(d, `Paragraph ${n}.`); await d.waitForTimeout(200); await d.getByRole('button', { name: 'Add a comment', exact: true }).click(); await write(d).fill('Number ' + n); await d.keyboard.press('Enter'); await d.waitForTimeout(500); }
  await d.keyboard.press('Escape');
  for (const size of [[1440, 900], [1000, 620], [820, 560]]) {
    await d.setViewportSize({ width: size[0], height: size[1] }); await d.waitForTimeout(900); assert.equal(await facesClear(d, '.cd-host .ProseMirror > p'), true, 'faces at ' + size);
    for (const one of await d.evaluate(() => [...new Set([...document.querySelectorAll('.cd-host .cm-mark')].map((e) => e.dataset.comment))])) {
      const words = d.locator(`.cd-host [data-comment="${one}"]`).first(); await words.scrollIntoViewIfNeeded(); await d.waitForTimeout(150); await words.click(); await pop(d).waitFor(); await d.waitForTimeout(500);
      assert.equal(await place(d, `.cd-host [data-comment="${one}"]`), true, `${await words.innerText()} at ${size}`); await d.keyboard.press('Escape'); await d.waitForTimeout(150);
    }
  }
  await d.setViewportSize({ width: 1440, height: 900 }); await d.waitForTimeout(500);
  assert.equal(await tops(), before, 'no words of the document moved');
  say('a conversation opens clear of its words, whole in the window, at every size, and moves nothing');

  // Moved with the pointer and the arrow keys, it never leaves the window; a press outside closes it.
  await d.locator('.cd-host .cm-mark').first().click(); await pop(d).waitFor(); await d.waitForTimeout(300);
  const grip = pop(d).getByRole('button', { name: /^Move this conversation/ }), g = await grip.boundingBox();
  await d.mouse.move(g.x + 20, g.y + 6); await d.mouse.down(); await d.mouse.move(-400, 1400, { steps: 5 }); await d.mouse.up(); await d.waitForTimeout(200);
  const whole = async () => { const b = await pop(d).boundingBox(); return b.x >= 0 && b.y >= 0 && b.x + b.width <= 1440 && b.y + b.height <= 900; };
  assert.ok(await whole(), 'dragged far away, it stays whole in the window');
  await grip.focus(); const x0 = (await pop(d).boundingBox()).x; for (let i = 0; i < 5; i++) await d.keyboard.press('ArrowRight'); assert.ok((await pop(d).boundingBox()).x >= x0 + 60, 'the arrow keys move it'); assert.ok(await whole());
  await write(d).fill('Kept as well'); await d.mouse.click(60, 700); await until(async () => (await pop(d).count()) === 0, 'a press outside closes it');
  await d.locator('.cd-host .cm-mark').first().click(); assert.equal(await write(d).inputValue(), 'Kept as well'); await write(d).fill('');
  say('it can be moved, it closes with a press outside, and unsent words are kept');

  // Somebody else at the same time: they see each other write, answer, react and name each other.
  await d.evaluate(async (id) => { const f = await import('/test/mock/firestore.ts'), r = f.doc({}, 'sharedDocs', id), members = { 't-kofi': { role: 'comment', name: 'Kofi Mensah', kind: 'teacher' }, 't-amira': { role: 'view', name: 'Amira Haddad', kind: 'teacher' } }; await f.updateDoc(r, { members, memberIds: Object.keys(members) }); }, id);
  const first = await d.locator('.cx-dot').first().getAttribute('data-note'), k = await as('t-kofi');
  await k.goto(`${base}/doc/${id}?comment=${first}`); await ready(k); await pop(k).waitFor(); assert.match(await pop(k).innerText(), /Number 1/, 'a link to a comment opens it');
  await k.waitForTimeout(400); await write(k).click(); await k.keyboard.type('I can'); await until(async () => /Kofi is writing/.test(await pop(d).innerText()), 'Kofi is seen writing');
  await k.keyboard.type(' make it'); await k.keyboard.press('Enter'); await until(async () => /I can make it/.test(await pop(d).innerText()), 'the answer arrives');
  await pop(k).getByRole('button', { name: 'React', exact: true }).first().click(); await pop(k).locator('[aria-label=Reactions] button').first().click(); await until(async () => (await pop(d).locator('.cx-re button[aria-label*="Kofi"], button[aria-label*="Kofi"]').count()) > 0, 'the reaction arrives');
  await write(d).fill(''); await write(d).pressSequentially('Thanks @Ko'); await d.keyboard.press('Tab'); assert.equal((await write(d).inputValue()).trim(), 'Thanks @Kofi Mensah'); await d.keyboard.press('Enter');
  await until(() => d.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).some(([key, v]) => /\/msgs\//.test(key) && v.mentions?.includes('t-kofi') && v.text.includes('?comment='))), 'Kofi gets a message about it');
  // Their own words are theirs to change, nobody else’s.
  assert.equal(await pop(k).locator('.cx-one').first().getByRole('button', { name: 'More options' }).count(), 1);
  await pop(k).locator('.cx-one', { hasText: 'I can make it' }).hover(); await pop(k).locator('.cx-one', { hasText: 'I can make it' }).getByRole('button', { name: 'More options' }).click(); await k.locator('.ctx-item', { hasText: 'Edit' }).click();
  await k.waitForTimeout(200); await k.keyboard.press('Control+a'); await k.keyboard.type('I will make it'); await k.keyboard.press('Enter'); await until(async () => /I will make it/.test(await pop(d).innerText()), 'the change arrives');
  const axeCode = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  const axe = async (p, what) => { await p.addScriptTag({ content: axeCode }); assert.deepEqual(await p.evaluate(async () => (await window.axe.run({ include: [['.cx-layer']] }, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)), [], what); };
  await axe(d, 'the open conversation'); await d.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await d.waitForTimeout(300); await axe(d, 'in dark'); await d.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await pop(d).getByRole('button', { name: /^Mark as done/ }).click(); await until(async () => (await d.locator('.cx-dot').count()) === 4, 'marked as done, it leaves the page');
  await d.getByRole('button', { name: 'Undo', exact: true }).last().click(); await until(async () => (await d.locator('.cx-dot').count()) === 5, 'and Undo brings it back');
  await k.close();
  say('two people see each other write, answer, react, name and change their own words; done and Undo');

  // Somebody who can only look reads them from the list and can write nothing.
  const a = await as('t-amira'); await a.goto(`${base}/doc/${id}`); await ready(a);
  assert.equal(await a.locator('.cx-dot').count(), 0, 'the page is clean for them');
  await a.getByRole('button', { name: 'Comments and suggestions', exact: true }).click(); await a.locator('.cx-row-go').first().click(); await pop(a).waitFor();
  assert.equal(await write(a).count(), 0); assert.equal(await pop(a).getByRole('button', { name: /React$|^Mark as done/ }).count(), 0); await a.close();
  say('somebody who can only look reads them, and nothing more');

  // On a phone: at the foot of the screen, with whole faces at the edge.
  await d.setViewportSize({ width: 390, height: 844 }); await d.waitForTimeout(700); await d.keyboard.press('Escape');
  await d.locator('.cx-dot').first().scrollIntoViewIfNeeded(); await d.waitForTimeout(300);
  const face = await d.locator('.cx-dot').first().evaluate((b) => { const r = b.getBoundingClientRect(), f = b.firstElementChild.getBoundingClientRect(), t = document.querySelector('.cd-host .ProseMirror > p').getBoundingClientRect(); return { press: Math.min(r.width, r.height), whole: f.right <= innerWidth - 1, clear: f.left >= t.right }; });
  assert.deepEqual(face, { press: 30, whole: true, clear: true }, 'the face is whole, clear of the words, and 30 px to press');
  await d.locator('.cx-dot').first().click(); await d.locator('.cx-foot').waitFor(); await d.waitForTimeout(700);
  assert.ok(await d.evaluate(() => { const f = document.querySelector('.cx-foot').getBoundingClientRect(), w = document.querySelector('.cd-host .cm-mark').getBoundingClientRect(); return f.bottom <= innerHeight + 1 && w.bottom <= f.top && document.documentElement.scrollWidth <= innerWidth; }), 'its words stay in sight above it');
  await axe(d, 'on a phone'); await d.keyboard.press('Escape'); await d.setViewportSize({ width: 1440, height: 900 });
  say('on a phone it opens at the foot of the screen');

  /** Deleted from its conversation: it goes at once, with no question, and Undo brings it back as it was. */
  const away = async (p, words, what, kept) => {
    const was = await kept(); if (!(await pop(p).count())) await p.locator('.cx-dot').first().click();
    await pop(p).locator('.cx-one', { hasText: words }).hover(); await pop(p).locator('.cx-one', { hasText: words }).getByRole('button', { name: 'More options' }).click(); await p.locator('.ctx-item').getByText('Delete', { exact: true }).click();
    const said = p.locator('.undo-toast', { hasText: `Deleted the ${what}.` }); await said.waitFor(); assert.equal(await p.locator('.ask-scrim').count(), 0); assert.equal(await p.locator('.cx-one', { hasText: words }).count(), 0);
    await until(async () => JSON.stringify(await kept()) !== JSON.stringify(was), 'it is taken out'); assert.ok(!JSON.stringify(await kept()).includes(words), 'nothing it said is left there');
    return async () => { await said.getByRole('button', { name: 'Undo' }).click(); await said.waitFor({ state: 'detached' }); assert.deepEqual(await kept(), was, 'back as it was'); };
  };
  const keptIn = (path) => () => d.evaluate((path) => Object.fromEntries(Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(path)).sort()), path);

  // 2. A lesson file: on the words of a task, and it finds them after an edit.
  const lesson = await d.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Demo Teacher' }, 'lesson', 'Markets'));
  await d.goto(`${base}/doc/${lesson}`); const task = d.locator('.ProseMirror[aria-label=Task]').first(); await task.waitFor({ timeout: 90000 }); await d.waitForTimeout(1200);
  await task.click(); await d.keyboard.type('Every Friday the whole town comes, and the whole town eats. They stay until it is dark, and then they all go home along the river with their empty boats, and talk about the food.'); await d.waitForTimeout(1500);
  const pick = (w, k = 0) => d.evaluate(([w, k]) => { const e = document.querySelector('.ProseMirror[aria-label=Task]').editor; let at = -1, n = 0; e.state.doc.descendants((x, p) => { if (x.isText) for (let i = x.text.indexOf(w); i >= 0; i = x.text.indexOf(w, i + 1)) if (n++ === k) at = p + i; }); e.commands.focus(); e.commands.setTextSelection({ from: at, to: at + w.length }); }, [w, k]);
  await pick('the whole town', 1); await d.locator('.cx-add').click(); await write(d).fill('Say it once.'); await d.keyboard.press('Enter'); await d.locator('.cx-dot').waitFor();
  for (const w of [1440, 1200, 1024]) { await d.setViewportSize({ width: w, height: 900 }); await d.waitForTimeout(900); assert.equal(await facesClear(d, '.ProseMirror[aria-label=Task] > p, .lesson-task-surface__preview p'), true, 'faces in a lesson at ' + w); }
  await d.setViewportSize({ width: 1440, height: 900 }); await d.waitForTimeout(600);
  const lit = () => d.locator('.cx-lit').first().evaluate((e) => Math.round(e.getBoundingClientRect().left)), at = await lit(); await d.keyboard.press('Escape');
  await pick('Friday'); await d.keyboard.type('Fri'); await until(async () => (await lit()) < at - 10, 'its light follows its words');
  await d.getByRole('button', { name: /^Comments/ }).first().click(); await d.locator('.cx-row-go').first().click(); await pop(d).waitFor(); await d.waitForTimeout(500); assert.equal(await place(d, '.cx-lit'), true, 'a row leads to the words');
  await (await away(d, 'Say it once.', 'comment', keptIn(`sharedDocs/${lesson}/comments/`)))(); await d.locator('.cx-dot').waitFor();
  say('a lesson file: comments on the words of a task');

  // 3. A live lesson: what the class sees, and what only teachers see.
  const words = 'the whole town';
  const live = await d.evaluate(async ({ demo }) => { const { addTask } = await import('/src/lib/tasks.ts'); void addTask; const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'classes', demo.classId, 'items', demo.itemId, 'tasks', 'river'), { kind: 'task', hidden: false, locked: false, order: 91, title: 'The river', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Every Friday the whole town comes to eat.' }] }] } }); return 'river'; }, { demo });
  const teach = async (p) => { await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?task=${live}`); await p.locator('.mode-btn').click(); await p.getByRole('menuitemradio', { name: /Teaching/ }).click(); await p.getByRole('group', { name: 'Teaching tools' }).waitFor(); await p.waitForTimeout(700); };
  const mark = (p) => p.evaluate((w) => { const el = document.querySelector('.frame-body [data-bk]'), k = document.createTreeWalker(el, 4); for (let n = k.nextNode(); n; n = k.nextNode()) { const i = n.data.indexOf(w); if (i < 0) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + w.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r); el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); return; } }, words);
  await teach(d); await mark(d); await d.locator('.ann-tools').getByRole('button', { name: /omment/ }).first().click(); await write(d).fill('Why the whole town?'); await d.locator('.cx-pop .cx-who-sees').click(); await d.locator('.cx-pop .cx-send').click(); await d.locator('.cx-dot').waitFor();
  const m = await page(); await m.goto(base + '/dev.html?as=Mia'); await m.waitForFunction(() => !!window.__mockDone); await m.goto(`${base}/learn/${demo.itemId}?task=${live}`); await m.locator('.task-frame').first().waitFor(); await m.waitForTimeout(900);
  assert.equal(await m.locator('.cx-dot').count(), 0, 'a comment only teachers see is not on the learner’s page');
  if (!(await pop(d).count())) await d.locator('.cx-dot').click(); await d.locator('.cx-pop .cx-who-sees').click(); await m.locator('.cx-dot').waitFor(); assert.equal(await facesClear(m, '.frame-body [data-bk]'), true, 'faces in a live lesson'); await m.locator('.cx-dot').click(); await write(m).fill('Because everyone is hungry.'); await m.keyboard.press('Enter');
  await until(async () => /everyone is hungry/.test(await pop(d).innerText()), 'the learner’s answer arrives'); assert.equal(await pop(m).getByRole('button', { name: /^Delete|^Mark as done/ }).count(), 0);
  const back = await away(d, 'Why the whole town?', 'comment', keptIn(`classes/${demo.classId}/annotations/`)); await until(async () => (await m.locator('.cx-dot, .cx-pop').count()) === 0, 'it goes from the learner’s page too');
  await back(); await d.locator('.cx-dot').waitFor(); await m.locator('.cx-dot').waitFor(); if (!(await pop(m).count())) await m.locator('.cx-dot').click(); assert.match(await pop(m).innerText(), /Why the whole town\?[\s\S]*everyone is hungry/);
  say('a live lesson: the class answers what it can see');

  // 4. A training video: a comment at a moment, and an answer to it.
  await d.evaluate(async (demo) => {
    const n = 8000 * 12, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, x) => [...x].forEach((c, i) => (b[o + i] = c.charCodeAt(0))); w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44); let x = ''; b.forEach((q) => (x += String.fromCharCode(q)));
    const { setDoc, doc, updateDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'classes', demo.classId, 'media', 'talk'), { kind: 'link', url: 'data:audio/wav;base64,' + btoa(x), duration: 12, size: 0, title: 'The first lesson', public: true }); await updateDoc(doc({}, 'classes', demo.classId), { kind: 'training' });
    await setDoc(doc({}, 'classes', demo.classId, 'items', demo.itemId, 'tasks', 'watch'), { kind: 'task', hidden: false, locked: false, order: 92, title: 'Watch', content: { type: 'doc', content: [{ type: 'media', attrs: { media: 'talk', kind: 'audio', title: 'The first lesson', scriptMode: 'none', notes: true } }] } });
    await setDoc(doc({}, 'classes', demo.classId, 'ttnotes', 'talk', 'c', 'old'), { by: 'someone', name: 'Leo Wong', t: 7, text: 'Saved before this release', at: 1 });
  }, demo);
  await m.goto(`${base}/learn/${demo.itemId}?task=watch`); await m.locator('.tn .cx-row').waitFor(); assert.match(await m.locator('.tn .cx-row').innerText(), /Saved before this release[\s\S]*At 0:07/, 'an older comment is still there, with its moment');
  await m.locator('.tn .cx-row-go').click(); await write(m).fill('I agree.'); await m.keyboard.press('Enter'); await until(async () => /I agree\./.test(await pop(m).innerText()), 'an answer stays with its moment');
  assert.equal(await m.locator('.tn .cx-row').count(), 1);
  await (await away(m, 'I agree.', 'reply', keptIn(`classes/${demo.classId}/ttnotes/`)))(); assert.match(await pop(m).innerText(), /Saved before this release[\s\S]*I agree\./);
  say('a training video: comments at its moments');
  assert.deepEqual(errors, []);
  console.log('Comments passed.');
} finally { await browser?.close(); if (server) try { process.kill(-server.pid); } catch { /* gone */ } }
