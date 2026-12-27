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
    await page.locator('.mini-card').getByText(`${list.length} of ${list.length} right`).waitFor({ timeout: 15000 });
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
  await check(`${kind}: the three looks are one game`, {}, async (page) => {
    // The same moments in each look: the same words in the same places, and the same answers.
    const seen = {};
    for (const look of ['young', 'adult', 'simple']) {
      await page.addInitScript(() => { window.miniClock = 1e12; window.__miniIntro = false; });
      await open(page, kind, `&look=${look}`); assert.equal(await page.locator('.mini').getAttribute('data-look'), look);
      const at = async (seconds) => { await page.evaluate((s) => { window.miniClock = 1e12 + s * 1000; }, seconds); let was = ''; for (let i = 0; i < 60; i++) { await wait(400); const now = JSON.stringify(await page.evaluate(() => { const f = document.querySelector('.mini-frame').getBoundingClientRect(); return [...document.querySelectorAll('.mini-hit')].map((e) => { const b = e.getBoundingClientRect(); return [e.getAttribute('aria-label'), e.dataset.point, ...[(b.x - f.x) / f.width, (b.y - f.y) / f.height, b.width / f.width, b.height / f.height].map((v) => Math.round(v * 200) / 200)]; }); })); if (now === was) return JSON.parse(now); was = now; } throw new Error('the picture does not settle'); };
      const places = []; for (const s of [3, 4, 5.5, 7, 8, 9]) places.push(await at(s));
      // How fast things go depends on the question, so the clock is moved on until the wrong one is up.
      for (let s = 9.5; s < 20 && !(await hit(page, wrong).count()); s += 0.5) await at(s);
      await hit(page, wrong).waitFor(); await hit(page, wrong).click({ force: true }); await until(page, 'the wrong answer', async () => (await log(page)).length === 1);
      seen[look] = { places, log: await log(page), lives: await page.locator('.mini-lives').getAttribute('aria-label'), score: await page.locator('.mini-pill').filter({ hasText: 'Score' }).innerText() };
    }
    assert.ok(seen.young.places.flat().length > 6, 'there were things to press'); assert.deepEqual(seen.adult, seen.young);
    // The simple look is drawn flat, not seen from a little above: the same words are as good as in the same places, and all the rest is the same.
    const flat = (x) => ({ ...x, places: x.places.map((at) => at.map((h) => h.slice(0, 2))) }); assert.deepEqual(flat(seen.simple), flat(seen.young), 'simple');
    seen.simple.places.forEach((at, n) => at.forEach((h, i) => h.slice(2).forEach((v, k) => assert.ok(Math.abs(v - seen.young.places[n][i][k + 2]) <= 0.016, `simple: “${h[0]}” is somewhere else: ${h}, not ${seen.young.places[n][i]}`))));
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
// Every game in the simple look: it opens in paper without the 3D world, a wrong answer and a right one count, and the picture behind its start is its own.
const PAST = { go: 'went', see: 'saw', buy: 'bought', take: 'took', make: 'made', write: 'wrote', come: 'came', eat: 'ate', think: 'thought' };
const PETS = 'cat:It says miaow.|dog:It barks.|cow:It gives milk.|hen:It lays eggs.';
/** Presses what is there under this name, wherever it has moved to. */
const tap = async (page, name) => { const b = page.locator('.mini-hits button').and(page.getByRole('button', { name, exact: true })).first(); await b.waitFor({ timeout: 30000 }); await b.dispatchEvent('click', { detail: 0 }); };
const oks = async (page) => (await log(page)).map((x) => x.ok), tries = async (page) => page.locator('.mini-lives').getAttribute('aria-label');
const wrongThenRight = (w, r) => async (page) => { await tap(page, w); await until(page, 'the wrong answer', async () => (await oks(page)).at(-1) === false); await tap(page, r); await until(page, 'the right answer', async () => (await oks(page)).at(-1) === true); };
const inTurn = (wrong, right) => async (page) => { await tap(page, wrong); await until(page, 'one try gone', async () => (await tries(page)) === '2 of 3 tries left'); for (const w of right) { await tap(page, w); await wait(350); } await until(page, 'the right answer', async () => (await oks(page)).at(-1) === true); };
const say = async (page, word) => { const a = page.locator('.mini-ask'); await a.locator('input').fill(word); await a.getByRole('button', { name: 'Check' }).click(); };
const QUIZ = 'is~are~am~be:She ___ ill.|are~is~am~be:We ___ late.|am~is~are~be:I ___ here.|is~are~am~be:It ___ cold.';
const pick = async (page, word) => { const b = page.locator('.mini-quiz:not(.is-got):not(.is-missed) .mini-quiz-answers button').filter({ has: page.getByText(word, { exact: true }) }); await b.waitFor({ timeout: 30000 }); await wait(450); await b.click(); };
const EVERY = {
  bridge: ['cat:It says miaow.', inTurn(/^a$/, [/^c$/, /^a$/, /^t$/])], popup: [PETS, wrongThenRight('dog', 'cat')], maze: [PETS, wrongThenRight('dog', 'cat')],
  balloon: [PETS, wrongThenRight('dog', 'cat')], fruit: [PETS, wrongThenRight('dog', 'cat')], sort: ['chair:Thing|tall:Not a thing|desk:Thing|slow:Not a thing', wrongThenRight('Not a thing', 'Thing')],
  safari: ['ship:sheep|cup:cap', wrongThenRight('sheep', 'ship'), '&recorded=ship|cup'],
  drums: ['banana:ba-NA-na|cat:cat', async (page) => { for (const b of [/^Big/, /^Small/, /^Small/]) { await tap(page, b); await wait(350); } await until(page, 'the wrong rhythm', async () => (await oks(page)).at(-1) === false); await wait(2500); for (const b of [/^Small/, /^Big/, /^Small/]) { await tap(page, b); await wait(350); } await until(page, 'the right rhythm', async () => (await oks(page)).at(-1) === true); }],
  potato: ['Name a fruit.:|Name a drink.:', async (page) => { await tap(page, 'Pass the potato'); await until(page, 'the pass', async () => /1 pass/.test(await page.locator('.mini-facts').innerText())); }],
  train: ['I like tea.:', inTurn('tea', ['I', 'like', 'tea'])], echo: ['I like tea.:', async (page) => { await tap(page, 'Listen'); await inTurn('tea', ['I', 'like', 'tea'])(page); }],
  // Some of the words that are right have a bug on them too: one of those costs a try.
  bugs: ['My sister goes to school.:My sister go to school.', async (page) => { for (const w of ['My', 'sister', 'to', 'school']) { if ((await tries(page)) === '2 of 3 tries left') break; await tap(page, w); await wait(400); } await until(page, 'one try gone', async () => (await tries(page)) === '2 of 3 tries left'); await tap(page, 'go'); await tap(page, 'goes'); await until(page, 'the right answer', async () => (await oks(page)).at(-1) === true); }],
  noughts: [Object.entries(PAST).map((x) => x.join(':')).join('|'), async (page) => { for (const right of [false, true]) { await until(page, 'your turn', async () => /Your turn/.test(await asked(page))); await tap(page, /^Square \d: \w+$/); await page.locator('.mini-ask input').waitFor(); const word = (await asked(page)).trim(); await say(page, right ? PAST[word] : 'taked'); await until(page, right ? 'the right answer' : 'the wrong answer', async () => (await oks(page)).at(-1) === right); } }],
  odd: ['*carrot, apple, banana, pear:It’s a vegetable.|*sofa, plate, cup, bowl:It’s furniture.', wrongThenRight('apple', 'carrot'), '', { why: 0 }],
  // What has gone is one of these; any number of tries here.
  missing: ['a cup:|a plate:|an egg:|some bread:|a knife:|some milk:|a spoon:', async (page) => { await page.locator('.mini-ask input').waitFor({ timeout: 30000 }); await say(page, 'a lorry'); await until(page, 'the wrong answer', async () => (await oks(page)).at(-1) === false); for (const w of ['a cup', 'a plate', 'an egg', 'some bread', 'a knife', 'some milk', 'a spoon']) { const n = (await log(page)).length; await say(page, w); await until(page, 'an answer', async () => (await log(page)).length > n); if ((await oks(page)).at(-1)) return; } throw new Error('Nothing that was there is right.'); }, '', { lives: 0 }],
  track: ['', async (page) => { await tap(page, 'are'); await until(page, 'the wrong answer', async () => (await oks(page)).at(-1) === false); await until(page, 'the next question', async () => /late/.test(await asked(page))); await tap(page, 'are'); await until(page, 'the right answer', async () => (await oks(page)).at(-1) === true); }, `&items=${encodeURIComponent(JSON.stringify([{ w: 'is | are | am', c: 'She … ill.' }, { w: 'are | is | am', c: 'We … late.' }]))}`],
  // A wrong answer ends Top prize, so the right one comes first. In Double or nothing the question comes back.
  ladder: [QUIZ, async (page) => { await pick(page, 'is'); await until(page, 'the money', async () => /You have 500 coins/.test(await page.locator('.mini-quiz-note').innerText())); await until(page, 'the next question', async () => /late/.test(await page.locator('.mini-quiz-ask').innerText())); await pick(page, 'be'); await until(page, 'the end', async () => (await page.getByRole('dialog', { name: 'Your result' }).count()) === 1); assert.deepEqual((await oks(page)).filter((x) => x !== undefined), [true, false]); }],
  double: [QUIZ, async (page) => { await pick(page, 'are'); await until(page, 'the wrong answer', async () => (await oks(page)).at(-1) === false); await until(page, 'the next question', async () => /late/.test(await page.locator('.mini-quiz-ask').innerText())); await pick(page, 'are'); await until(page, 'the right answer', async () => (await oks(page)).at(-1) === true); }],
};
for (const [kind, [words, run, more = '', keep = {}]] of Object.entries(EVERY)) await check(`simple look, ${kind}: opens in paper, and a wrong answer and a right one count`, {}, async (page) => {
  const asks = []; page.on('request', (r) => /three\.module|deps\/three|\/three\/engine/.test(r.url()) && asks.push(r.url()));
  await page.goto(`${BASE}?game=${kind}&look=simple&rush=0&shuffle=0&keep=${encodeURIComponent(JSON.stringify({ blocks: 0, pace: 0, level: 0, see: 3, by: 1, lives: 3, ...keep }))}&words=${encodeURIComponent(words)}${more}`);
  assert.match(await page.locator('.mini-back img').getAttribute('src'), new RegExp(`${kind}-simple`), 'the picture behind the start');
  await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.locator('.mini.is-on').waitFor({ timeout: 60000 }); assert.equal(await page.locator('.mini').getAttribute('data-look'), 'simple'); await page.locator('canvas.mini-canvas').waitFor();
  await run(page); assert.equal(await page.locator('canvas.mini-canvas').count(), 1, 'still in its world'); assert.deepEqual(asks, [], 'the 3D world is not fetched');
});
await check('ladder: Ask the class is counted with the keyboard, and only what was counted is shown', {}, async (page) => {
  await page.goto(`${BASE}?game=ladder&look=simple&shuffle=0&words=${encodeURIComponent(QUIZ)}`); await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.locator('.mini-quiz').waitFor({ timeout: 60000 }); await wait(500);
  const at = () => page.evaluate(() => document.activeElement?.dataset?.point ?? ''), tab = async (to) => { for (let i = 0; i < 20 && (await at()) !== to; i++) await page.keyboard.press('Tab'); assert.equal(await at(), to); };
  await tab('help-ask'); await page.keyboard.press(' '); await page.locator('.mini-quiz-count').waitFor(); assert.equal(await page.locator('.mini-quiz-hands').count(), 0);
  for (const k of ['b', 'b', '4']) await page.keyboard.press(k); assert.deepEqual(await oks(page), [], 'a key answers while hands are counted');
  await tab('counted'); await page.keyboard.press('Enter'); await page.locator('.mini-quiz-hands').first().waitFor(); await until(page, 'the focus is lost after counting', async () => (await at()) === 'a0'); assert.deepEqual(await page.locator('.mini-quiz-hands').allInnerTexts(), ['0', '2', '0', '1']); assert.equal(await at(), 'a0'); assert.match(await page.locator('.mini > [role=status]').innerText(), /Hands: A, 0\. B, 2\. C, 0\. D, 1/);
  assert.equal(await page.locator('[data-point=help-ask]').getAttribute('aria-disabled'), 'true');
});
await check('double: the questions are set up in boxes, from the keyboard and from a spreadsheet, and the money can be kept or not', {}, async (page) => {
  const items = () => page.evaluate(() => window.miniGame.items), box = (n, i = 1) => page.getByRole('textbox', { name: `${n}, question ${i}`, exact: true });
  await page.goto(`${BASE}?game=double&fields=1&words=${encodeURIComponent('is:She ___ ill.')}`); await box('Question').waitFor({ timeout: 60000 });
  await box('Question').fill('They ___ ill.'); await page.keyboard.press('Enter'); await page.keyboard.press('Control+a'); await page.keyboard.type('are'); await page.keyboard.press('Enter'); await page.keyboard.type('is'); await page.keyboard.press('Enter'); await page.keyboard.type('a|m');
  const [one] = await items(); assert.equal(one.c, 'They ___ ill.'); assert.equal(one.w.split(' | ').length, 3, one.w); assert.ok(one.w.startsWith('are | is | a'), one.w);
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); assert.equal((await items()).length, 2, 'Enter in the last box does not add a question');
  await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'We ___ late.\tare\tis\tam\tbe\nI ___ here.\tam\tis'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  assert.deepEqual((await items()).slice(1), [{ w: 'are | is | am | be', c: 'We ___ late.' }, { w: 'am | is', c: 'I ___ here.' }]);
  const keep = page.getByRole('switch', { name: 'Learners can keep the money' }).or(page.getByRole('checkbox', { name: 'Learners can keep the money' })); assert.ok(await keep.isChecked(), 'the money cannot be kept unless the teacher says so'); await keep.click(); assert.equal(await page.evaluate(() => window.miniGame.settings.keep), false);
});
// The three games round a table and on a grid have the same look, in the same paper.
const ROOT = BASE.replace('/test/minigames.html', ''), table = async (page, path) => {
  const asks = []; page.on('request', (r) => /three\.module|deps\/three|\/three\/open|fish3d\/open/.test(r.url()) && asks.push(r.url()));
  await page.goto(ROOT + path); await page.locator('.mini[data-look="simple"] canvas').waitFor({ timeout: 60000 }); return () => assert.deepEqual(asks, [], 'the 3D world is not fetched');
};
await check('simple look, Go fish: a card that isn’t there is not given, and one that is there is', {}, async (page) => {
  for (const [who, seat, there] of [['Ken', 3, false], ['Sara', 2, true]]) {
    const paper = await table(page, '/test/fish.html?look=simple'), fish = () => page.evaluate(() => { const f = window.fishState.fish; return { step: f.step, turn: f.seats[f.turn].id, hand: f.hands.Mia.length }; }), does = (type, as) => page.evaluate(([t, w]) => { window.fishDo({ type: t }, w); }, [type, as]);
    await page.locator('.gft-hand li').first().waitFor(); assert.equal(await page.locator('.gft-hand li').count(), 5); assert.equal(await page.locator('.gft-seats li').count(), 3);
    await page.locator('.gft-hand li:nth-child(3) button').click(); await page.locator('.gft-minis button:nth-child(2)').click(); await page.locator(`.gft-seats li:nth-child(${seat}) button`).click(); await page.locator('.gft .mini-go', { hasText: `Ask ${who}` }).click();
    await until(page, 'the question', async () => (await fish()).step === 'answer'); await does('fishAnswer', who);
    if (!there) { await until(page, 'the next turn', async () => (await fish()).turn === 'Leo'); assert.equal((await fish()).hand, 5); }
    else { await until(page, 'please', async () => (await fish()).step === 'please'); await does('fishPlease', 'Mia'); await until(page, 'the lemon', async () => (await fish()).hand === 6); await until(page, 'the lemon in the hand', async () => (await page.locator('.gft-hand li').count()) === 6); }
    await wait(900); paper();
  }
});
await check('simple look, Battleships: a sentence with a slip is told, and the right one fires', {}, async (page) => {
  const paper = await table(page, '/test/grid.html?kind=ships&look=simple'), write = async (words) => { const box = page.locator('.gg-type input'); if (!(await box.count())) await page.locator('.gg-acts').getByRole('button', { name: 'Type instead' }).click(); await box.fill(words); await page.locator('.gg-type .mini-go').click(); };
  const square = page.locator('.gg-grid [data-cell="2:4"]'); await square.waitFor(); await wait(800); const b = await square.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await write('He play tennis at the park'); await page.locator('.gg-tell.is-slip').waitFor(); assert.equal(await page.evaluate(() => window.gridState.grid.step), 'fire', 'nothing is fired yet');
  const words = (await page.locator('.mini-plate').innerText()).replace(/\s+/g, ' ').split(' + '), third = /^(he|she|Mia)$/.test(words[0]) ? words[1].replace(/^(\S+)/, (v) => (/(ch|sh|s|x|o)$/.test(v) ? v + 'es' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : v + 's')) : words[1];
  await write(`${words[0]} ${third}`); await until(page, 'the shot', async () => page.evaluate(() => window.gridState.grid.step === 'answer')); paper();
});
await check('simple look, Secret picture: a wrong point is shown, and the right one joins the line', {}, async (page) => {
  const paper = await table(page, '/test/grid.html?kind=secretPicture&look=simple'); await page.locator('.gg-grid button').first().waitFor();
  const next = await page.evaluate(() => { const g = window.gridState.grid; return g.secret.pictures.a.cells[g.secret.marks.a.length]; }), marks = () => page.evaluate(() => window.gridState.grid.secret.marks.a.length), was = await marks();
  await page.evaluate((c) => { window.gridDo({ type: 'gridMark', cell: c }, 'Leo'); }, next === '0:0' ? '0:1' : '0:0'); await page.locator('.gg-tell.is-slip').waitFor(); assert.equal(await marks(), was);
  await page.evaluate((c) => { window.gridDo({ type: 'gridMark', cell: c }, 'Leo'); }, next); await until(page, 'the point', async () => (await marks()) === was + 1); await wait(900); paper();
});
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
