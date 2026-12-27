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
  const row = p.locator('.seg[aria-label="Letter spacing"]');
  for (const name of ['Wider', 'Normal']) {
    await row.getByRole('radio', { name, exact: true }).click();
    await p.waitForTimeout(400);
    const off = await row.evaluate((e) => {
      const on = e.querySelector('button.on').getBoundingClientRect(), light = getComputedStyle(e, '::before');
      return light.content === 'none' ? 0 : Math.abs(parseFloat(light.left) - (on.left - e.getBoundingClientRect().left)) + Math.abs(parseFloat(light.width) - on.width);
    });
    assert.ok(off < 1, `the light part rests on “${name}”`);
  }
  assert.deepEqual(errors, []);
  console.log('Motion: closing, less motion and the sliding choice are right.');
} finally {
  await browser.close();
}
