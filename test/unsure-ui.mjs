// A teacher who is unsure with computers: what she deletes comes back, what is said about a lesson is true, and the page
// helps when a password is wrong or the letters are large. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { ANSWERS } from '../functions/schwa/answers.js';
import { follow, rested } from './schwa-journeys.mjs';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const pic = async (p, name) => { if (process.env.SMOKE_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${name}.png` }); } };
const read = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
const change = (p, path, d) => p.evaluate(async ([path, d]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, path), d); }, [path, d]);
const menu = (p, name) => p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name, exact: true });
const rows = (p) => p.locator('.task-list .task-row');
const words = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
/** A lesson file of hers, with three tasks. */
const file = (p, title = 'The railway garden') => p.evaluate(async ([title, body]) => {
  const { newSharedDoc } = await import('/src/lib/sharedDocs.ts'), { doc, setDoc } = await import('/test/mock/firestore.ts');
  const id = await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'lesson', title, '', { standaloneLesson: true });
  for (const [n, t] of ['Before you read', 'The railway garden', 'Talk about it'].entries()) await setDoc(doc({}, `sharedDocs/${id}/tasks/t${n}`), { kind: 'task', title: t, instructions: 'Read it.', order: n * 10, hidden: false, locked: false, content: body });
  return id;
}, [title, words('The garden is beside the old railway.')]);

async function back(s, BASE, axe) {
  const { p, demo: d } = s, id = await file(p), step = ANSWERS.find((a) => a.id === 'task-back');
  for (const [where, url] of [['a lesson in My Files', `${BASE}/doc/${id}`], ['a class lesson', `${BASE}/class/${d.classId}/lesson/${d.itemId}`]]) {
    await p.goto(url); await rows(p).nth(1).waitFor({ timeout: 60000 });
    const first = rows(p).nth(1), count = await rows(p).count(), title = (await first.innerText()).split('\n').map((x) => x.trim()).filter((x) => x.length > 2)[0];
    await first.click({ button: 'right' }); await p.getByRole('menuitem', { name: /^Delete/ }).first().click();
    const sure = p.getByRole('dialog').getByRole('button', { name: /^Delete/ }); if (await sure.waitFor({ timeout: 2500 }).then(() => true, () => false)) await sure.click();
    await until(p, `${where}: the task didn’t go`, async () => (await rows(p).count()) < count);
    // At once, and where Schwa says: File, then Recently deleted.
    await menu(p, 'File').click(); const row = p.getByRole('menuitem', { name: /^Recently deleted/ }); await row.waitFor({ timeout: 4000 }); await pic(p, where === 'a class lesson' ? '1-file-menu-class' : '1-file-menu');
    await p.keyboard.press('Escape'); await row.waitFor({ state: 'detached' });
    assert.equal(await follow(p, step.show, step.q), '', `${where}: Show me`); await rested(p); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    await p.reload(); await rows(p).first().waitFor({ timeout: 60000 }); await menu(p, 'File').click(); await p.getByRole('menuitem', { name: /^Recently deleted/ }).click();
    const bin = p.getByRole('dialog', { name: 'Recently deleted' }), line = bin.getByRole('listitem').filter({ hasText: title }); await line.waitFor(); await axe(p, 'Recently deleted'); await pic(p, where === 'a class lesson' ? '1-bin-class' : '1-bin');
    await line.getByRole('button', { name: /^Restore/ }).click(); await line.waitFor({ state: 'detached' }); await p.keyboard.press('Escape'); await until(p, `${where}: the task isn’t back`, async () => (await rows(p).count()) === count);
  }
}

async function onPaper(s, BASE, axe) {
  const { p, demo: d } = s, at = `classes/${d.classId}/items/${d.itemId}`; await change(p, at, { type: 'lesson', mode: 'printouts', hidden: false });
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); const seen = p.getByRole('button', { name: /^Learners see only the title/ }); await seen.waitFor({ timeout: 60000 });
  assert.equal(await p.getByText('Learners can see this').count(), 0); await seen.click();
  await p.getByRole('menuitem', { name: 'Hide from learners' }).waitFor(); await axe(p, 'Who sees a lesson on paper'); await pic(p, '2-title-only');
  await p.getByRole('menuitem', { name: /^Let learners open the lesson/ }).click(); await p.getByRole('button', { name: /^Learners can see this/ }).waitFor(); assert.equal((await read(p, at)).mode, 'devices');
  // Undo brings the paper back, and the words with it.
  await p.locator('.undo-toast').getByRole('button', { name: 'Undo' }).click(); await seen.waitFor(); await seen.click(); await p.getByRole('menuitem', { name: 'Hide from learners' }).click(); await p.getByRole('button', { name: /^Hidden from learners/ }).waitFor(); assert.equal((await read(p, at)).hidden, true);
}

async function carryOn(s, BASE) {
  const { p, demo: d } = s, id = await file(p, 'Older lesson'), at = `classes/${d.classId}/items/${d.itemId}`; await file(p, 'Newer lesson');
  const named = async () => (await p.locator('.hm-rows li').first().innerText()), home = async () => { await p.goto(`${BASE}/`); await p.locator('.hm-rows li').first().waitFor({ timeout: 60000 }); };
  await p.evaluate((id) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(fs)) if (/^sharedDocs\/[^/]+$/.test(k)) v.updatedAt = { __ts: Date.now() - (k.endsWith(id) ? 9 : 2) * 864e5 }; localStorage.mockfs = JSON.stringify(fs); }, id);
  await home(); // not a reload: the first page's address may still be the one that fills the database again
  // Looking at a lesson isn't work.
  const body = p.locator('.frame-body .ProseMirror:visible').first(), write = async () => { const edit = p.getByRole('button', { name: 'Edit task', exact: true }); if (await edit.isVisible()) await edit.click(); await body.click({ timeout: 60000 }); }; await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await rows(p).nth(3).waitFor({ timeout: 60000 }); await p.waitForTimeout(2500); assert.equal((await read(p, at)).worked, undefined, 'opening it counted as work');
  // Every write of the lesson's record is counted: many words, one of them.
  await p.evaluate((k) => { window.__n = 0; let was = JSON.stringify(JSON.parse(localStorage.mockfs)[k].worked); setInterval(() => { const now = JSON.stringify(JSON.parse(localStorage.mockfs)[k].worked); if (now !== was) window.__n++; was = now; }, 50); }, at);
  await rows(p).nth(3).click(); await p.waitForTimeout(700); await write(); for (let n = 0; n < 6; n++) { await p.keyboard.type('more words '); await p.waitForTimeout(700); }
  await until(p, 'the change wasn’t noted', async () => (await read(p, at)).worked?.by === 'teacher1'); await p.waitForTimeout(2500); assert.equal(await p.evaluate(() => window.__n), 1, 'more than one write');
  const title = (await read(p, at)).title; await home(); await until(p, 'the class lesson isn’t first', async () => (await named()).includes(title)); await pic(p, '3-carry-on');
  await p.goto(`${BASE}/doc/${id}`); await rows(p).nth(1).waitFor({ timeout: 60000 }); await p.waitForTimeout(700); await write(); await p.keyboard.type('One more line. '); await p.waitForTimeout(4000); await home(); await until(p, 'the file isn’t first', async () => (await named()).includes('Older lesson'));
}

// Only the date moves on, as it does for a teacher who was away. Its timers are the browser's own.
async function monthAway(s, BASE) {
  const later = (days) => { const D = Date, off = days * 864e5; globalThis.Date = new Proxy(D, { construct: (t, a) => (a.length ? new t(...a) : new t(D.now() + off)), apply: () => new D(D.now() + off).toString(), get: (t, k) => (k === 'now' ? () => D.now() + off : Reflect.get(t, k)) }); };
  for (const days of [30, 45]) {
    const ctx = await s.ctx.browser().newContext({ storageState: await s.ctx.storageState() }), p = await ctx.newPage(), crashed = []; p.on('pageerror', (e) => crashed.push(e.message));
    await p.goto(`${BASE}/dev.html?as=teacher`); await p.waitForFunction(() => window.__mockDone); await ctx.addInitScript(later, days);
    await p.goto(`${BASE}/`); await p.getByRole('heading', { name: 'Carry on with' }).or(p.getByRole('heading', { level: 1 })).first().waitFor({ timeout: 60000 }); await p.goto(`${BASE}/classes`); await p.getByText(s.demo.name ?? 'Demo class').first().waitFor({ timeout: 60000 });
    const out = await ctx.browser().newContext(), q = await out.newPage(); await out.addInitScript(later, days); await q.goto(`${BASE}/signin`); await q.getByLabel(/email/i).first().waitFor({ timeout: 60000 }); assert.deepEqual(crashed, []); await out.close(); await ctx.close();
  }
}

async function wrongPassword(s, BASE, axe) {
  const ctx = await s.ctx.browser().newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: Number(process.env.SMOKE_SCALE) || 1 }), p = await ctx.newPage(); await p.goto(`${BASE}/signin`);
  const email = p.getByRole('textbox', { name: /email/i }).first(); await email.waitFor({ timeout: 60000 }); await email.fill('ruth@example.com');
  const box = p.getByLabel('Password', { exact: true }), show = p.getByRole('button', { name: 'Show the password' }); if (!(await box.isVisible())) await p.keyboard.press('Enter'); await box.waitFor();
  assert.equal(await box.getAttribute('type'), 'password'); await box.fill('Gardn1964'); await box.press('Enter'); await p.getByRole('alert').first().waitFor();
  const picked = () => box.evaluate((e) => document.activeElement === e && e.selectionStart === 0 && e.selectionEnd === e.value.length);
  await until(p, 'the wrong password isn’t selected', picked); await show.click(); assert.equal(await box.getAttribute('type'), 'text'); await axe(p, 'A wrong password'); await pic(p, '5-wrong-password');
  await p.getByRole('button', { name: 'Hide the password' }).click(); await box.focus(); await box.press('Control+a'); await p.keyboard.type('Garden1964'); assert.equal(await box.inputValue(), 'Garden1964'); await ctx.close();
}

async function largest(s, BASE, axe) {
  const { p } = s, id = await file(p); await change(p, 'users/teacher1', { textSize: 'XL' }); await change(p, `sharedDocs/${id}`, { ltype: 'lesson', mode: 'printouts' });
  for (const mode of ['paper', 'screen']) {
    if (mode === 'screen') await change(p, `sharedDocs/${id}`, { mode: 'devices' });
    await p.goto(`${BASE}/doc/${id}`); await rows(p).nth(1).waitFor({ timeout: 60000 }); await rows(p).nth(1).click(); const title = p.locator('.task-title-row > .task-title').first(); await until(p, 'the second task is open', async () => (await title.inputValue()) === 'The railway garden'); await p.waitForTimeout(800);
    for (const width of [1300, 1024, 900]) { await p.setViewportSize({ width, height: 900 }); await p.waitForTimeout(500); const [wide, inside] = await title.evaluate((e) => [e.scrollWidth, e.clientWidth]); assert.ok(wide <= inside + 1, `${mode}, ${width}: the title needs ${wide}, and has ${inside}`); const [a, b] = [await title.boundingBox(), await p.locator('.task-title-row .aid-add').boundingBox()]; assert.ok(b.x >= a.x + a.width - 1 || b.y >= a.y + a.height - 1, `${mode}, ${width}: Add a tag is over the title`); if (width === 1024) await pic(p, `6-title-${mode}`); }
    await p.setViewportSize({ width: 1300, height: 900 });
  }
  await axe(p, 'The largest text'); await p.getByRole('button', { name: /^Account/ }).first().click(); await p.getByRole('menuitem', { name: 'Text size and reading' }).click(); await p.getByText('This changes the tasks in lessons.').waitFor(); await axe(p, 'Your menu, with the text sizes');
  // The arrow keys go from size to size and choose, in a menu too.
  await p.getByRole('menuitemradio', { name: 'Extra large' }).press('ArrowLeft'); await p.getByRole('menuitemradio', { name: 'Large', exact: true, checked: true }).waitFor(); await pic(p, '6-text-size');
}

async function email(s, BASE) {
  const { p } = s, id = await file(p); await p.goto(`${BASE}/doc/${id}`); const box = p.locator('.frame-body .ProseMirror').first(); await box.waitFor({ timeout: 60000 });
  const paste = (text) => box.evaluate((e, text) => { const data = new DataTransfer(); data.setData('text/plain', text); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); }, text);
  const clear = async () => { await box.click(); await p.keyboard.press('Control+a'); await p.keyboard.press('Delete'); await p.waitForTimeout(200); }, lines = () => box.locator('p').allInnerTexts().then((l) => l.map((x) => x.trim()).filter(Boolean));
  const mail = '> Please bring these on Friday, because the museum is a long walk from\n> the station and it may rain:\n>\n> * a warm coat\n> * your lunch\n> * a pencil';
  await clear(); await paste(mail); await until(p, 'the lines aren’t joined', async () => (await lines())[0] === 'Please bring these on Friday, because the museum is a long walk from the station and it may rain:'); assert.deepEqual(await box.locator('li').allInnerTexts().then((l) => l.map((x) => x.trim())), ['a warm coat', 'your lunch', 'a pencil']); await pic(p, '7-email');
  // One Undo: what was pasted, as it came.
  await p.keyboard.press('Control+z'); assert.equal((await lines())[1], '> the station and it may rain:'); assert.equal(await box.locator('li').count(), 0);
  await clear(); await paste('I wandered lonely as a cloud\nThat floats on high o’er vales and hills,\nWhen all at once I saw a crowd,'); assert.equal((await lines()).length, 3);
}

async function asking(s, BASE, axe) {
  const { p, demo: d } = s; await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await rows(p).first().waitFor({ timeout: 60000 });
  const find = async (q) => { await p.keyboard.press('Escape'); await p.locator('body').click({ position: { x: 2, y: 2 } }).catch(() => {}); await p.keyboard.press('Control+k'); const box = p.getByRole('combobox', { name: 'Search ELT Suite' }); await box.waitFor(); await box.fill(q); return box; }, win = p.getByRole('dialog', { name: /Schwa/ });
  const box = await find('help'); await p.getByRole('option', { name: /^Help: ask about ELT Suite/ }).waitFor(); await axe(p, 'Search for help'); await pic(p, '8-search-help'); await until(p, 'Help isn’t first', () => p.getByRole('option').first().innerText().then((t) => t.startsWith('Help'))); await box.press('Enter'); await win.waitFor(); await p.keyboard.press('Escape'); await win.waitFor({ state: 'detached' });
  for (const [q, title, says] of [['bigger letters', 'How do I make the text bigger?', 'To make everything bigger'], ['print one page', 'How do I print only one page?', 'This page beside Pages'], ['send a lesson to one learner', 'How do I send a lesson to one learner?', 'type the learner’s name']]) { await find(q); await p.getByRole('option', { name: title }).click(); await win.getByText(says).waitFor(); if (q === 'print one page') await pic(p, '8-schwa-print'); await p.keyboard.press('Escape'); await win.waitFor({ state: 'detached' }); }
  // Share: a learner's name isn't “not found”.
  await menu(p, 'File').click(); await p.getByRole('menuitem', { name: 'Share…' }).click(); const share = p.getByRole('dialog').last(); await share.getByRole('combobox').first().fill('Mia'); await share.getByText(/^Mia Chan is a learner in/).waitFor(); await axe(p, 'Share, a learner’s name'); await pic(p, '8-share-learner'); await share.getByText('Only people you add').waitFor();
  await share.getByRole('button', { name: 'Copy to another class…' }).click(); await p.getByRole('dialog', { name: /Copy/ }).waitFor(); await p.keyboard.press('Escape');
}

async function onePage(s, BASE, axe) {
  const { p, demo: d } = s; await s.ctx.addInitScript(() => { window.print = () => { window.__printed = document.querySelectorAll('.page').length; }; });
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await rows(p).first().waitFor({ timeout: 60000 }); await menu(p, 'File').click(); await p.getByRole('menuitem', { name: 'Print…' }).click();
  await p.getByText(/^Page 1 of \d+$/).waitFor({ timeout: 60000 }); await p.getByRole('button', { name: 'Next page' }).click(); await p.getByText(/^Page 2 of/).waitFor(); await p.getByRole('radio', { name: 'This page' }).click(); await p.getByText('Page 2', { exact: true }).waitFor(); await axe(p, 'Print one page'); await pic(p, '8-print-page');
  const [out] = await Promise.all([p.context().waitForEvent('page'), p.getByRole('button', { name: 'Print', exact: true }).click()]); await out.waitForFunction(() => window.__laidOut, null, { timeout: 60000 }); assert.equal(await out.locator('.page').count(), 1); assert.match(await out.locator('.page .pn').first().innerText(), /2/); await out.close();
}

export const unsureJourneys = {
  'A deleted task is in Recently deleted at once, in My Files and in a class, and Schwa leads to it': back,
  'A lesson on paper says that learners see only the title, and how to let them open it': onPaper,
  'Carry on with: the last real change in a task counts, with few writes': carryOn,
  'A teacher who was away for a month gets in': monthAway,
  'A wrong password is selected, and can be shown': wrongPassword,
  'The largest text: a task’s title has its line, and Text size says what it changes': largest,
  'Text pasted from an email becomes paragraphs and lists, and one Undo brings the plain text back': email,
  'Search knows help, and Share knows a learner’s name': asking,
  'Print: only the page in the preview': onePage,
};
