// “As a learner”: devices for learners and the teacher beside each other, against the app with stand-ins for Firebase.
// Whatever is done on them, nothing gets out: the database is as it was, and no device asks for anything but our files.
// DEVICE_SHOTS=<folder> also saves pictures. DEVICE_PORT changes the port (5342); BASE_URL uses a server that is running.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const port = Number(process.env.DEVICE_PORT || 5342), base = process.env.BASE_URL ?? `http://127.0.0.1:${port}`, shots = process.env.DEVICE_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const server = process.env.BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
let browser, step = 'setup', page;
const lostFiles = [], errors = [], asked = [], arrived = [];
// Somewhere outside our own files. Anything that reaches it is a leak.
const outside = createServer((q, r) => { arrived.push(`${q.method} ${q.url}`); r.setHeader('access-control-allow-origin', '*'); r.end('x'); }).listen(0, '127.0.0.1');
const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.jpg`, type: 'jpeg', quality: 82 }); };

// Before any page of ours: what a device's page would use to reach out, written down if it is ever used.
const watch = () => {
  const el = (() => { try { return window.frameElement; } catch { return null; } })();
  if (!el?.hasAttribute('data-device-frame')) return;
  const out = (window.top.__out ??= []), note = (what) => out.push(what);
  const put = Storage.prototype.setItem, open = IDBFactory.prototype.open;
  Storage.prototype.setItem = function (k, v) { note(`storage ${k}`); return put.call(this, k, v); };
  IDBFactory.prototype.open = function (...a) { note(`IndexedDB ${a[0]}`); return open.apply(this, a); };
  for (const name of ['WebSocket', 'EventSource', 'RTCPeerConnection', 'BroadcastChannel']) { const Real = window[name]; if (Real) window[name] = new Proxy(Real, { construct: (T, a) => { if (!/^wss?:/.test(a[0] ?? '') || new URL(a[0]).host !== location.host) note(`${name} ${a[0]}`); return new T(...a); /* the test server has a line to its pages */ } }); }
  const get = window.fetch;
  window.fetch = (...a) => { const u = new URL(a[0]?.url ?? a[0], location.href); if (u.protocol.startsWith('http') && u.origin !== location.origin && !window.__trying) note(`fetch ${u}`); return get(...a); };
};
const database = () => page.evaluate(() => ({ fs: JSON.parse(localStorage.getItem('mockfs') ?? '{}'), rt: JSON.parse(localStorage.getItem('mockrtdb') ?? '{}') }));
// The teacher's own page goes on as always: that they are here, and how they use the app. Nothing of that is from a device.
const OWN = /^(~wrote|presence|usage|users\/[^/]+$|status|classes\/[^/]+\/presence\/teacher1|userSettings|teacherSettings)/;
const differences = (a, b, at = '') => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k])).map((k) => at + k);

try {
  let ready = false;
  for (let i = 0; i < 240 && !ready; i++) { ready = await fetch(base).then((r) => r.ok, () => false); if (!ready) await new Promise((r) => setTimeout(r, 250)); }
  assert(ready, 'the test server must start');
  browser = await chromium.launch({ headless: true, executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
  await ctx.addInitScript(watch);
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  page.on('requestfailed', (r) => lostFiles.push(`${r.failure()?.errorText} ${r.url()}`)); page.on('console', (m) => m.type() === 'error' && lostFiles.push(m.text().slice(0, 300)));
  page.on('crash', () => { errors.push('the page crashed'); console.error(`the page crashed: ${step}`); });
  const isDevice = (r) => { try { let f = r.frame(); while (f) { if (new URL(f.url() || 'about:blank').pathname !== 'blank' && f.parentFrame()) return true; f = f.parentFrame(); } } catch { /* a worker's */ } return false; };
  page.on('request', (r) => { const u = r.url(); if (isDevice(r) && /^(http|ws)/.test(u) && !u.startsWith(base) && !/^https:\/\/fonts\./.test(u) && !u.endsWith('/leak')) asked.push(u); });

  step = 'seed';
  await page.goto(`${base}/dev.html?seed&as=teacher`);
  await page.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const demo = await page.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  // An exam in the class, and a lesson of its own with two versions of a task and an activity for two.
  await page.evaluate(async (d) => {
    const f = await import('/test/mock/firestore.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const text = (t) => ({ type: 'text', text: t }), set = (p, v) => f.setDoc(f.doc({}, p), v), at = 'sharedDocs/desk1', now = Date.now();
    const line = (id, before, answer) => ({ type: 'doc', content: [{ type: 'paragraph', content: [text(before), { type: 'gap', attrs: { id, answers: [answer] } }, text('.')] }] });
    await set(`classes/${d.classId}/items/exam1`, { type: 'exam', title: 'Unit test', order: 50, hidden: false, locked: false, topicId: null, exam: { minutes: 20 }, createdAt: now, taskCount: 1 });
    await addTask(d.classId, 'exam1', 0, 'task', { title: 'Choose', instructions: 'Write one word.', content: line('x1', 'She works in a ', 'bank') });
    await set(at, { owner: 'teacher1', ownerName: 'Arda', title: 'A weekend in Lisbon', kind: 'lesson', standaloneLesson: true, docKey: 'desk1', members: {}, memberIds: [], createdAt: now, updatedAt: now });
    await set(`${at}/tasks/t1`, { order: 0, kind: 'task', title: 'Train times', instructions: 'Ask your partner.', family: 't1', variant: 'A', variants: ['t2'], content: line('g1', 'The first train leaves at ', '7.15') });
    await set(`${at}/tasks/t2`, { order: 1, kind: 'task', title: 'Train times', instructions: 'Ask your partner.', family: 't1', variant: 'B', content: line('g2', 'The last train leaves at ', '23.40') });
    await set(`${at}/tasks/t3`, { order: 2, kind: 'task', title: 'At the museum', instructions: 'Talk to your partner.', content: { type: 'doc', content: [communicativeFixture('cue')] } });
  }, demo);
  const outs = [], go = async (path) => { outs.push(...await page.evaluate(() => window.__out ?? [])); await page.goto(base + path); await page.locator('.as-learner-btn').waitFor({ timeout: 60000 }); await page.waitForTimeout(2500); };
  // The first time a lesson opens, its editor keeps what there is to do in it (`work`), and a few seconds later its words
  // for Search (src/search/lessonIndex.ts). Each is opened once and has both before anything is compared: nothing in a
  // lesson may change after that.
  step = 'each lesson’s own summary and words for Search';
  const settled = (path) => page.waitForFunction((at) => {
    const fs = JSON.parse(localStorage.getItem('mockfs') ?? '{}'), it = fs[at];
    return !!it?.searchAt && !!fs[`${at}/private/words`] && (at.startsWith('sharedDocs/') || (it.work?.of === at.split('/').pop() && it.work.n === it.taskCount));
  }, path, { timeout: 60000 });
  const item = (id) => `classes/${demo.classId}/items/${id}`;
  await go(`/class/${demo.classId}/lesson/exam1`);
  await settled(item('exam1'));
  await go('/doc/desk1');
  await settled('sharedDocs/desk1');
  await page.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await page.locator('.as-learner-btn').waitFor({ timeout: 60000 });
  await settled(item(demo.itemId));
  const before = await database();

  step = 'one learner’s device';
  const device = (n) => page.frameLocator(`.dv-device >> nth=${n} >> iframe`);
  await page.locator('.as-learner-btn').click();
  await device(0).getByText('0 of 5 done').waitFor({ timeout: 60000 });
  assert.equal(await page.locator('.dv-device').count(), 1);
  await shot('one');

  step = 'the learner writes';
  await device(0).getByText('Practice', { exact: true }).first().click();
  const choice = device(0).locator('.task-frame input[type=radio]').first();
  await choice.locator('xpath=ancestor::label[1]').click();
  await device(0).locator('.task-frame input[type=radio]:checked').first().waitFor({ state: 'attached' });
  await device(0).getByText('Complete the email', { exact: true }).first().click();
  for (const [i, w] of ['arrived', 'seen', 'tried'].entries()) {
    await device(0).locator('.bank-word', { hasText: w }).click();
    await device(0).locator('.gap-wrap').nth(i).locator('button').last().click();
  }
  await device(0).getByText('3 of 3 answered').waitFor();
  await device(0).getByRole('button', { name: 'Check answers' }).click();
  await device(0).getByText('All 3 right').waitFor();
  await shot('checked');
  await page.waitForTimeout(1500);

  step = 'a second and a third learner';
  await page.getByRole('button', { name: 'Add a device' }).click();
  await device(1).locator('h1.task-title').waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'Add a device' }).click();
  await device(2).locator('h1.task-title').waitFor({ timeout: 60000 });
  await shot('three');

  step = 'you teach, on a device';
  await page.locator('.dv-device').nth(2).getByRole('button', { name: /^Whose/ }).click();
  await page.getByRole('option', { name: 'You, teaching' }).click();
  await device(2).getByRole('button', { name: /Teach live/ }).first().click({ timeout: 60000 });
  await device(2).getByText('End the lesson').waitFor();
  await page.getByText('Practice. Your class sees nothing.').waitFor();
  await device(2).getByRole('button', { name: 'Follow me', pressed: true }).waitFor();
  await device(1).getByText('You’re following').first().waitFor();
  await device(2).getByText('End the lesson').click();
  await device(2).getByRole('button', { name: /^End/ }).last().click();
  await device(1).getByText('The lesson is over').first().waitFor();
  assert.equal(await page.getByText('Practice. Your class sees nothing.').count(), 0);

  step = 'one made larger, by the keyboard, and back';
  await page.getByRole('button', { name: /^Make larger: .*tablet/ }).first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Show all devices' }).waitFor();
  assert.equal(await page.locator('.dv-device:visible').count(), 1);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Show all devices' }).waitFor({ state: 'detached' });
  assert.equal(await page.locator('.dv-device:visible').count(), 3, 'Escape shows them all, and does not leave');

  step = 'six at most';
  for (let n = 3; n < 6; n++) { await page.getByRole('button', { name: 'Add a device' }).click(); await device(n).locator('h1.task-title').waitFor({ timeout: 90000 }); }
  await page.getByText('Six devices is the most at once.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Add a device' }).isDisabled(), true);
  await shot('six');
  for (let n = 5; n > 1; n--) await page.getByRole('button', { name: /^Take away:/ }).nth(n).click();

  step = 'start again';
  await page.getByRole('button', { name: 'Start again' }).click();
  await device(0).getByText('0 of 5 done').waitFor({ timeout: 90000 });

  step = 'some of the app doesn’t arrive: the device is opened again, then it says so';
  let lost = 0, most = 1;
  // The browser may keep a file it has just had and not ask for it again, and then nothing is lost: each time it starts with none.
  const cdp = await page.context().newCDPSession(page), forget = async () => { await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: false }); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); };
  await forget();
  await page.route('**/src/main.tsx*', (r) => (lost < most ? (lost++, r.abort()) : r.continue()));
  await page.getByRole('button', { name: 'Start again' }).click();
  await device(0).getByText('0 of 5 done').waitFor({ timeout: 90000 });
  assert.equal(lost, 1);
  most = 99; await forget();
  await page.getByRole('button', { name: 'Start again' }).click();
  await page.getByText('We couldn’t open this device. Check your connection.').first().waitFor({ timeout: 90000 });
  most = 0;
  await page.getByRole('button', { name: 'Try again', exact: true }).first().click();
  await device(0).getByText('0 of 5 done').waitFor({ timeout: 90000 });
  await page.unroute('**/src/main.tsx*');

  step = 'the desk is remembered, what was written is not';
  await go(`/class/${demo.classId}/lesson/${demo.itemId}`);
  await page.locator('.as-learner-btn').click();
  await device(1).locator('h1.task-title').waitFor({ timeout: 90000 });
  assert.equal(await page.locator('.dv-device').count(), 2);

  step = 'an exam: its clock runs, and nobody has started it';
  await go(`/class/${demo.classId}/lesson/exam1`);
  await page.locator('.as-learner-btn').click();
  await device(0).getByRole('button', { name: 'Start the exam' }).click({ timeout: 90000 });
  await device(0).locator('input.gap-input').first().fill('bank', { timeout: 60000 });
  await device(0).getByText(/\b(20:00|19:\d\d)\b/).first().waitFor();
  await device(1).getByRole('button', { name: 'Start the exam' }).waitFor({ timeout: 90000 });
  await shot('exam');
  await device(0).getByRole('button', { name: 'Hand in the exam' }).first().click();
  await device(0).getByRole('alertdialog').or(device(0).getByRole('dialog')).getByRole('button', { name: /^Hand (it )?in/ }).last().click();
  await device(0).getByText(/handed in/i).first().waitFor();

  step = 'a lesson without a class: learner A and learner B';
  await go('/doc/desk1');
  await page.locator('.as-learner-btn').click();
  await device(0).getByText('The first train leaves at').waitFor({ timeout: 90000 });
  await device(1).getByText('The last train leaves at').waitFor({ timeout: 90000 });
  assert.equal(await device(0).getByText('The last train leaves at').count(), 0);
  await shot('versions');
  await page.locator('.as-learner-btn').click();

  step = 'from an activity: its two parts, together';
  await page.getByText('At the museum').first().click();
  await page.locator('.ca-editor-node .ca-typing').first().click({ position: { x: 30, y: 12 } });
  await page.locator('.el-win').getByRole('button', { name: 'As a learner', exact: true }).click();
  const cards = []; // dealt by chance, as in a lesson
  for (const n of [0, 1]) { await device(n).locator('.ca-cue-title').first().waitFor({ timeout: 90000 }); cards.push((await device(n).locator('.ca-cue-title').allInnerTexts()).join()); }
  assert.ok(cards.every((c) => /^\w+ organiser$/.test(c)) && cards[0] !== cards[1], `each learner has a card of their own: ${cards}`);
  await shot('activity');
  await device(0).locator('.ca-cue-title').first().click();
  await page.keyboard.press('Escape');
  await page.locator('.dv-desk').waitFor({ state: 'detached' }); // Escape on a device leaves too

  step = 'on the teacher’s own phone';
  outs.push(...await page.evaluate(() => window.__out ?? []));
  const desktop = page, hand = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: shots ? 2 : 1, storageState: await ctx.storageState() });
  await hand.addInitScript(watch);
  page = await hand.newPage();
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
  await page.getByRole('button', { name: /^More/ }).first().click({ timeout: 60000 });
  await page.waitForTimeout(1500);
  const its = (d) => Object.keys(d.fs).filter((k) => /answers|presence|live|exam|sharedCopies|activit/i.test(k)).sort(), had = its(await database());
  await page.getByRole('menuitem', { name: 'As a learner' }).click();
  const phone = page.frameLocator('.dv-one:not([hidden]) iframe');
  await phone.locator('h1.task-title').waitFor({ timeout: 90000 });
  await page.getByRole('button', { name: /Choose a learner or a device/ }).click();
  await page.getByRole('dialog', { name: 'As a learner' }).getByRole('button', { name: 'Learner B' }).click();
  await phone.locator('h1.task-title').waitFor({ timeout: 90000 });
  await shot('phone');
  await page.goBack();
  await page.locator('.dv-phone').waitFor({ state: 'detached' });
  assert.match(page.url(), /\/lesson\//, 'Back closes the preview, and the lesson stays');
  assert.deepEqual(its(await database()), had);
  outs.push(...await page.evaluate(() => window.__out ?? []));
  await hand.close();
  page = desktop;
  await go(`/class/${demo.classId}/lesson/${demo.itemId}`);
  await page.locator('.as-learner-btn').click();
  await device(0).locator('h1.task-title').waitFor({ timeout: 90000 });

  step = 'a new part of the app that tries to get out';
  const frame = page.frames().find((f) => f.parentFrame() === page.mainFrame());
  const tried = await frame.evaluate(async (out) => {
    window.__trying = true;
    const fs = await import('/src/devices/base/firestore.ts'), rt = await import('/src/devices/base/database.ts'), fn = await import('/src/devices/base/functions.ts');
    const { db } = await import('/src/lib/firebase.ts');
    const said = {}, attempt = async (name, f) => { try { said[name] = await f() ?? 'done'; } catch (e) { said[name] = `refused: ${e.message}`; } };
    await attempt('write', () => fs.setDoc(fs.doc(db, 'classes/leak'), { leaked: true }));
    await attempt('tree', () => rt.set(rt.ref(rt.getDatabase(), 'leak'), { leaked: true }));
    await attempt('call', () => fn.httpsCallable(fn.getFunctions(), 'sendAnything')({ leaked: true }));
    await attempt('fetch', () => fetch(`${out}/leak`, { method: 'POST', body: 'x' }).then(() => 'got out'));
    await attempt('xhr', () => new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('POST', `${out}/leak`); x.onload = () => ok('got out'); x.onerror = () => no(Error('stopped')); x.send('x'); }));
    await attempt('camera', () => navigator.mediaDevices.getUserMedia({ audio: true, video: true }).then(() => 'got out'));
    said.beacon = navigator.sendBeacon(`${out}/leak`, 'x');
    localStorage.setItem('leak', '1');
    const form = Object.assign(document.createElement('form'), { action: `${out}/leak`, method: 'post' });
    document.body.append(form); form.submit(); form.remove();
    window.__trying = false;
    return said;
  }, `http://127.0.0.1:${outside.address().port}`);
  for (const k of ['call', 'fetch', 'xhr', 'camera']) assert.match(tried[k], /^refused/, k);

  step = 'nothing got out';
  await page.waitForTimeout(1500);
  const after = await database();
  const changed = [...differences(before.fs, after.fs, 'fs '), ...differences(before.rt, after.rt, 'rt ')].filter((p) => !OWN.test(p.slice(3)));
  assert.deepEqual(changed.map((p) => [p, before[p.slice(0, 2)][p.slice(3)], after[p.slice(0, 2)][p.slice(3)]]), [], 'the database is as it was');
  assert.deepEqual(Object.keys(after.fs).filter((p) => !(p in before.fs) && /presence|live|attend|histor|session|exam|outbox|notif|recap|taught/i.test(p)), [], 'no presence, history, attendance or notification');
  assert.doesNotMatch(JSON.stringify(after), /leaked/);
  assert.equal(await page.evaluate(() => localStorage.getItem('leak')), null);
  assert.deepEqual([...outs, ...await page.evaluate(() => window.__out ?? [])], [], 'no device used a way out');
  assert.deepEqual(arrived, [], 'nothing arrived outside');
  assert.deepEqual(asked, [], 'no device asked for anything but our files');

  step = 'names and roles';
  await page.addScriptTag({ content: readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  const found = await page.evaluate(async () => (await window.axe.run('.dv-desk', { iframes: false, resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(' ')}`));
  assert.deepEqual(found, []);
  assert.deepEqual(errors, []);
  console.log('Devices: all passed');
} catch (e) {
  console.error(`✗ ${step}\n${e.stack}`, errors.slice(0, 4));
  if (page && shots) await shot('failed').catch(() => {});
  console.error('The last things that failed to load, or were said as errors:', lostFiles.filter((x) => !/fonts\.|ERR_ABORTED.*\/leak/.test(x)).slice(-8));
  // What each device had: its page, whether it has its line to the desk, and what it says.
  if (page) console.error(await page.evaluate(() => [...document.querySelectorAll('iframe[data-device-frame]')].map((f) => ({ name: f.title, src: f.getAttribute('src'), line: !!f.line, waits: !!f.given, at: f.contentWindow?.location.href, ready: f.contentDocument?.readyState, device: !!f.contentDocument?.documentElement.hasAttribute('data-device'), files: f.contentWindow?.performance.getEntriesByType('resource').length, says: f.contentDocument?.body?.innerText.slice(0, 200), root: f.contentDocument?.getElementById('root')?.innerHTML.slice(0, 300), left: f.contentWindow?.performance.now() }))).catch((x) => x.message));
  process.exitCode = 1;
} finally {
  await browser?.close();
  outside.close();
  server?.kill();
}
