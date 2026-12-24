// Balloon pop, Fruit catch and Speed sort, played in the browser with the shared player.
// Run with: MINI_PORT=5931 node test/minigames-more.mjs [--shots=folder] [--only=words in a check’s name]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = Number(process.env.MINI_PORT || 5931), BASE = `http://localhost:${PORT}/test/minigames.html`;
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=').slice(1).join('=');
const shots = arg('shots'), only = arg('only');
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; ; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* not up yet */ } if (i > 120) { server.kill(); throw new Error('The test server did not start'); } await wait(500); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// A new test server gets everything ready on the first page, which can take a minute on a busy machine. No check starts before it has.
{ const p = await browser.newPage(); await p.goto(`${BASE}?game=sort&start=1&words=a:1|b:2|c:1|d:2`); await p.locator('.mini.is-on').waitFor({ timeout: 240000 }); await p.close(); }

const SORT = 'information:Uncountable|chair:Countable|advice:Uncountable|coffee:Both of them|sheep:Countable';
const WORDS = 'station:Trains stop here.|environmentally friendly:Good for the planet, or not bad for it|café:You can buy coffee and cake here.|conversation:Two or more people talking|ticket:You need one to travel by train.';
const GAMES = { balloon: WORDS, fruit: WORDS, sort: SORT };
const SCREENS = { desktop: [1280, 800], tablet: [820, 1180], portrait: [390, 844], landscape: [844, 390], small: [320, 568], 'small-landscape': [667, 375] };
let failed = 0, ran = 0;
const check = async (name, how, run) => {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) return;
  const { w = 1280, h = 800, calm = false, plain = false, scale = 1, quality = 0 } = how, ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: Math.min(w, h) < 500, reducedMotion: calm ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(([p, q]) => {
    window.__miniPlain = p; window.__miniQuality = q;
    // The game's clock can be held for a moment, so on a busy machine what is pressed is still where it was seen.
    // One function throughout: the player keeps the clock it was given.
    const real = Date.now.bind(Date); let still = 0; Date.now = () => still || real();
    window.hold = async (on) => { if (!on) { still = 0; return; } still = real(); for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r)); };
  }, [plain, quality]);
  ran++;
  try { await run(page); assert.deepEqual(errors, [], 'errors in the page'); console.log('✓', name); } catch (e) { failed++; console.log('✗', name, '\n  ', String(e.stack ?? e).split('\n').slice(0, 6).join('\n   ')); if (shots) await page.screenshot({ path: `${shots}/failed-${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); }
  await ctx.close();
};
const open = async (page, kind, more = '', words = GAMES[kind]) => {
  await page.goto(`${BASE}?game=${kind}&words=${encodeURIComponent(words)}${more}`);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.locator('.mini.is-on').waitFor({ timeout: 60000 });
};
const log = (page) => page.evaluate(() => window.miniLog);
const hit = (page, name) => page.locator('.mini-hits').getByRole('button', { name, exact: true });
const asked = (page) => page.locator('.mini-plate').innerText();
/** Every place to press now: at least 44 px, inside the frame and on the screen. */
const measure = async (page) => {
  const [frame, hits, view] = await page.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, n: e.getAttribute('aria-label') }; }; return [r(document.querySelector('.mini-frame')), [...document.querySelectorAll('.mini-hit')].map(r), { w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth }]; });
  assert.ok(Math.abs(frame.w / frame.h - 4 / 3) < 0.02, `the frame is 4 by 3: ${frame.w} × ${frame.h}`);
  assert.ok(frame.x >= -1 && frame.r <= view.w + 1 && frame.y >= -1 && frame.b <= view.h + 1, 'the frame is on the screen');
  assert.ok(view.sw <= view.w, 'nothing scrolls sideways');
  for (const h of hits) { assert.ok(h.w >= 43.5 && h.h >= 43.5, `${h.n} is ${h.w.toFixed(0)} × ${h.h.toFixed(0)}`); assert.ok(h.x >= frame.x - 1 && h.r <= frame.r + 1 && h.y >= frame.y - 1 && h.b <= frame.b + 1, `${h.n} is in the frame`); }
  return hits;
};
/** Presses something in the picture that may be moving. */
const held = async (page, run) => { await page.evaluate(() => window.hold(true)); try { return await run(); } finally { await page.evaluate(() => window.hold(false)); } };
const press = async (page, name) => {
  for (let i = 0; i < 200; i++) {
    // Where it is comes back with the clock already held: on a busy machine each question to the page can take a second.
    const b = await page.evaluate(async (a) => { await window.hold(true); const e = [...document.querySelectorAll('.mini-hit')].find((x) => x.getAttribute('aria-label') === a), r = e?.getBoundingClientRect(); if (!r) window.hold(false); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, name);
    if (b) { await page.mouse.click(b.x, b.y); await page.evaluate(() => window.hold(false)); return; }
    await wait(100);
  }
  throw new Error(`${name} could not be pressed`);
};
const until = async (page, what, test) => { for (let i = 0; i < 200; i++) { if (await test()) return; await wait(100); } throw new Error(`Waited for: ${what}`); };
const items = (words) => words.split('|').map((x) => { const [w, ...c] = x.split(':'); return { w, c: c.join(':') }; });

for (const kind of Object.keys(GAMES)) {
  const list = items(GAMES[kind]), ask = (i) => (kind === 'sort' ? list[i].w : list[i].c), answer = (i) => (kind === 'sort' ? list[i].c : list[i].w);
  const wrong = kind === 'sort' ? 'Countable' : 'ticket';
  for (const [screen, [w, h]] of Object.entries(SCREENS)) await check(`${kind} on ${screen}: a wrong answer, then the right one`, { w, h }, async (page) => {
    await open(page, kind);
    assert.equal(await asked(page), ask(0));
    await hit(page, wrong).waitFor({ timeout: 20000 }); await measure(page);
    await press(page, wrong);
    await until(page, 'the wrong answer', async () => (await log(page)).length === 1);
    await press(page, answer(0));
    await until(page, 'the right answer', async () => (await log(page)).length === 2);
    assert.deepEqual(await log(page), [{ index: 0, word: list[0].w, ok: false, said: wrong, tries: 1 }, { index: 0, word: list[0].w, ok: true, said: answer(0), tries: 2 }]);
    await until(page, 'the next word', async () => (await asked(page)) === ask(1));
    await until(page, 'something to press', async () => (await measure(page)).length > 0);
    await page.locator('.mini-lives[aria-label="2 of 3 tries left"]').waitFor();
    if (Math.min(w, h) < 500) {
      // The phone is turned: the same word, the same answers, and it can be played on.
      await page.setViewportSize({ width: h, height: w }); await wait(400);
      assert.equal(await asked(page), ask(1)); await until(page, 'a place to press', async () => (await measure(page)).length > 0);
      await press(page, answer(1)); await until(page, 'an answer after turning', async () => (await log(page)).length === 3);
    }
  });
  await check(`${kind} with the keyboard, to the end`, {}, async (page) => {
    await open(page, kind);
    for (let i = 0; i < list.length; i++) {
      await until(page, `word ${i + 1}`, async () => (await asked(page).catch(() => '')) === ask(i));
      // By turns: Enter on it, and its number (the place of the group, or of the word among those that can come).
      await until(page, `word ${i + 1} to press`, () => held(page, async () => {
        const right = hit(page, answer(i)); if (!(await right.count())) return false;
        if (i % 2) { await right.focus(); await page.keyboard.press('Enter'); } else await page.keyboard.press(String(Number((await right.getAttribute('data-point')).replace(/\D/g, '')) + 1));
        return true;
      }));
      await until(page, `answer ${i + 1}`, async () => (await log(page)).length > i);
    }
    await page.getByText(`${list.length} of ${list.length} right`).waitFor({ timeout: 15000 });
    assert.deepEqual((await log(page)).slice(0, list.length).map((a) => a.ok), list.map(() => true));
  });
  await check(`${kind}: a quick second tap on the same wrong answer counts once`, {}, async (page) => {
    await open(page, kind); await hit(page, wrong).waitFor({ timeout: 20000 });
    // Two presses with nothing drawn between them.
    await page.evaluate((a) => { const e = [...document.querySelectorAll('.mini-hit')].find((x) => x.getAttribute('aria-label') === a); e.click(); e.click(); }, wrong);
    await page.locator('.mini-lives[aria-label="2 of 3 tries left"]').waitFor(); await wait(800);
    assert.equal(await page.locator('.mini-lives').getAttribute('aria-label'), '2 of 3 tries left'); assert.equal((await log(page)).length, 1);
    await press(page, answer(0)); await until(page, 'the right answer', async () => (await log(page)).length === 2);
  });
  await check(`${kind}: the two looks are one game`, {}, async (page) => {
    // The same moments in each look: the same words in the same places, and the same answers.
    const seen = {};
    for (const look of ['young', 'adult']) {
      await page.addInitScript(() => { window.miniClock = 1e12; });
      await open(page, kind, `&look=${look}`); assert.equal(await page.locator('.mini').getAttribute('data-look'), look);
      const at = async (seconds) => { await page.evaluate((s) => { window.miniClock = 1e12 + s * 1000; }, seconds); let was = ''; for (let i = 0; i < 60; i++) { await wait(400); const now = JSON.stringify(await page.evaluate(() => { const f = document.querySelector('.mini-frame').getBoundingClientRect(); return [...document.querySelectorAll('.mini-hit')].map((e) => { const b = e.getBoundingClientRect(); return [e.getAttribute('aria-label'), e.dataset.point, ...[(b.x - f.x) / f.width, (b.y - f.y) / f.height, b.width / f.width, b.height / f.height].map((v) => Math.round(v * 200) / 200)]; }); })); if (now === was) return JSON.parse(now); was = now; } throw new Error('the picture does not settle'); };
      const places = []; for (const s of [4, 5.5, 7, 9]) places.push(await at(s));
      await hit(page, wrong).waitFor(); await hit(page, wrong).click({ force: true }); await until(page, 'the wrong answer', async () => (await log(page)).length === 1);
      seen[look] = { places, log: await log(page), lives: await page.locator('.mini-lives').getAttribute('aria-label'), score: await page.locator('.mini-pill').filter({ hasText: 'Score' }).innerText() };
    }
    assert.ok(seen.young.places.flat().length > 6, 'there were things to press'); assert.deepEqual(seen.adult, seen.young);
  });
  await check(`${kind} with less motion holds still`, { w: 390, h: 844, calm: true }, async (page) => {
    await open(page, kind);
    await hit(page, answer(0)).waitFor(); const a = await measure(page); await wait(1200); const b = await measure(page);
    assert.ok(a.length >= 4, `${a.length} things to press`); assert.deepEqual(b, a);
    await press(page, answer(0)); await until(page, 'the next word', async () => (await asked(page)) === ask(1));
  });
  await check(`${kind} plain version plays the same words`, { w: 320, h: 568, plain: true }, async (page) => {
    await open(page, kind); assert.equal(await page.locator('canvas').count(), 0); assert.equal(await asked(page), ask(0));
    const b = page.locator('.mini-choices'); await b.getByRole('button', { name: wrong, exact: true }).click(); await b.getByRole('button', { name: answer(0), exact: true }).click();
    assert.deepEqual((await log(page)).map((x) => [x.said, x.ok]), [[wrong, false], [answer(0), true]]);
  });
}
await check('sort: a word is dragged to its truck, and comes back when it is let go beside one', { w: 390, h: 844 }, async (page) => {
  await open(page, 'sort'); const p = hit(page, 'information'); await p.waitFor();
  const drag = async (to) => { let b; for (let i = 0; i < 100 && !(b = await p.boundingBox().catch(() => null)); i++) await wait(50); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 20, b.y + b.height / 2 + 20, { steps: 3 }); await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); };
  const f = await page.locator('.mini-frame').boundingBox(); await drag({ x: f.x + 4, y: f.y + f.height - 4 });
  await wait(500); assert.deepEqual(await log(page), [], 'nothing was answered');
  const t = await hit(page, 'Uncountable').boundingBox(); await drag({ x: t.x + t.width / 2, y: t.y + t.height / 2 });
  await until(page, 'the answer', async () => (await log(page)).length === 1); assert.deepEqual((await log(page))[0], { index: 0, word: 'information', ok: true, said: 'Uncountable', tries: 1 });
});
await check('sort: too few or too many groups is said', {}, async (page) => {
  await page.goto(`${BASE}?game=sort&words=${encodeURIComponent('chair:Noun|table:noun|sheep:Noun|dog:Noun')}`); await page.getByText('at least two groups').waitFor();
  await page.goto(`${BASE}?game=sort&words=${encodeURIComponent('a:1|b:2|c:3|d:4|e:5')}`); await page.getByText('There are 5 groups').waitFor();
});
await browser.close(); server.kill();
console.log(`${ran - failed} of ${ran} passed`);
process.exit(failed ? 1 : 0);
