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
  const kept = await s.p.evaluate(() => ({ ...localStorage }));
  const c = await s.ctx.browser().newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await c.addInitScript((l) => { if (sessionStorage.copied) return; sessionStorage.copied = '1'; for (const k in l) localStorage.setItem(k, l[k]); }, kept);
  const p = await c.newPage();
  p.on('pageerror', (e) => s.errors.push(`Crash: ${e.message}`));
  try {
    await p.goto(`${BASE}/pricing`); await p.locator('#public-main').waitFor(); await pinchOut(p);
    assert.ok(await scale(p) > 1.2, `A public page can't be zoomed on a phone (${await scale(p)}).`);

    await p.goto(`${BASE}/`);
    const make = p.locator('.pho-main'); await make.waitFor({ timeout: 25000 }).catch(async (e) => { if (process.env.SMOKE_SHOT) { await p.screenshot({ path: `${process.env.SMOKE_SHOT}.png` }); console.log(p.url(), await p.evaluate(() => [document.documentElement.outerHTML.slice(0, 400), innerWidth, document.body.innerText.slice(0, 300)])); } throw e; }); await p.waitForTimeout(1500); await pinchOut(p);
    assert.equal(await scale(p), 1, 'A pinch zoomed Home on a phone.');

    const wide = (await make.boundingBox()).width;
    const widths = (to) => p.evaluate((y) => new Promise((done) => {
      const el = document.querySelector('.pho-main'), out = [], from = performance.now(); document.scrollingElement.scrollTop = y;
      const look = () => { const r = el.getBoundingClientRect(); out.push([r.width, r.right]); performance.now() - from < 600 ? requestAnimationFrame(look) : done(out); };
      look();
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
