// On a phone the app's screens keep still under a pinch, a PDF or picture still zooms itself (its own journeys check that),
// and a public page can be zoomed. The round Make button closes up into its icon and opens again, never in one jump.
import assert from 'node:assert/strict';

const scale = (p) => p.evaluate(() => window.visualViewport.scale);
async function pinchOut(p) {
  const cdp = await p.context().newCDPSession(p), at = (d) => [{ x: 195 - d, y: 420, id: 1 }, { x: 195 + d, y: 420, id: 2 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(30) });
  for (let d = 40; d <= 150; d += 10) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d) }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(300); await cdp.detach();
}
async function phoneStill(s, BASE) {
  const kept = await s.p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
  const c = await s.ctx.browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await c.addInitScript(([l, x]) => { if (sessionStorage.copied) return; sessionStorage.copied = '1'; for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); }, kept);
  const p = await c.newPage();
  p.on('pageerror', (e) => s.errors.push(`Crash: ${e.message}`));
  try {
    await p.goto(`${BASE}/pricing`); await p.locator('#public-main').waitFor(); await pinchOut(p);
    assert.ok(await scale(p) > 1.2, `A public page can't be zoomed on a phone (${await scale(p)}).`);

    await p.goto(`${BASE}/`);
    const make = p.locator('.pho-main'); await make.waitFor(); await p.waitForTimeout(1500); await pinchOut(p);
    assert.equal(await scale(p), 1, 'A pinch zoomed Home on a phone.');

    // A long page, however little this Home has on it.
    const tall = await p.evaluate(() => {
      const box = [...document.querySelectorAll('body *')].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > innerHeight / 2 && e.clientWidth > innerWidth / 2) ?? document.scrollingElement;
      const x = document.createElement('div'); x.style.cssText = 'height:900px;flex:none'; (box === document.scrollingElement ? document.body : box).append(x);
      window.goesDown = box; return box.scrollHeight - box.clientHeight;
    });
    assert.ok(tall > 300, `Home doesn't go down (${tall}).`);
    // Nothing small is under Make here, so it has no reason to step aside (phone-thumb.mjs has the pages where it does).
    // It may have stood beside “All classes” until now, so it is back in its corner before anything is measured.
    await p.evaluate(() => { for (const x of window.goesDown.children) x.style.visibility = 'hidden'; window.dispatchEvent(new Event('resize')); });
    await p.waitForFunction(() => { const el = document.querySelector('.pho-main'); return !el.style.translate && !el.getAnimations({ subtree: true }).length && Math.abs(el.getBoundingClientRect().right - (innerWidth - 16)) < 1; });
    const wide = (await make.boundingBox()).width;
    // The moment it starts to fold it is held, and measured at each tenth of the way, however few frames a busy computer draws.
    const widths = (to) => p.evaluate((y) => new Promise((done, fail) => {
      const el = document.querySelector('.pho-main'), out = [], late = setTimeout(() => fail(new Error('Make stayed as it was.')), 10000);
      const size = () => { const r = el.getBoundingClientRect(); out.push([r.width, r.right]); };
      const seen = new MutationObserver(() => {
        seen.disconnect(); clearTimeout(late);
        const moves = el.getAnimations({ subtree: true }); for (const m of moves) m.pause();
        for (let n = 0; n < 10; n++) { for (const m of moves) m.currentTime = m.effect.getComputedTiming().endTime * n / 10; size(); }
        for (const m of moves) m.finish(); size(); done(out);
      });
      size(); seen.observe(el, { attributes: true, attributeFilter: ['class'] }); window.goesDown.scrollTop = y;
    }), to);
    const down = await widths(260), small = down.at(-1)[0];
    assert.ok(small <= 57 && wide > small + 30, `Going down, Make is only its icon (${wide} to ${small}).`);
    assert.ok(down.some(([w]) => w > small + 4 && w < wide - 4), 'Make closed up in one jump.');
    const up = await widths(200);
    assert.ok(Math.abs(up.at(-1)[0] - wide) < 1, 'Going up, Make has its word again.');
    assert.ok(up.some(([w]) => w > small + 4 && w < wide - 4), 'Make opened in one jump.');
    assert.ok([...down, ...up].every(([, r]) => Math.abs(r - down[0][1]) < 1), 'The right edge of Make moved.');
    assert.equal(await make.getAttribute('aria-label'), 'Make');
  } finally { await c.close(); }
}
export const phoneStillJourneys = { 'On a phone: screens keep still under a pinch, and Make folds into its icon': phoneStill };
