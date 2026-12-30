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
const errors = [], asked = [], arrived = [];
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
  const isDevice = (r) => { try { let f = r.frame(); while (f) { if (new URL(f.url() || 'about:blank').pathname !== 'blank' && f.parentFrame()) return true; f = f.parentFrame(); } } catch { /* a worker's */ } return false; };
  page.on('request', (r) => { const u = r.url(); if (isDevice(r) && /^(http|ws)/.test(u) && !u.startsWith(base) && !/^https:\/\/fonts\./.test(u) && !u.endsWith('/leak')) asked.push(u); });

  step = 'seed';
  await page.goto(`${base}/dev.html?seed&as=teacher`);
  await page.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const demo = await page.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await page.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await page.locator('.as-learner-btn').waitFor({ timeout: 60000 });
  await page.waitForTimeout(2500);
  const before = await database();

  step = 'one learner’s device';
  const device = (n) => page.frameLocator(`.dv-device >> nth=${n} >> iframe`);
  await page.locator('.as-learner-btn').click();
  await device(0).getByText('0 of 5 tasks are done').waitFor({ timeout: 60000 });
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
  await device(2).getByRole('button', { name: 'Follow me' }).click();
  await device(1).getByText('You’re following').first().waitFor();
  await device(2).getByText('End the lesson').click();
  await device(2).getByRole('button', { name: /^End/ }).last().click();
  await device(1).getByText('The lesson is over').first().waitFor();
  assert.equal(await page.getByText('Practice. Your class sees nothing.').count(), 0);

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
  assert.deepEqual(changed, [], 'the database is as it was');
  assert.deepEqual(Object.keys(after.fs).filter((p) => !(p in before.fs) && /presence|live|attend|histor|session|outbox|notif|recap|taught/i.test(p)), [], 'no presence, history, attendance or notification');
  assert.doesNotMatch(JSON.stringify(after), /leaked/);
  assert.equal(await page.evaluate(() => localStorage.getItem('leak')), null);
  assert.deepEqual(await page.evaluate(() => window.__out ?? []), [], 'no device used a way out');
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
  process.exitCode = 1;
} finally {
  await browser?.close();
  outside.close();
  server?.kill();
}
