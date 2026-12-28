// How the app moves (src/motion.css, src/lib/leaving.ts): what closes leaves only a picture that fades, never holds up
// the next key, press or focus, and nothing moves when the device asks for less motion.
// Run with the practice app on: MOTION_PORT=6527 node test/motion.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = `http://127.0.0.1:${process.env.MOTION_PORT ?? 6527}`;
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
try {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${BASE}/dev.html?seed&as=teacher`, { timeout: 180000 });
  await p.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  await p.goto(`${BASE}/my-files`);
  const folder = p.getByText('New folder', { exact: true }).first();
  await folder.waitFor({ timeout: 90000 });
  // Closing, slowed down so there is time to look.
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Animation.enable');
  const slow = (playbackRate) => cdp.send('Animation.setPlaybackRate', { playbackRate });
  const pictures = p.locator('[data-leaving]');

  await folder.click();
  await p.locator('.wn input').first().fill('Week 3');
  await slow(0.1);
  await p.keyboard.press('Escape');
  const left = await pictures.evaluateAll((all) => all.map((e) => ({ inert: e.inert, hidden: e.getAttribute('aria-hidden'), ids: e.querySelectorAll('[id], [name]').length, typed: e.querySelector('input')?.value })));
  assert.deepEqual(left, [{ inert: true, hidden: 'true', ids: 0, typed: 'Week 3' }], 'a closed window leaves one picture of itself that nobody can reach');
  assert.equal(await p.locator('.wn-back:not([data-leaving])').count(), 0, 'the real window has gone');
  assert.match(await p.evaluate(() => document.activeElement?.textContent ?? ''), /New folder/, 'focus is back at once');
  await p.keyboard.press('Shift');
  assert.equal(await pictures.count(), 0, 'the next key takes the picture away');

  await p.locator('.account-anchor .avatar').first().click();
  await p.keyboard.press('Escape');
  assert.equal(await pictures.count(), 1, 'a menu closes the same way');
  await p.locator('.apps-grid-btn').click();
  assert.equal(await p.locator('.menu').count(), 1, 'the next menu opens on its own');
  await slow(1);
  await p.keyboard.press('Escape');
  await pictures.waitFor({ state: 'detached', timeout: 3000 });

  await p.emulateMedia({ reducedMotion: 'reduce' });
  await folder.click();
  await p.locator('.wn').first().waitFor();
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0, 'with less motion a window opens in place');
  await p.keyboard.press('Escape');
  assert.equal(await pictures.count(), 0, 'and closes at once');

  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.goto(`${BASE}/settings`);
  await p.getByText('Appearance', { exact: true }).first().click();
  const spacing = p.locator('.seg[aria-label="Letter spacing"]');
  for (const name of ['Wider', 'Normal']) {
    await spacing.getByRole('radio', { name, exact: true }).click();
    await p.waitForTimeout(400);
    const off = await spacing.evaluate((e) => {
      const on = e.querySelector('button.on').getBoundingClientRect(), light = getComputedStyle(e, '::before');
      return light.content === 'none' ? 0 : Math.abs(parseFloat(light.left) - (on.left - e.getBoundingClientRect().left)) + Math.abs(parseFloat(light.width) - on.width);
    });
    assert.ok(off < 1, `the light part rests on “${name}”`);
  }

  // A long list of files. What is left slides into place after a delete, once; the list itself never waits.
  await p.evaluate(async () => {
    const { newSharedDoc } = await import('/src/lib/sharedDocs.ts');
    await newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'doc', 'Seed');
    const fs = JSON.parse(localStorage.getItem('mockfs')), [key, seed] = Object.entries(fs).find(([k, v]) => k.startsWith('sharedDocs/') && v.title === 'Seed');
    delete fs[key];
    for (let i = 0; i < 240; i++) fs[`sharedDocs/many${i}`] = { ...seed, title: `Lesson ${String(i).padStart(3, '0')}`, createdAt: { __ts: Date.now() - i * 6e4 }, updatedAt: { __ts: Date.now() - i * 6e4 } };
    localStorage.setItem('mockfs', JSON.stringify(fs));
  });
  await p.goto(`${BASE}/my-files?show=files`);
  await p.getByRole('button', { name: 'A list', exact: true }).click();
  const row = (n) => p.locator('[data-sel]:not([data-leaving])').filter({ hasText: n }).first();
  await row('Lesson 000').waitFor();
  assert.ok(await p.locator('.ma-lrow[data-sel]').count() >= 240);
  await p.reload(); await row('Lesson 000').waitFor();
  const sliding = () => p.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.matches?.('[data-sel]:not([data-leaving])') && a.effect.getKeyframes().some((k) => 'translate' in k)).length);
  assert.equal(await sliding(), 0, 'files are simply there when the page opens');
  const bar = p.getByRole('toolbar', { name: 'Actions for the selected files' });
  // How long the page is busy from the press until the shorter list has been drawn.
  const press = async (name) => {
    await bar.getByRole('button', { name: 'Delete', exact: true }).waitFor();
    return p.evaluate(async (gone) => {
      const b = [...document.querySelectorAll('[role=toolbar] button')].find((x) => /^Delete/.test(x.getAttribute('aria-label') ?? x.textContent));
      const start = performance.now(); b.click();
      while ([...document.querySelectorAll('.ma-lrow[data-sel]:not([data-leaving])')].some((r) => r.textContent.includes(gone))) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
      await new Promise((r) => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }));
      return performance.now() - start;
    }, name);
  };
  const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
  const took = { moving: [], still: [] };
  for (let i = 1; i <= 10; i++) {
    const how = i % 2 ? 'moving' : 'still', name = `Lesson ${String(i).padStart(3, '0')}`;
    await p.emulateMedia({ reducedMotion: how === 'still' ? 'reduce' : 'no-preference' });
    await row(name).click(); took[how].push(await press(name));
    await p.waitForTimeout(700);
  }
  console.log(`Deleting from 240 files: ${median(took.moving).toFixed(0)} ms with the rows sliding, ${median(took.still).toFixed(0)} ms without.`);
  assert.ok(median(took.moving) < median(took.still) + 60, 'sliding costs the list next to nothing');

  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await row('Lesson 012').click();
  await slow(0.05);
  await press('Lesson 012');
  const n = await sliding();
  assert.ok(n > 3 && n <= 60, `only what can be seen slides (${n})`);
  assert.equal(await row('Lesson 012').count(), 0, 'the file itself has gone at once');
  await p.keyboard.press('Shift');
  assert.equal(await sliding(), 0, 'the next key puts every row in its place');
  await slow(1);
  // Past the moment the stored list takes over from the one shown ahead of it (src/lib/ahead.ts).
  const seen = await p.evaluate(async () => {
    let moved = 0, back = 0;
    for (const end = Date.now() + 2600; Date.now() < end;) {
      await new Promise(requestAnimationFrame);
      moved = Math.max(moved, document.getAnimations().filter((a) => a.effect?.target?.matches?.('[data-sel]')).length);
      back += [...document.querySelectorAll('[data-sel]')].some((r) => r.textContent.includes('Lesson 012')) ? 1 : 0;
    }
    return { moved, back };
  });
  assert.deepEqual(seen, { moved: 0, back: 0 }, 'nothing moves or comes back when the list is read again');
  assert.deepEqual(errors, []);
  console.log('Motion: closing, less motion, the sliding choice and a long list are right.');
} finally {
  await browser.close();
}
