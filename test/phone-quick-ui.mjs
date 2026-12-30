// What makes the phone's pages feel like an app, counted and never timed: a press answers while the finger is still down, the
// place pressed is lit before its page is there, a page seen before comes back with its things (no waiting screen, though the
// database is far away) and at its place, a page that slides in is never held back, and a long chat opens with its newest
// messages. Firebase is simulated.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const port = process.env.QUICK_PORT || '5211', base = `http://localhost:${port}`, LAG = 1500;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let i = 0; i < 240; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p);
  p.setDefaultTimeout(90000);
  const crashes = []; p.on('pageerror', (e) => crashes.push(e.message));
  await p.addInitScript(() => {
    // Every waiting screen that has been on the page, and every slide, with whether it was held back.
    window.waits = []; window.slides = [];
    const look = () => { for (const e of document.querySelectorAll('.loader, .boot, .opening')) if (!e.closest('[data-leaving], .cs-wait') && e.getBoundingClientRect().height && !window.waits.includes(e)) window.waits.push(e); };
    new MutationObserver(look).observe(document, { childList: true, subtree: true });
    const real = document.startViewTransition?.bind(document);
    if (real) document.startViewTransition = (turn) => real(() => { const said = turn?.(); window.slides.push(said instanceof Promise ? 'held' : 'free'); return said; });
  });
  await p.goto(base + '/?seed&colleagues', { timeout: 180000 }); await p.waitForFunction(() => window.__mockDone, null, { timeout: 180000 });
  // A chat longer than a phone's screen.
  const C = await p.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('mockfs')), now = Date.now(), chat = 'dm_quick';
    all[`chats/${chat}`] = { members: ['teacher1', 'teacher2'], names: { teacher1: 'Me', teacher2: 'Quick Colleague' }, roles: { teacher1: 'teacher', teacher2: 'teacher' }, classId: null, createdBy: 'teacher2', kind: 'dm', at: now - 9e6, lastAt: now, last: { by: 'teacher2', name: 'Quick Colleague', text: 'Message 79' }, seen: { teacher1: now + 1, teacher2: now } };
    for (let i = 0; i < 80; i++) all[`chats/${chat}/msgs/m${i}`] = { by: i % 3 ? 'teacher2' : 'teacher1', name: 'Quick Colleague', role: 'teacher', at: now - (80 - i) * 60000, text: `Message ${i}`, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: `Message ${i}` }] }] }, blocks: 0, mentions: [] };
    localStorage.setItem('mockfs', JSON.stringify(all)); sessionStorage.setItem('mockuid', 'teacher1');
    return `/class/${JSON.parse(localStorage.getItem('mockdemo')).classId}`;
  });
  const at = (path) => p.waitForFunction((x) => location.pathname === x, path), place = (k) => p.locator('.pho-bar .pho-place', { hasText: k });
  const still = async () => { await p.waitForFunction(() => document.documentElement.dataset.slide === undefined); await p.waitForTimeout(300); };
  const down = async (l) => { const b = await l.boundingBox(), q = { x: b.x + Math.min(b.width / 2, 90), y: b.y + b.height / 2, id: 1 }; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [q] }); return q; };
  const up = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const held = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(document.querySelectorAll('[data-held]').length))));

  // Each page once, with everything near, so that all of it has been seen.
  await p.goto(base + '/'); await place('Classes').waitFor(); await p.locator('a[href*="/class/"]').first().waitFor();
  await place('Classes').tap(); await at('/classes'); await p.locator(`a[href$="${C}"]`).first().waitFor();
  const row = p.locator(`a[href$="${C}"]`).first();

  // The finger is down: it shows at once, and a finger that goes on to scroll takes it back.
  const q = await down(row); assert.equal(await held(), 1, 'A row under a finger doesn’t look pressed.');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...q, y: q.y - 30 }] }); assert.equal(await held(), 0, 'A finger that scrolls leaves the row pressed.'); await up(); await p.waitForTimeout(500);
  assert.equal(new URL(p.url()).pathname, '/classes', 'A finger that scrolled opened a class.');

  await row.scrollIntoViewIfNeeded(); await row.tap(); await at(C); await p.locator('#root a[href*="/lesson/"]').first().waitFor(); await still();
  assert.deepEqual(await p.evaluate(() => window.slides), ['free'], 'A class doesn’t slide in, or its slide is held back.');
  await p.goBack(); await at('/classes'); await still();
  await place('People').tap(); await at('/people'); await p.getByText('Message 79').first().waitFor();
  await place('Home').tap(); await at('/'); await p.waitForTimeout(1500);

  // Now the database is far away: what has been seen comes from memory.
  await p.evaluate((lag) => { sessionStorage.setItem('mockfs-lag', String(lag)); window.waits.length = 0; window.slides.length = 0; }, LAG);
  const lit = p.evaluate(() => new Promise((r) => { const look = new MutationObserver(() => { const on = document.querySelector('.pho-place.on')?.textContent; if (on?.includes('Classes')) { look.disconnect(); r(location.pathname); } }); look.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true }); }));
  await place('Classes').tap(); assert.equal(await lit, '/', 'The place pressed is lit only when its page is there.');
  await at('/classes'); await row.waitFor();
  await p.evaluate(() => window.scrollTo(0, 120)); await p.waitForTimeout(200);
  const from = await p.evaluate(() => Math.round(window.scrollY));
  await row.scrollIntoViewIfNeeded(); await row.tap(); await at(C); await p.locator('#root a[href*="/lesson/"]').first().waitFor(); await still();
  await p.goBack(); await at('/classes'); await row.waitFor(); await still();
  if (from) assert.ok(await p.evaluate(() => window.scrollY) > 0, 'Classes opens at its top again after Back.');
  await place('Home').tap(); await at('/'); await p.locator('a[href*="/class/"]').first().waitFor();
  await place('People').tap(); await at('/people'); await p.getByText('Message 79').first().waitFor();
  assert.equal(await p.evaluate(() => window.waits.map((e) => e.className + ' ' + e.textContent).join(', ')), '', 'A page seen before showed that it was loading.');
  assert.ok((await p.evaluate(() => window.slides)).every((x) => x === 'free'), 'A slide was held back.');
  await p.evaluate(() => sessionStorage.removeItem('mockfs-lag'));

  // The phone's own Back: the page says that it heard while it is still there, and only then goes. Closing what is open over
  // the page is not leaving it.
  await place('Home').tap(); await at('/'); await p.locator('a[href*="/class/"]').first().waitFor(); await place('Classes').tap(); await at('/classes'); await row.waitFor();
  const dims = () => p.evaluate(() => { window.dims = []; new MutationObserver(() => { if (document.documentElement.dataset.leaves !== undefined) window.dims.push(document.querySelector('#root > *')?.className ?? ''); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-leaves'] }); });
  await dims(); const page = await p.evaluate(() => document.querySelector('#root > *').className);
  await p.goBack(); await at('/'); await p.locator('a[href*="/class/"]').first().waitFor();
  assert.deepEqual(await p.evaluate(() => window.dims), [page], 'Back isn’t answered before the next page is drawn.');
  await p.waitForFunction(() => document.documentElement.dataset.leaves === undefined, null, { timeout: 5000 }).catch(() => assert.fail('The page stays dim after Back.'));
  await p.locator('.account-anchor .avatar').first().tap(); await p.locator('.pho-sheet').waitFor(); await p.goBack(); await p.locator('.pho-sheet').waitFor({ state: 'detached' });
  assert.equal(await p.evaluate(() => window.dims.length), 1, 'Back that only closes a sheet dims the page.');
  await place('People').tap(); await at('/people');
  // The first time, from a list that knows its name: a class, a lesson and a chat have their bar and their shape while the
  // database is still far away, and no screen that says they are opening.
  await p.goto(base + '/classes'); await row.waitFor(); await p.waitForTimeout(3000);
  await p.evaluate((lag) => { sessionStorage.setItem('mockfs-lag', String(lag)); window.waits.length = 0; }, LAG);
  const says = () => p.evaluate(() => window.waits.map((e) => e.className + ' ' + e.textContent).concat([...document.querySelectorAll('.wait-cover')].map(() => 'cover')).join(', '));
  await row.scrollIntoViewIfNeeded(); await row.tap(); await p.locator('.coming-row').first().waitFor(); await p.locator('.cw-tabs button').first().waitFor();
  const lesson = p.locator('#root a[href*="/lesson/"]').first(); await lesson.waitFor(); await still(); assert.equal(await says(), '', 'A class says that it is opening.');
  await lesson.tap(); await p.locator('.coming-task').first().waitFor(); assert.notEqual(await p.locator('.suite-title').first().innerText(), '…', 'A lesson comes in without its name.');
  assert.equal(await says(), '', 'A lesson says that it is opening.'); await p.locator('.task-title').first().waitFor(); await p.locator('.coming-task').waitFor({ state: 'detached' }); await still();
  await p.evaluate(() => sessionStorage.removeItem('mockfs-lag'));
  await p.goto(base + '/people'); await p.getByText('Message 79').first().waitFor(); await p.waitForTimeout(1000);
  await p.evaluate((lag) => { sessionStorage.setItem('mockfs-lag', String(lag)); window.waits.length = 0; }, LAG);
  await p.getByText('Message 79').first().tap(); await p.locator('.coming-chat').waitFor(); await p.locator('.chat-head-t', { hasText: 'Quick Colleague' }).waitFor(); assert.equal(await says(), '', 'A chat says that it is opening.');
  await p.evaluate(() => sessionStorage.removeItem('mockfs-lag')); await p.locator('.chat-body .bub').first().waitFor(); await p.goBack(); await p.getByText('Message 79').first().waitFor();
  // A long chat: the newest first, the rest above them a moment later, and the last one still at the foot of the screen.
  await p.evaluate(() => { const n = () => document.querySelectorAll('.chat-body .bub').length; const o = new MutationObserver(() => { if (n()) { o.disconnect(); window.first = n(); } }); o.observe(document.body, { childList: true, subtree: true }); });
  await p.getByText('Message 79').first().tap(); await p.locator('.chat-body .bub').first().waitFor();
  assert.ok(await p.evaluate(() => window.first) <= 32, 'A chat draws all it has before it shows any of it.');
  await p.waitForFunction(() => document.querySelectorAll('.chat-body .bub').length >= 80);
  assert.ok(await p.evaluate(() => { const b = document.querySelector('.chat-body'); return b.scrollHeight - b.scrollTop - b.clientHeight < 100; }), 'The chat moved away from its newest message.');
  await p.goBack(); await at('/people');
  assert.deepEqual(crashes, []);
  console.log('PASS: a press answers at once, pages seen before come back as they were, and nothing holds a slide back.');
} finally { await browser?.close(); server.kill(); }
