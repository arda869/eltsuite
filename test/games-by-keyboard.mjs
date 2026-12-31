// Every game, played to its end with the keyboard only: no mouse, no finger, no call into the page to answer for the learner.
// After each step the keyboard must still be in the game, with a ring to see on what it is on; what happens must be said once in a
// live region; and axe must find nothing serious. The page is only read, to know what to press.
//   BASE_URL=http://localhost:6460 ONLY=choose node test/games-by-keyboard.mjs    ONLY: parts of a group's or a check's name, with commas
//   Without BASE_URL it starts its own test server (GAMES_PORT, 6461). SHOTS=folder saves a picture with a ring in each look, at twice the size.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const PORT = Number(process.env.GAMES_PORT || 6461), BASE = process.env.BASE_URL || `http://localhost:${PORT}`, ONLY = (process.env.ONLY ?? '').toLowerCase().split(',').filter(Boolean), SHOTS = process.env.SHOTS;
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const SLOW = Number(process.env.SLOW) || 1; // SLOW=4 makes the browser four times slower, like the machines the release is tested on.
const FRAME = Number(process.env.FRAME) || 0; // FRAME=300 draws about three pictures a second, like a computer with no graphics card.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let server = null;
if (!process.env.BASE_URL) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; ; i++) { try { if ((await fetch(`${BASE}/test/minigames.html`)).ok) break; } catch { /* not up yet */ } if (i > 120) { server.kill(); throw new Error('The test server did not start'); } await wait(500); }
}
// WebGL in software, for the 3D looks. The 2D canvas of the simple look is drawn by the processor, as Chrome does on a computer with no graphics card:
// on the software card its pictures stop for up to a minute at a time, while the game's clock and the keys go on.
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-rasterization', '--disable-accelerated-2d-canvas'] });
/** Whether the learner plays against the computer in the check that runs. Every minigame that has it is played both ways, with the same keys:
 * to its end in the simple look, and in the other looks and in words the two that show it most. */
let versus = false;
const RIVALS = /^(bridge|popup|maze|balloon|fruit|sort|track|ladder|double|safari|drums|train|bugs|echo|odd|missing)$/;
const checks = [], check = (group, name, run) => { checks.push({ name: `${group}: ${name}`, run }); if (RIVALS.test(name) && (!['young', 'adult', 'plain'].includes(group) || ['track', 'ladder'].includes(name))) checks.push({ name: `${group}: ${name} against the computer`, run: () => { versus = true; return run(); } }); };

// ---------------------------------------------------------------- what every check needs
/** Everything a live region has said, in order. */
const heard = (p) => p.evaluate(() => window.__heard ?? []), count = async (p) => (await heard(p)).length;
const until = async (p, f, what, ms = 45000) => { for (const end = Date.now() + ms; ;) { const r = await f(); if (r) return r; if (Date.now() > end) throw Error(`Waited for: ${what}. It last said “${(await heard(p)).slice(-4).join(' / ')}”.`); await p.waitForTimeout(50); } };
/** What happened when, one line for each thing. */
const notes = (p) => p.evaluate(() => window.__notes.map((x) => `${x.s.toFixed(1)} s ${x.w}${x.n > 1 ? ` × ${x.n}` : ''} (${x.f} pictures)`).join('\n'));
const says = (p, words, from = 0) => until(p, async () => (await heard(p)).slice(from).some((x) => (words instanceof RegExp ? words.test(x) : x.includes(words))), `it to say “${words}”`, 15000);
const axe = async (p, where) => {
  if (!(await p.evaluate(() => !!window.axe))) await p.evaluate(axeSource);
  const r = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })), bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  if (bad.length) throw Error(`${where}: ${bad.map((v) => `${v.id} (${v.nodes.slice(0, 3).map((n) => `${n.target}: ${n.failureSummary?.split('\n')[1]?.trim()}`).join(', ')})`).join('; ')}`);
};
/** What has the keyboard: whether it is in the game, and whether anybody can see where it is. */
const focus = (p, inside = '.mini, .ca, .pk') => p.evaluate((inside) => {
  const e = document.activeElement, seen = (e) => { const s = getComputedStyle(e); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 && !/rgba\(.*, 0\)|transparent/.test(s.outlineColor)) || /0px 0px 0px [2-9]/.test(s.boxShadow); };
  const ring = e && getComputedStyle(e, '::after');
  return { in: !!e?.closest(inside), seen: !!e && (seen(e) || (e.matches('.mini') && ring.content !== 'none' && parseFloat(ring.borderTopWidth) >= 2) || !!e.querySelector('.ca-spot-cursor') || (e.matches('input, textarea') && !!e.parentElement && seen(e.parentElement))), what: e ? `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ').join('.')} “${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40)}”` : 'nothing' };
}, inside);
const held = async (p, when) => { let f; for (let i = 0; i < 12; i++) { f = await focus(p); if (f.in && f.seen) return f; await p.waitForTimeout(50); } assert.ok(f.in, `${when}: the keyboard is not in the game any more but on ${f.what}`); assert.fail(`${when}: nothing shows where the keyboard is (${f.what})`); };
const open = async (path, { look, calm = false, plain = false, size = [1000, 760], scale = 1 } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: calm ? 'reduce' : 'no-preference', deviceScaleFactor: scale }), p = await ctx.newPage();
  if (SLOW > 1) await (await ctx.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: SLOW });
  p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.setDefaultTimeout(45000);
  if (FRAME) await p.addInitScript((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { const id = setTimeout(() => raf(f), ms); return id; }; window.cancelAnimationFrame = clearTimeout; }, FRAME);
  await p.addInitScript(([plain]) => {
    window.__miniQuality = 0; if (plain) window.__miniPlain = true;
    // No listening here: what is said aloud can be typed.
    for (const k of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, k, { configurable: true, value: undefined });
    window.__keyed = []; addEventListener('mini-keyed', (e) => window.__keyed.push(e.target.dataset?.point ?? e.target.className), true);
    // What is said: every change of the words in a live region.
    // What happened when, for a check that waits in vain: what was said, the keys, and how many pictures were drawn since the note before.
    let frames = 0; const notes = (window.__notes = []), note = (w) => { const l = notes.at(-1); if (l?.w === w) { l.n++; l.f += frames; } else notes.push({ s: performance.now() / 1000, w, n: 1, f: frames }); frames = 0; }, turn = () => { frames++; raf(turn); }, raf = requestAnimationFrame.bind(window); raf(turn);
    addEventListener('keydown', (e) => { const v = window.miniPlay?.()?.m?.v; note(`key ${e.key} on ${document.activeElement?.className || document.activeElement?.tagName}${v ? ' ' + JSON.stringify(v) : ''}`); }, true);
    const said = (window.__heard = []), last = new WeakMap();
    const look = () => document.querySelectorAll('[aria-live]:not([aria-live=off]), [role=status], [role=alert]').forEach((e) => { const t = e.textContent.replace(/\s+/g, ' ').trim(); if (t && last.get(e) !== t) { said.push(t); note(`“${t}”`); } last.set(e, t); });
    new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true });
  }, [plain]);
  if (versus) { const [page, q] = path.split('?'), all = new URLSearchParams(q); all.set('keep', JSON.stringify({ ...JSON.parse(all.get('keep') ?? '{}'), computer: true, level: 2 })); path = `${page}?${all}`; }
  await p.goto(`${BASE}/test/${path}${look ? `&look=${look}` : ''}`); return p;
};
const press = async (p, ...keys) => { for (const k of keys) await p.keyboard.press(k); };
const onName = (p) => p.evaluate(() => { const e = document.activeElement; return !e || e === document.body ? '' : (e.getAttribute('aria-label') || e.textContent || '').trim(); });
/** Tab until this has the keyboard. */
const tabTo = async (p, name, most = 30) => { for (let i = 0; i < most; i++) { await p.keyboard.press('Tab'); if ((await onName(p)).includes(name)) return; } assert.fail(`Tab never comes to “${name}”`); };

// ---------------------------------------------------------------- the minigames
const W = 'station:Trains stop here.|ticket:You need one to travel by train.|coffee:You drink it.|garden:Flowers grow here.', w = (x) => encodeURIComponent(x);
const clue = (p) => p.locator('.mini-plate > span').innerText({ timeout: 500 }).catch(() => '');
const WORD = Object.fromEntries(W.split('|').map((x) => x.split(':').reverse()));
const hits = (p) => p.locator('.mini-hit').evaluateAll((all) => all.map((e) => ({ name: e.getAttribute('aria-label'), key: e.getAttribute('aria-keyshortcuts') ?? '' })));
const done = (p) => p.getByRole('dialog', { name: 'Your result' }), isOver = async (p) => (await done(p).count()) > 0;
const begin = async (p) => { await p.locator('.mini-go').first().waitFor({ timeout: 90000 }); await tabTo(p, 'Play'); await held(p, 'the start'); await press(p, 'Enter'); await p.locator('.mini.is-on').waitFor(); };
/** The end: said, and the keyboard is on Play again, which begins it again. */
const finish = async (p, end = /^(Finished|The end)\./) => {
  // Against the computer: who has won, both scores, and the computer is there again when the game begins again.
  if (versus) end = /^(You win|The computer wins|A draw)\. You [\d,]+, the computer [\d,]+( coins)?\. \d+ of \d+ right\.$/; const rival = p.locator('.riv-card');
  await until(p, () => isOver(p), 'the result', 60000); const f = await held(p, 'the result'); assert.match(f.what, /Play again/, 'the keyboard is not on Play again');
  await says(p, end); await axe(p, 'the result'); if (versus) assert.match(await p.locator('.riv-end').getAttribute('aria-label'), /^You [\d,]+, the computer [\d,]+/);
  await press(p, 'Space'); await until(p, async () => !(await isOver(p)) && (await p.locator('.mini.is-on').count()) > 0, 'the game to begin again'); await held(p, 'Play again'); assert.equal(await rival.count(), versus ? 1 : 0, 'the computer'); if (versus) assert.match(await rival.getAttribute('aria-label'), /^The computer has \d+$/);
};
/** Esc stops the game and Enter goes on, with the keyboard still in it. */
const paused = (p) => p.getByRole('dialog', { name: 'Paused' });
const pauses = async (p) => {
  await press(p, 'Escape'); await paused(p).waitFor(); assert.match((await held(p, 'the pause')).what, /Carry on/);
  await press(p, 'Enter'); await until(p, async () => !(await paused(p).count()), 'the game to go on'); await held(p, 'after the pause');
};
const url = (game, words, more = '') => `minigames.html?game=${game}&fill=1&time=0&seed=b&rush=0${words ? `&words=${w(words)}` : ''}${more}`;
/** One of the things in the picture, by its name: with its number, its letter, or the arrows and Enter. */
const choose = async (p, name, how = 'number') => {
  const list = await until(p, async () => { const h = await hits(p); return h.some((x) => x.name === name) && h; }, `“${name}” to be there`), at = list.findIndex((x) => x.name === name), n = Number(list[at].key.split(' ').find((k) => /^\d$/.test(k)) ?? at + 1);
  if (how === 'number') return press(p, String(n));
  if (how === 'letter') return press(p, 'abcdefghi'[n - 1]);
  for (let i = 0; i < 60; i++) { if ((await p.evaluate(() => document.activeElement?.matches('.mini-hit') && document.activeElement.getAttribute('aria-label'))) === name) { await held(p, `on “${name}”`); return press(p, 'Enter'); } await press(p, i < 24 ? ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'][i % 6] : ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'][((i * i * 7919 + i * 104729) >> 3) % 4]); } // no pattern after that: on a board with gaps the same few steps can go round and round
  assert.fail(`the arrows never come to “${name}”`);
};
const HOW = ['number', 'letter', 'arrows'];
/** Each question of a game where one of several is right, the first with a wrong answer before it. */
const answers = async (p, { ask = clue, right = (c) => WORD[c], hows = HOW, wrong = true } = {}) => {
  let before = '', n = 0;
  while (!(await isOver(p))) {
    const q = await until(p, async () => { if (await isOver(p)) return 'over'; const c = await ask(p); return c && c !== before && right(c) ? c : ''; }, 'the next question'); if (q === 'over') break; before = q;
    const good = right(q), was = await count(p);
    if (!n && wrong) { const bad = await until(p, async () => (await hits(p)).find((x) => x.name !== good)?.name, 'something wrong to choose'); await choose(p, bad); await says(p, bad, was); await held(p, 'a wrong answer'); }
    const how = hows[n++ % hows.length]; await choose(p, good, how); await says(p, 'Right. ', was).catch((e) => { throw Error(`${how}: ${e.message}`); }); await held(p, 'a right answer');
  }
  assert.ok(n, 'nothing was asked');
};
for (const g of ['popup', 'balloon', 'fruit']) check('choose', g, async () => { const p = await open(url(g, W), { look: 'simple' }); await begin(p); await axe(p, 'the start'); await pauses(p); await answers(p); await finish(p); return p; });
const SORT = { chair: 'Furniture', apple: 'Food', bread: 'Food' };
check('choose', 'sort', async () => { const p = await open(url('sort', Object.entries(SORT).map((x) => x.join(':')).join('|')), { look: 'simple' }); await begin(p); await axe(p, 'the start'); await pauses(p); await answers(p, { ask: async (q) => (await heard(q)).findLast((x) => SORT[x]) ?? '', right: (c) => SORT[c] }); await finish(p); return p; });
check('choose', 'safari', async () => {
  const p = await open(url('safari', 'ship:sheep|cup:cap', '&recorded=ship|cup'), { look: 'simple' }); await begin(p); await pauses(p);
  for (const [n, word] of ['ship', 'cup'].entries()) { await until(p, async () => new RegExp(`Word ${n + 1} / `).test(await p.locator('.pp-asked').first().textContent()), 'the next word'); const was = await count(p); await choose(p, word, HOW[n]); await says(p, `Right. ${word}`, was); await held(p, 'a right answer'); }
  await finish(p); return p;
});
const ODD = [{ w: '*carrot, apple, banana, pear', c: 'It’s a vegetable.' }, { w: '*sofa, plate, cup, bowl', c: 'It’s furniture.' }, { w: '*run, slow, quick, tall', c: 'It’s a verb.' }];
const askBtns = (p) => p.locator('.mini-ask .mini-choices button').allInnerTexts();
check('choose', 'odd', async () => {
  const p = await open(`minigames.html?game=odd&fill=1&time=0&seed=b&items=${w(JSON.stringify(ODD))}&keep=${w('{"each":0,"why":1}')}`, { look: 'simple' }); await begin(p); await axe(p, 'the set'); await pauses(p);
  for (const [i, [word, why, bad]] of [['carrot', 'It’s a vegetable.', 'apple'], ['sofa', 'It’s furniture.', 'cup'], ['run', 'It’s a verb.', 'tall'], ['carrot', 'It’s a vegetable.', '']].entries()) { // the first one went wrong, so it comes back
    const was = await count(p); await until(p, async () => (await hits(p)).some((x) => x.name === word), `the set of “${word}”`); if (!i) { await choose(p, bad); await says(p, bad, was); await held(p, 'a wrong answer'); }
    await choose(p, word, HOW[i % 3]); await says(p, `Why is “${word}”`, was); await held(p, 'the odd one');
    const at = (await askBtns(p)).findIndex((x) => x.trim() === why); assert.ok(at >= 0, 'the reasons are not there');
    if (i === 0) await press(p, String(at + 1)); else if (i === 1) await press(p, 'abc'[at]); else { for (let k = 0; k < 5 && (await onName(p)) !== why; k++) await press(p, 'ArrowDown'); await held(p, 'a reason'); await press(p, 'Enter'); }
    await says(p, why, was); await held(p, 'a reason given');
  }
  await finish(p); return p;
});

// The two quiz games: every question by its number, its letter, or the arrows and Enter.
const QUIZ = [['went | goes | gone | going', 'We ___ to the beach yesterday.'], ['much | many | few | lots', 'How ___ milk is there?'], ['than | that | then | as', 'My bag is heavier ___ yours.'], ['at | in | on | to', 'The film starts ___ eight.'], ['well | good | nice | fine', 'She sings very ___.']].map(([w, c]) => ({ w, c }));
const quiz = (g) => `minigames.html?game=${g}&fill=1&time=0&seed=b&items=${w(JSON.stringify(QUIZ))}`;
for (const g of ['ladder', 'double']) check('choose', g, async () => {
  const p = await open(quiz(g), { look: 'simple' }), all = () => p.locator('.mini-quiz-answers button'), now = () => p.evaluate(() => { const q = document.querySelector('.mini-quiz:not(.is-got, .is-missed)'); return q && !q.querySelector('.mini-quiz-answers [aria-disabled]') ? q.querySelector('.mini-quiz-ask').textContent : ''; });
  await begin(p); await until(p, now, 'the question'); await axe(p, 'the question'); await pauses(p); let before = '', n = 0;
  while (!(await isOver(p))) {
    const ask = await until(p, async () => { if (await isOver(p)) return 'over'; const a = await now(); return a !== before && a; }, 'the next question'); if (ask === 'over') break; before = ask;
    await p.waitForTimeout(500); // A press as a question comes up was meant for the one before, and is not taken.
    const good = QUIZ.find((q) => ask.includes(q.c.split('___')[1].trim())).w.split(' | ')[0], was = await count(p), at = (await all().evaluateAll((l) => l.map((b) => b.querySelector('.mini-quiz-word').textContent.trim()))).indexOf(good), how = n++ % 3;
    if (how === 0) await press(p, String(at + 1)); else if (how === 1) await press(p, 'abcd'[at]);
    else { for (let i = 0; i < 30 && !(await onName(p)).includes(`. ${good}`); i++) await press(p, ['ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowUp'][i % 4]); await held(p, 'an answer'); assert.ok((await onName(p)).includes(`. ${good}`), 'the arrows never come to the answer'); await press(p, 'Enter'); }
    await says(p, /^Right\. (?!Right)/, was); await held(p, 'a right answer');
  }
  assert.ok(n >= 3, `only ${n} were asked`); await finish(p, /coins|won/i); return p;
});

check('move', 'maze', async () => {
  const p = await open(url('maze', W, '&share=maze'), { look: 'simple' }); await begin(p); await axe(p, 'the maze'); await pauses(p);
  // The arrows and W A S D run; a number runs to its door.
  const spot = () => p.evaluate(() => JSON.stringify(window.miniPlay?.()?.m?.v ?? null));
  for (const k of ['ArrowLeft', 'd', 'ArrowRight', 'a', 's']) {
    // Already at the end of that path, there is nowhere to run: step back, then the key has to steer.
    for (let go = 0; ; go++) {
      const was = await spot(); await press(p, k);
      if (await until(p, async () => (await spot()) !== was, `${k} to steer`, 2000).then(() => true, (e) => { if (go > 2) throw e; return false; })) break;
      await press(p, { ArrowLeft: 'ArrowRight', a: 'ArrowRight', d: 'ArrowLeft', ArrowRight: 'ArrowLeft', s: 'ArrowUp' }[k]); await p.waitForTimeout(200);
    }
    await p.waitForTimeout(250);
  } await held(p, 'running');
  // Caught on the way: back at the start, and off again.
  await until(p, async () => { if (await isOver(p)) return true; const good = WORD[await clue(p)]; const n = (await hits(p)).find((x) => x.name === good)?.key; if (n) await press(p, n); await p.waitForTimeout(700); return false; }, 'the end of the maze', 120000);
  assert.ok((await heard(p)).some((x) => /^Right\. ticket/.test(x)), 'nothing says that a door was right'); await finish(p); return p;
});
check('move', 'track', async () => {
  const p = await open(`minigames.html?game=track&fill=1&time=0&seed=b&share=track&words=${w(W.split('|').slice(0, 3).join('|'))}`, { look: 'simple' }); await begin(p); await pauses(p);
  const spot = () => p.evaluate(() => JSON.stringify(window.miniPlay?.()?.m?.v ?? null));
  for (const k of ['ArrowLeft', 'ArrowRight', 'a', 'd', 'w']) { const was = await spot(); await press(p, k); await until(p, async () => (await spot()) !== was, `${k} to steer`, 4000); await p.waitForTimeout(700); } await held(p, 'running');
  // The question and its answers are read at one go: the runner is at the gates a few seconds after they come up, and a machine that draws slowly takes a second for each look.
  await until(p, async () => { const { ask, list } = await p.evaluate(() => ({ ask: document.querySelector('.mini-plate > span')?.innerText ?? '', list: [...document.querySelectorAll('.mini-hit')].map((e) => ({ name: e.getAttribute('aria-label'), key: e.getAttribute('aria-keyshortcuts') ?? '' })) })); if (!list.length) return isOver(p); const at = list.find((x) => x.name === WORD[ask]); if (at) await press(p, at.key.split(' ')[0] || String(list.indexOf(at) + 1)); await p.waitForTimeout(120); return false; }, 'the end of the run', 120000).catch(async (e) => { throw Error(`${e.message}\n${await notes(p)}`); });
  // Three questions take about forty seconds. Longer: some were asked again, and the log says why.
  const long = await p.evaluate(() => performance.now() / 1000); if (long > 75) console.log(`The run took ${Math.round(long)} s:\n${await notes(p)}`);
  assert.match(await done(p).innerText(), /3 of 3 right/); await says(p, /is right/); await finish(p); return p;
});

const typeIt = async (p, text) => { for (const ch of text) { await press(p, ch); await p.waitForTimeout(40); } };
check('type', 'bridge', async () => {
  const words = { 'You drink it.': 'coffee', 'Flowers grow here.': 'garden', 'It is cold.': 'icecream' }, p = await open(url('bridge', 'coffee:You drink it.|garden:Flowers grow here.|ice cream:It is cold.'), { look: 'simple' });
  await begin(p); await axe(p, 'the letters'); await pauses(p); let before = '', n = 0;
  while (!(await isOver(p))) {
    const q = await until(p, async () => { if (await isOver(p)) return 'over'; const c = await clue(p); return c !== before && words[c] ? c : ''; }, 'the next word'); if (q === 'over') break; before = q; const was = await count(p);
    // A wrong letter by the arrows, then two letters by the arrows and Enter, then the others typed. M is a letter here.
    if (!n++) { await until(p, async () => (await hits(p)).length > 0, 'the letters'); await choose(p, (await hits(p)).find((x) => x.name !== words[q][0]).name, 'arrows'); await says(p, 'is not next', was); await held(p, 'a wrong letter'); for (const ch of words[q].slice(0, 2)) { await choose(p, ch, 'arrows'); await held(p, 'a letter'); } await typeIt(p, words[q].slice(2)); } else await typeIt(p, words[q]);
    await says(p, 'Right.', was); await held(p, 'a word');
  }
  await finish(p); return p;
});
check('type', 'train', async () => {
  const p = await open(url('train', 'She sings songs on Sunday.:What does she do?|I like tea.:'), { look: 'simple' }); await begin(p); await axe(p, 'the train'); await pauses(p);
  // Four words begin with S: the letter finds the one that comes next, and the arrows find any of them.
  await choose(p, 'songs', 'arrows'); await says(p, 'is not next'); await held(p, 'a wrong word');
  await typeIt(p, 'sssos'); await says(p, 'Right. She sings songs on Sunday.'); await held(p, 'a sentence');
  await until(p, async () => (await hits(p)).some((x) => x.name === 'tea'), 'the next sentence'); await choose(p, 'I', 'arrows'); await held(p, 'a word'); await typeIt(p, 'lt'); await finish(p); return p;
});
check('type', 'echo', async () => {
  const p = await open(url('echo', 'She lives in Rome.:|I like tea.:', `&recorded=${w('She lives in Rome.|I like tea.')}`), { look: 'simple' }); await begin(p); await pauses(p);
  for (const [letters, said] of [['slir', 'She lives in Rome.'], ['ilt', 'I like tea.']]) {
    const was = await count(p); await until(p, async () => (await hits(p)).some((x) => x.name === 'Listen'), 'Listen'); await press(p, 'Space'); await until(p, async () => (await hits(p)).length > 2, 'the bubbles'); await axe(p, 'the bubbles');
    if (letters === 'slir') { await choose(p, 'Rome', 'arrows'); await says(p, 'is not next', was); }
    await typeIt(p, letters); await says(p, `Right. ${said}`, was); await held(p, 'a sentence');
  }
  await finish(p); return p;
});
check('type', 'bugs', async () => {
  const p = await open(url('bugs', 'She goes to school.:She go to school.|I am a boy.:I am boy.', '&lives=9'), { look: 'simple' }); await begin(p); await axe(p, 'the hunt'); await pauses(p);
  const open1 = async (word, good) => { const was = await count(p); await choose(p, word, 'arrows'); await says(p, 'Choose the right words', was); await axe(p, 'the answers'); await held(p, 'a word opened'); const at = (await hits(p)).filter((x) => x.key), good1 = at.find((x) => x.name === good); assert.ok(good1, `“${good}” is not offered: ${at.map((x) => x.name)}`); return { at, good: good1 }; };
  const one = await open1('go', 'goes'), bad = one.at.find((x) => x.name !== 'goes'); let was = await count(p); await press(p, bad.key.split(' ')[0]); await says(p, `Not ${bad.name}`, was); await held(p, 'a wrong word'); await press(p, one.good.key.split(' ')[0]); await says(p, 'Right. She goes to school.', was); await held(p, 'a sentence');
  await until(p, async () => (await hits(p)).some((x) => x.name === 'boy'), 'the next sentence'); const two = await open1((await hits(p)).find((x) => x.name === 'boy').name, 'a boy'); await press(p, 'abcd'[Number(two.good.key[0]) - 1]); await finish(p); return p;
});

check('tap', 'drums', async () => {
  const p = await open('minigames.html?game=drums&fill=1&time=0&seed=b&words=banana:ba-NA-na|cat:cat&recorded=banana|cat', { look: 'simple' }); await begin(p); await axe(p, 'the drums'); await pauses(p); let was = await count(p);
  await press(p, '2', '1', '1'); await says(p, /not/i, was); await held(p, 'a wrong beat'); await p.waitForTimeout(500);
  await press(p, '1', 'b', 'a'); await says(p, 'Right. banana', was); await until(p, async () => (await clue(p)) === 'cat' && (await hits(p)).length > 0, 'the next word'); await p.waitForTimeout(700);
  was = await count(p); await tabTo(p, 'Big drum'); await held(p, 'the drum'); await press(p, 'Enter'); await says(p, 'Right. cat', was);
  // The word that went wrong comes back.
  await until(p, async () => (await clue(p)) === 'banana' && (await hits(p)).length > 0, 'the word that is back'); await p.waitForTimeout(700); was = await count(p); await press(p, '1', '2', '1'); await says(p, 'Right. banana', was); await finish(p); return p;
});
check('tap', 'potato', async () => {
  const p = await open('minigames.html?game=potato&fill=1&time=0&seed=b&words=Jobs:', { look: 'simple' }); await begin(p); await axe(p, 'the potato'); await pauses(p);
  // The space bar stops the game when the keyboard is on Pause, and passes the potato everywhere else.
  await tabTo(p, 'Pause'); await press(p, 'Space'); await paused(p).waitFor(); await press(p, 'Space'); await until(p, async () => !(await paused(p).count()), 'the game to go on');
  await until(p, async () => { if (await isOver(p)) return true; await press(p, 'Space'); await p.waitForTimeout(600); return false; }, 'the potato to go off', 90000); await says(p, /went off after ([2-9]|\d\d) passes/); await finish(p); return p;
});
const PAST = [['go', 'went'], ['see', 'saw'], ['buy', 'bought'], ['take', 'took|taked|taken'], ['make', 'made'], ['write', 'wrote'], ['come', 'came'], ['eat', 'ate'], ['think', 'thought']];
const noughts = (more = '') => `minigames.html?game=noughts&fill=1&time=0&seed=b&items=${w(JSON.stringify(PAST.map(([a, c]) => ({ w: a, c }))))}&keep=${w('{"level":0}')}${more}`;
check('tap', 'noughts', async () => {
  const p = await open(noughts(), { look: 'simple' }); await begin(p); await pauses(p);
  for (let n = 0; ; n++) {
    await until(p, async () => (await isOver(p)) || /Your turn/.test(await clue(p)), 'the learner’s turn'); if (await isOver(p)) break; if (!n) await axe(p, 'the board');
    const list = await until(p, async () => { const h = await hits(p); return h.length && h; }, 'the squares'), one = list[Math.floor(list.length / 2)], was = await count(p); await choose(p, one.name, n % 2 ? 'arrows' : 'number'); await p.locator('.mini-ask').waitFor();
    const word = await until(p, async () => { const c = await clue(p); return PAST.some((x) => x[0] === c) && c; }, 'the verb of the square'), right = PAST.find((x) => x[0] === word)[1].split('|'); await says(p, word, was);
    if (await p.locator('.mini-ask input').count()) { await until(p, async () => /^input/.test((await focus(p)).what), 'the box to have the keyboard'); await held(p, 'the box'); await p.keyboard.type(right[0]); await press(p, 'Enter'); }
    else await press(p, 'abc'[(await askBtns(p)).findIndex((x) => x.trim() === right[0])]);
    await says(p, /is right|^Finished/, was); await held(p, 'an answer');
  }
  await finish(p); return p;
});
check('tap', 'missing', async () => {
  const p = await open(`minigames.html?game=missing&fill=1&time=0&seed=b&keep=${w('{"rounds":2,"by":0}')}`, { look: 'simple' }); await begin(p); await pauses(p); let n = 0;
  while (n < 30) {
    await until(p, async () => (await isOver(p)) || (await p.locator('.mini-ask .mini-choices button:enabled').count()) > 0, 'something to answer'); if (await isOver(p)) break; if (!n) await axe(p, 'the answers');
    const all = await p.locator('.mini-ask .mini-choices button').evaluateAll((x) => x.map((b) => (b.disabled ? '' : b.textContent.trim()))), at = all.findIndex(Boolean), was = await count(p);
    if (++n % 3 === 1) await press(p, 'abcdefghi'[at]); else if (n % 3 === 2) await press(p, String(at + 1)); else { for (let k = 0; k < 9 && (await onName(p)) !== all[at]; k++) await press(p, 'ArrowRight'); await held(p, 'an answer'); await press(p, 'Enter'); }
    await says(p, /^(Right|Not|Finished)/, was); await held(p, 'an answer given');
  }
  await finish(p); return p;
});

// ---------------------------------------------------------------- the other games in a lesson (test/games-page.tsx)
const gurl = (kind, more = '') => `games.html?kind=${kind}${more}`;
const game = (p, f, arg) => p.evaluate(([f, arg]) => new Function('g', 'arg', `return (${f})(g, arg)`)(window.game, arg), [String(f), arg]);
const start = async (kind, more, opts = {}) => { const p = await open(gurl(kind, more), { size: [1100, 860], ...opts }); await p.locator('.ca, .pk').first().waitFor({ timeout: 120000 }); if (/goFish|ships|secret/.test(kind) && !opts.plain) await p.locator('[data-ready]').waitFor({ timeout: 90000 }); await p.waitForTimeout(300); await press(p, 'Tab', 'Tab'); await held(p, `${kind}: the first Tab`); await axe(p, kind); return p; };
/** With the arrows to the thing with this name, going where it is as somebody would who sees it. */
const arrowTo = async (p, name) => {
  for (let i = 0; i < 40; i++) {
    if ((await onName(p)).includes(name)) { await held(p, `on “${name}”`); return; }
    await press(p, await p.evaluate((name) => { const all = [...document.querySelectorAll('button, [role=button]')], to = all.find((e) => (e.getAttribute('aria-label') || e.textContent).includes(name))?.getBoundingClientRect(), a = document.activeElement.getBoundingClientRect(); if (!to) return 'ArrowRight'; const x = to.left + to.width / 2 - a.left - a.width / 2, y = to.top + to.height / 2 - a.top - a.height / 2; return document.activeElement.matches('button, [role=button]') && Math.abs(y) > Math.min(a.height, to.height) / 2 ? (y > 0 ? 'ArrowDown' : 'ArrowUp') : x > 0 ? 'ArrowRight' : 'ArrowLeft'; }, name));
  }
  assert.fail(`the arrows never come to “${name}”, but to ${(await focus(p)).what}`);
};
const said = async (p, words, from) => { await says(p, words, from); await held(p, `after “${words}”`); };
check('lesson', 'board game', async () => {
  const p = await start('board'); let n = 0;
  await until(p, async () => { if (await game(p, (g) => Object.values(g.s.positions).some((x) => x >= g.c.items.length - 1))) return true; const was = await count(p), seq = await game(p, (g) => g.s.seq); await press(p, n++ % 2 ? 'Space' : 'Enter'); const key = n % 2 ? 'Enter' : 'Space'; let at = Date.now(); await until(p, async () => { if (await game(p, (g, seq) => g.s.seq > seq, seq)) return true; /* Pressed while the last one was still rolling: that rolls nothing. */ if (Date.now() - at > 1500) { at = Date.now(); await press(p, key); } return false; }, 'the die to roll'); if (n < 4) await said(p, /rolled \d/, was); await until(p, async () => (await p.locator('.bp-die:enabled').count()) > 0 || game(p, (g) => g.s.phase !== 'running'), 'the die to be ready', 20000).catch(() => {}); return false; }, 'somebody to finish', 240000);
  return p;
});
check('lesson', 'bingo', async () => {
  const p = await start('bingo', '&me=p0'), card = await game(p, (g) => g.s.cards.p0.slice(0, g.c.settings.gridSize ?? 4)), size = card.length;
  await game(p, (g) => { for (const i of g.c.items) g.act({ type: 'call', itemId: i.id }, 'teacher'); });
  // The first row, with the arrows and Enter or Space.
  for (let i = 0; i < size; i++) { const on = p.locator('.ca-bingo .ca-cell').nth(i); if (card[i] !== '__free__') { await press(p, i % 2 ? 'Space' : 'Enter'); await until(p, async () => (await on.getAttribute('aria-pressed')) === 'true', 'the square to be marked', 4000); await held(p, 'a square marked'); } if (i < size - 1) await press(p, 'ArrowRight'); }
  const was = await count(p); await tabTo(p, 'Bingo'); await press(p, 'Enter'); await said(p, 'Your card has a winning pattern', was); return p;
});
/** Put them in order: Enter picks one up, the arrows move it, Enter puts it down. */
const order = async (p, right) => {
  const now = () => game(p, (g) => g.s.order), at = () => p.evaluate(() => document.activeElement.dataset.flip), go = async (id) => { for (let i = 0; i < 20 && (await at()) !== id; i++) { const ids = await now(); await press(p, ids.indexOf(id) > ids.indexOf(await at()) ? 'ArrowDown' : 'ArrowUp'); } assert.equal(await at(), id, 'the arrows do not reach it'); };
  const first = await now(); if (!(await p.evaluate(() => document.activeElement.matches('[data-lift]')))) await tabTo(p, ':');
  // Escape puts it back.
  await press(p, 'Space', 'ArrowDown'); await until(p, async () => (await now()).join() !== first.join(), 'it to move', 4000); await held(p, 'one picked up'); await press(p, 'Escape'); await until(p, async () => (await now()).join() === first.join(), 'Escape to put it back', 4000); await says(p, 'is back where it was'); await held(p, 'one put back');
  for (let i = 0; i < right.length; i++) { if ((await now())[i] === right[i]) continue; await go(right[i]); await press(p, 'Enter'); for (let k = (await now()).indexOf(right[i]); k > i; k--) { await press(p, 'ArrowUp'); await until(p, async () => (await now()).indexOf(right[i]) === k - 1 && (await at()) === right[i], 'it to move up', 4000); } await press(p, 'Enter'); await says(p, `is now ${i + 1} of`); await held(p, 'one put down'); }
};
for (const kind of ['strips', 'dominoes']) check('lesson', kind === 'strips' ? 'strip story' : 'dominoes in order', async () => { const p = await start(kind); await order(p, await game(p, (g) => g.c.items.map((i) => i.id))); await tabTo(p, 'Check the order'); const was = await count(p); await press(p, 'Enter'); await said(p, 'The order is correct', was); return p; });
check('lesson', 'order and rank', async () => { const p = await start('ranking', '&people=1&me=p0'); await order(p, await game(p, (g) => [...g.s.order].reverse())); await tabTo(p, 'We agree'); await press(p, 'Space'); await said(p, 'Everyone has agreed'); return p; });
for (const play of ['solo', 'hands']) check('lesson', `dominoes ${play}`, async () => {
  const p = await start('dominoes', `&people=${play === 'solo' ? 1 : 2}&set=${w(JSON.stringify({ dominoPlay: play }))}`), left = () => game(p, (g) => Object.values(g.s.hands).flat().length); let n = 0;
  await until(p, async () => {
    if (!(await left())) return true; const before = await left(), move = await game(p, (g) => { const ids = g.c.items.map((i) => i.id), line = g.s.lines?.[g.who] ?? g.s.line, hand = g.s.hands[g.who]; for (let k = 0; k < hand.length; k++) { const at = ids.indexOf(hand[k]); if (!line.length || at === (ids.indexOf(line.at(-1)) + 1) % ids.length) return [k, 'end']; if ((at + 1) % ids.length === ids.indexOf(line[0])) return [k, 'start']; } return null; });
    if (!move) { await tabTo(p, 'No tile fits'); await press(p, 'Enter'); await p.waitForTimeout(200); return false; }
    if (!n++) { await press(p, '1'); await until(p, async () => (await onName(p)).includes('of the line'), 'an end of the line to have the keyboard', 4000); await held(p, 'an end'); await press(p, 'Escape'); assert.equal(await p.locator('.dm-in-hand.picked').count(), 0, 'Escape puts the tile back'); await held(p, 'a tile put back'); }
    await press(p, n % 2 ? String(move[0] + 1) : 'abcdefgh'[move[0]]); await until(p, async () => (await p.locator('.dm-in-hand.picked').count()) > 0, 'a tile to be picked', 4000); assert.match(await onName(p), /of the line/, 'a tile is picked and the keyboard is not on the line yet');
    if (n % 2) await press(p, move[1] === 'start' ? '1' : '2'); else { for (let i = 0; i < 6 && !(await onName(p)).includes(move[1] === 'start' ? 'at the start' : 'at the end'); i++) await press(p, 'ArrowRight'); await held(p, 'an end'); await press(p, 'Enter'); }
    await until(p, async () => (await left()) < before, 'the tile to be on the table', 6000); await held(p, 'a tile placed'); return false;
  }, 'every tile to be on the table', 90000); await said(p, /line is complete|finished their line/); return p;
});
check('lesson', 'Pelmanism', async () => {
  const p = await start('memory'), left = () => game(p, (g) => g.s.deck.filter((id) => !Object.values(g.s.pairs ?? {}).flat().includes(id)).length); let n = 0;
  await until(p, async () => {
    const pair = await game(p, (g) => { const up = [...document.querySelectorAll('.ca-mcard')], open = g.s.deck.map((id, i) => ({ id, i, of: g.s.deckMap[id].itemId })).filter((x) => !up[x.i].disabled); if (g.s.faceUp.length === 1) { const of = g.s.deckMap[g.s.faceUp[0]].itemId; return [open.find((x) => x.of === of)?.i]; } return open.length ? [open[0].i, open.find((x) => x.of !== open[0].of)?.i ?? -1, open.find((x, k) => k && x.of === open[0].of)?.i] : null; });
    if (!pair) return true; n++;
    // First two that don't match, turned back with Space. Then the pairs, by number, by letter and with the arrows.
    const turn = async (i) => { if (n % 3 === 1 && i < 9) await press(p, String(i + 1)); else if (n % 3 === 2) await press(p, 'abcdefghijklmnop'[i]); else { await arrowTo(p, `card ${i + 1}`); await press(p, 'Enter'); } await until(p, async () => (await p.locator('.ca-mcard').nth(i).getAttribute('class')).includes('up'), `card ${i + 1} to turn`, 4000); await held(p, 'a card turned'); };
    if (n === 1) { await turn(pair[0]); await turn(pair[1]); await p.getByRole('button', { name: 'Turn back and change turns' }).waitFor(); await p.waitForTimeout(250); await held(p, 'two that don’t match'); await press(p, 'Space'); await until(p, () => game(p, (g) => !g.s.faceUp.length), 'the cards to turn back', 4000); await held(p, 'the cards turned back'); return false; }
    await turn(pair[0]); await turn(pair[2] ?? pair[0]); return !(await p.locator('.ca-mcard:enabled').count()) && !(await game(p, (g) => g.s.faceUp.length));
  }, 'every pair', 90000); return p;
});
check('lesson', 'opinion line', async () => { const p = await start('opinion', '&me=p0'); await press(p, 'ArrowRight', 'ArrowRight', 'ArrowLeft'); assert.equal(await p.locator('[role=slider]').getAttribute('aria-valuenow'), '55'); await held(p, 'the pin'); await tabTo(p, 'Save my position'); await press(p, 'Enter'); await until(p, () => game(p, (g) => g.s.opinions.p0?.value === 55), 'the pin to be saved'); await held(p, 'the pin saved'); return p; });
check('lesson', 'survey', async () => { const p = await start('survey', '&me=p0'); await press(p, '2', 'c', '1'); const a = await game(p, (g) => g.c.items.map((i) => i.options.indexOf(g.s.answers.p0?.[i.id]))); assert.deepEqual(a.slice(0, 3), [1, 2, 0], 'a number or a letter answers one question after the other'); await held(p, 'an answer'); await press(p, 'ArrowDown', 'Enter'); await held(p, 'another answer'); return p; });
check('lesson', 'find someone who', async () => { const p = await start('findSomeone', '&me=p0'); await press(p, 'Enter'); await p.getByRole('dialog').waitFor(); await axe(p, 'the names'); await until(p, async () => /^input/.test((await focus(p)).what), 'the search to have the keyboard'); await p.keyboard.type('Leo'); await press(p, 'ArrowDown', 'Enter'); await until(p, () => game(p, (g) => Object.values(g.s.answers.p0 ?? {}).includes('p1')), 'the name to be there', 5000); await held(p, 'a name added'); return p; });
check('lesson', 'spot the difference', async () => { const p = await start('spot', '&me=p0'); if (!(await onName(p)).includes('arrow keys')) await tabTo(p, 'arrow keys'); await press(p, 'ArrowRight', 'ArrowRight', 'Enter'); await said(p, /1 mark · 1 difference found/); return p; });
check('lesson', 'taboo', async () => { const p = await start('taboo', '&me=p0'); const at = await game(p, (g) => g.s.cardIndex); await press(p, 'g'); await until(p, () => game(p, (g, at) => g.s.cardIndex !== at, at), 'the next word', 5000); await held(p, 'a word guessed'); await press(p, 's'); await until(p, () => game(p, (g, at) => g.s.cardIndex !== at + 1, at), 'the word after it', 5000); await held(p, 'a word skipped'); return p; });
check('lesson', 'language maze', async () => { const p = await start('languageMaze', '&me=p0'); for (const [k, word] of [['ArrowRight', 'went'], ['s', 'eat'], ['d', 'ate']]) { const was = await count(p); await press(p, k); await held(p, `the way to ${word}`); await press(p, 'Enter'); await said(p, word === 'ate' ? /Finish|out/ : `‘${word}’`, was); } return p; });
check('lesson', 'logic grid', async () => { const p = await start('logicGrid', '&me=p0'), want = await game(p, (g) => g.c.settings.logicSolution); for (let r = 0; r < want.length; r++) { const name = await game(p, (g, [r, k]) => `${g.c.settings.logicRows[r]}, ${g.c.settings.logicColumns[k]}`, [r, want[r]]); await arrowTo(p, name); await press(p, 'Enter', 'Space'); await until(p, async () => (await onName(p)).endsWith(': yes'), 'the square to say yes', 4000); } const was = await count(p); await tabTo(p, 'Check the grid'); await press(p, 'Enter'); await until(p, async () => (await count(p)) > was, 'the check to say something'); await held(p, 'the grid checked'); return p; });
check('lesson', 'four-sided tiles', async () => {
  const p = await start('tiles', '&me=p0'), cols = await p.locator('.ft-row').first().locator('.ft-tile').count();
  const at = () => p.evaluate(() => [...document.querySelectorAll('.ft-tile')].indexOf(document.activeElement)), go = async (to) => { for (let i = 0; i < 12 && (await at()) !== to; i++) { const a = await at(); await press(p, Math.floor(a / cols) < Math.floor(to / cols) ? 'ArrowDown' : Math.floor(a / cols) > Math.floor(to / cols) ? 'ArrowUp' : a < to ? 'ArrowRight' : 'ArrowLeft'); } assert.equal(await at(), to); };
  const n = await p.locator('.ft-tile').count();
  for (let i = 0; i < n; i++) { const from = await game(p, (g, i) => g.s.tilePlaces.findIndex((id) => g.s.tileMap[id].at === i), i); if (from !== i) { await go(from); await press(p, 'Enter'); await go(i); await press(p, 'Enter'); await until(p, () => game(p, (g, i) => g.s.tileMap[g.s.tilePlaces[i]].at === i, i), 'the tiles to change places', 4000); } await go(i); for (let k = 0; k < 4 && (await game(p, (g, i) => { const id = g.s.tilePlaces[i]; return (((g.s.tileTurns[id] ?? 0) + g.s.tileMap[id].offset) % 4) !== 0; }, i)); k++) { await press(p, 'r'); await p.waitForTimeout(60); } await held(p, 'a tile placed'); }
  await tabTo(p, 'Check'); await press(p, 'Enter'); await said(p, /touching edge/); assert.match(await p.locator('.ft p[role=status]').innerText(), /Every touching edge/); return p;
});
check('lesson', 'snap', async () => { const p = await start('snap'); let snaps = 0; await until(p, async () => { if (!(await game(p, (g) => g.s.snapLeft))) { if (await game(p, (g) => g.s.phase !== 'ended')) await press(p, 's'); /* the last card matches: someone still wins the pile */ return true; } const was = await count(p), t = await game(p, (g) => g.s.snapTurned ?? 0); await press(p, 't'); await until(p, () => game(p, (g, t) => g.s.snapTurned > t, t), 'a card to turn', 4000); await held(p, 'a card turned'); if (await game(p, (g) => g.s.snapPile.length >= 2 && g.s.snapTurned % 3 === 0)) { snaps++; await press(p, 's'); await said(p, /won the pile|called Snap/, was); } return false; }, 'the last card', 60000); assert.ok(snaps); await says(p, 'That was the last card'); return p; });
check('lesson', 'counters on a board', async () => {
  const p = await start('counters'), was = await count(p); await arrowTo(p, 'You can move here'); await press(p, 'Enter'); await until(p, () => game(p, (g) => !!g.s.counterMove), 'the move to wait', 4000); await held(p, 'a move'); await p.context().close();
  // The teacher says yes with a number.
  const t = await start('counters', '&me=teacher'); await arrowTo(t, 'You can move here'); await press(t, 'Enter'); await until(t, () => game(t, (g) => !!g.s.counterMove), 'the move to wait', 4000); await t.getByRole('button', { name: 'Accept the move' }).waitFor(); await t.waitForTimeout(150); await press(t, '1'); await said(t, /moved to/); void was; return t;
});
check('lesson', 'hangman', async () => { const p = await start('hangman', `&people=1&me=p0&set=${w('{"mode":"individual"}')}`), word = await game(p, (g) => g.c.items.find((i) => i.id === g.s.hangman.item).title.toLowerCase()), bad = [...'zxqjv'].find((l) => !word.includes(l)); await press(p, bad); await until(p, () => game(p, (g) => g.s.hangman.wrong.length === 1), 'a wrong letter', 4000); await held(p, 'a wrong letter'); for (const l of new Set(word.replace(/[^a-z]/g, ''))) { await press(p, l); await p.waitForTimeout(60); await held(p, 'a letter'); } await said(p, 'Well guessed'); await press(p, 'Space'); await until(p, () => game(p, (g) => g.s.hangman.status === 'playing' && g.s.hangman.at === 1), 'the next word', 4000); await held(p, 'the next word'); return p; });
check('lesson', 'find your partner', async () => { const p = await start('findPartner', '&people=2&me=p0'); await press(p, '1'); await said(p, /You chose/); return p; });
for (const kind of ['crossword']) check('lesson', kind, async () => { const p = await start(kind), words = await game(p, (g) => g.key.layout); for (const x of words) { await tabTo(p, x.clue, 60); await press(p, 'Enter'); await typeIt(p, x.word); } const v = await game(p, (g) => g.v); assert.ok(words.every((x) => [...x.word].every((ch, i) => (v[x.dir === 'across' ? `${x.row},${x.col + i}` : `${x.row + i},${x.col}`] ?? '').toUpperCase() === ch.toUpperCase())), 'both words are written'); await held(p, 'the last letter'); return p; });
check('lesson', 'word search', async () => { const p = await start('wordsearch'), { placed, size } = await game(p, (g) => ({ placed: g.key.placed, size: g.pub.size })); let r = 0, c = 0; const go = async (r2, c2) => { while (r !== r2) { await press(p, r2 > r ? 'ArrowDown' : 'ArrowUp'); r += Math.sign(r2 - r); } while (c !== c2) { await press(p, c2 > c ? 'ArrowRight' : 'ArrowLeft'); c += Math.sign(c2 - c); } }; assert.ok(size); for (const x of placed) { const [dr, dc] = Array.isArray(x.dir) ? x.dir : String(x.dir).split(',').map(Number), n = x.word.length - 1; await go(x.row, x.col); await press(p, 'Enter'); await says(p, 'last letter'); await go(x.row + dr * n, x.col + dc * n); await press(p, 'Enter'); await held(p, 'a word marked'); } assert.ok((await game(p, (g) => g.v.length)) >= placed.length, 'the words are marked'); return p; });
check('lesson', 'word snake', async () => { const p = await start('snake'), placed = await game(p, (g) => g.key.placed); let at = 0; const go = async (to) => { while (at !== to) { await press(p, to > at ? 'ArrowRight' : 'ArrowLeft'); at += Math.sign(to - at); } }; for (const x of placed) { await go(x.start); await press(p, 'Enter'); await said(p, 'last letter'); await go(x.start + x.word.length - 1); await press(p, 'Space'); await held(p, 'a word marked'); } assert.ok((await game(p, (g) => g.v.length)) >= placed.length, 'the words are marked'); return p; });
for (const mode of ['cards', 'wheel', 'boxes']) check('lesson', `random pick, ${mode}`, async () => { const p = await start(`pick-${mode}`); for (let n = 0; n < 4; n++) { const was = await count(p); await until(p, async () => (await p.locator('.pk button:enabled:not(.pk-chip, .pk-reset, .pk-again)').count()) > 0, 'the next one', 15000); const key = mode === 'boxes' ? String(n + 1) : n % 2 ? 'Space' : 'Enter'; let at = 0; await until(p, async () => { if (await game(p, (g, n) => g.s.h.length > n, n)) return true; if (Date.now() - at > 5000) { at = Date.now(); await press(p, key); } return false; }, 'a card', 12000); await until(p, async () => (await count(p)) > was, 'the card to be said', 15000); await held(p, 'a card drawn'); } return p; });

// Go fish, Battleships and Secret picture, with the picture and in their plain version.
for (const plain of [false, true]) {
  const as = plain ? ', plain' : '';
  check('table', `go fish${as}`, async () => {
    const p = await start('goFish', '&people=2&look=adult', { plain }); let n = 0;
    await until(p, async () => {
      const f = await game(p, (g) => ({ step: g.s.fish.step, n: g.s.fish.n })); if (f.step === 'won') return true; const was = await count(p), on = (sel) => p.locator(sel).count(), next = () => until(p, () => game(p, (g, n) => g.s.fish.n > n, f.n), `the game to go on from “${f.step}”`, 6000); n++;
      if (f.step === 'look') { await tabTo(p, 'Deal the cards'); await press(p, 'Enter'); await next(); return false; }
      if (f.step === 'ask') {
        // A card and what goes with it by number, then who (there is only one here), then Space to ask.
        await press(p, String(1 + (n % 3))); await until(p, async () => (await on('.gft-choices button:not([disabled]), .gf-choice, [data-next]')) > 0, 'what goes with the card', 5000); await p.waitForTimeout(200); await held(p, 'a card chosen'); // Only one left to ask for is chosen by itself, and “Ask Leo” has the keyboard a moment later.
        // One the learner already has can't be asked for: the first that can, by its own number or letter.
        const free = await p.evaluate(() => { const all = [...document.querySelectorAll('.gft-choices button, .gf-choice')]; return Math.max(0, all.findIndex((x) => !x.disabled)); });
        await press(p, n % 2 ? String(free + 1) : 'abc'[free]); await until(p, async () => (await p.getByRole('button', { name: /^Ask \w+$/ }).last().count()) > 0 && (await on('[aria-keyshortcuts=Space]:enabled')) > 0, 'the Ask button', 5000); await p.waitForTimeout(200); await held(p, 'what to ask for'); await press(p, n % 2 ? 'Enter' : 'Space'); await next();
      } else if (f.step === 'answer') { const has = await game(p, (g) => g.s.fish.hands[g.s.fish.ask.to].includes(g.s.fish.ask.card)); await until(p, async () => (await on('[aria-keyshortcuts^=Y]:enabled')) > 0, 'the answers', 5000); await press(p, has ? (n % 2 ? '1' : 'y') : n % 2 ? '2' : 'n'); await next(); }
      else if (f.step === 'please') { await until(p, async () => (await on('[aria-keyshortcuts=Space]:enabled')) > 0, 'the polite question', 5000); await press(p, 'Space'); await next(); }
      else if (f.step === 'give') { await press(p, '1'); await until(p, async () => (await on('[aria-keyshortcuts=Space]:enabled')) > 0, 'Give this card', 5000).catch(async () => { await press(p, '2'); await until(p, async () => (await on('[aria-keyshortcuts=Space]:enabled')) > 0, 'Give this card', 5000); }); await p.waitForTimeout(200); await held(p, 'a card to give'); await press(p, 'Space'); await next(); }
      if (n < 8) { await until(p, async () => (await count(p)) > was, 'it to be said', 8000); await held(p, `after “${f.step}”`); } return n > 40;
    }, 'a family of four', 200000); return p;
  });
  check('table', `battleships${as}`, async () => {
    const p = await start('ships', '&people=2&look=adult', { plain });
    const words = async (cell) => p.evaluate(async ([config, cell]) => { const { gridWords } = await import('/src/communicative/gridgame/game.ts'), { sentenceAt, cellAt } = await import('/src/communicative/gridgame/sentences.ts'); return sentenceAt(gridWords(config), ...cellAt(cell)); }, [await game(p, (g) => ({ kind: g.c.kind, settings: g.c.settings, items: g.c.items, id: g.c.id })), cell]);
    const cellIn = () => p.evaluate(() => document.activeElement?.dataset?.cell ?? ''), toGrid = async () => { for (let i = 0; i < 20 && !(await cellIn()); i++) await press(p, 'Tab'); assert.ok(await cellIn(), 'Tab never comes to the squares'); };
    const shipAt = () => p.evaluate(() => /ship|boat|submarine|destroyer|carrier|cruiser/i.test(document.activeElement?.getAttribute('aria-label') ?? ''));
    for (const side of ['a', 'b']) {
      if (side === 'a') {
        await toGrid(); await held(p, 'a square'); for (let i = 0; i < 70 && !(await shipAt()); i++) await press(p, i % 9 === 8 ? 'ArrowDown' : Math.floor(i / 9) % 2 ? 'ArrowLeft' : 'ArrowRight'); assert.ok(await shipAt(), 'the arrows never come to a ship');
        const was = await count(p); await press(p, 'Enter'); await says(p, 'Now move the ship', was); const from = await cellIn(); for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) { await press(p, k); for (let i = 0; i < 20 && (await cellIn()) === from; i++) await p.waitForTimeout(50); if ((await cellIn()) !== from) break; } assert.notEqual(await cellIn(), from, 'the ship does not move'); await held(p, 'a ship moved'); await press(p, 'Escape'); await says(p, 'back where it was', was);
      }
      await tabTo(p, 'Start'); await press(p, 'Enter'); await until(p, () => game(p, (g, side) => g.s.grid.ships.ready[side], side), 'the ships to be ready'); await held(p, 'the ships placed');
    }
    // Three shots and their answers: a square with Enter, its sentence typed, the answer by number.
    for (let n = 0; n < 3; n++) {
      await until(p, () => game(p, (g) => g.s.grid.step === 'fire'), 'the next shot'); await until(p, async () => (await p.locator('.gg-grid[data-can]').count()) > 0, 'the sea'); await toGrid(); for (let i = 0; i < n; i++) await press(p, i % 2 ? 'ArrowUp' : 'ArrowRight'); const cell = await cellIn(); await press(p, 'Enter'); await until(p, async () => (await p.locator('.gg-type input').count()) > 0, 'the box'); await held(p, 'a square chosen'); if (!n) await axe(p, 'a shot');
      if (!/^input/.test((await focus(p)).what)) await tabTo(p, 'Type the sentence').catch(async () => { for (let i = 0; i < 20 && !/^input/.test((await focus(p)).what); i++) await press(p, 'Tab'); });
      await p.keyboard.type(await words(cell)); await press(p, 'Enter'); await until(p, () => game(p, (g) => g.s.grid.step === 'answer'), 'the other side to answer'); await held(p, 'a shot');
      const was = await count(p); await until(p, async () => (await p.locator('.gg-answers button:enabled').count()) > 0, 'the answers'); for (const k of ['1', '2', '3']) { await press(p, k); await p.waitForTimeout(200); if (await game(p, (g) => g.s.grid.step !== 'answer')) break; } await until(p, () => game(p, (g) => g.s.grid.step !== 'answer'), 'the answer'); await until(p, async () => (await count(p)) > was, 'the answer to be said'); await held(p, 'an answer');
    }
    return p;
  });
  check('table', `secret picture${as}`, async () => {
    const p = await start('secretPicture', '&people=2&look=adult', { plain });
    const cellIn = () => p.evaluate(() => document.activeElement?.dataset?.cell ?? ''), toGrid = async () => { for (let i = 0; i < 20 && !(await cellIn()); i++) await press(p, 'Tab'); assert.ok(await cellIn(), 'Tab never comes to the squares'); };
    if (await game(p, (g) => g.s.grid.step === 'place')) for (const side of ['a', 'b']) { await until(p, async () => (await p.locator('.gg-grid[data-can]').count()) > 0, 'the points'); await toGrid(); for (const k of ['ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowUp', 'ArrowRight']) { await press(p, 'Enter', k); await p.waitForTimeout(40); } await held(p, 'a point'); if (await p.locator('.gg-name').count()) { for (let i = 0; i < 20 && !/^input/.test((await focus(p)).what); i++) await press(p, 'Tab'); await p.keyboard.type('house'); } await tabTo(p, 'Start'); await press(p, 'Enter'); await until(p, () => game(p, (g, side) => !!g.s.grid.secret.pictures[side], side), 'the picture to be ready'); await held(p, 'the picture drawn'); }
    // They say a point aloud and the listener marks it with the arrows and Enter.
    const next = () => game(p, (g) => { const t = g.s.grid.turn; return { cell: g.s.grid.secret.pictures[t].cells[g.s.grid.secret.marks[t].length], n: g.s.grid.secret.marks[t].length, t, step: g.s.grid.step }; });
    await until(p, async () => (await p.locator('.gg-grid[data-can]').count()) > 0 || (await p.locator('.gg-type input').count()) > 0, 'something to do'); const now = await next();
    if (await p.locator('.gg-grid[data-can]').count()) { await toGrid(); const xy = (c) => c.split(/[-:,.]/).map(Number), [r, c] = xy(now.cell); for (let i = 0; i < 40; i++) { const [a, b] = xy(await cellIn()); if (a === r && b === c) break; await press(p, a < r ? 'ArrowUp' : a > r ? 'ArrowDown' : b < c ? 'ArrowRight' : 'ArrowLeft'); } await press(p, 'Enter'); }
    await held(p, 'a point marked'); await axe(p, 'the game'); return p;
  });
}

// ---------------------------------------------------------------- the other looks, the plain version, and several games on one page
const QUICK = {
  popup: url('popup', W), balloon: url('balloon', W), fruit: url('fruit', W), maze: url('maze', W), track: url('track', W), sort: url('sort', 'chair:Furniture|apple:Food|bread:Food'), safari: url('safari', 'ship:sheep|cup:cap', '&recorded=ship|cup'), drums: url('drums', 'banana:ba-NA-na|cat:cat', '&recorded=banana|cat'),
  bridge: url('bridge', 'coffee:You drink it.'), train: url('train', 'I like tea.:'), echo: url('echo', 'I like tea.:', '&recorded=I%20like%20tea.'), bugs: url('bugs', 'She goes to school.:She go to school.'), potato: url('potato', 'Jobs:'),
  ladder: quiz('ladder'), double: quiz('double'), odd: `minigames.html?game=odd&fill=1&time=0&seed=b&items=${w(JSON.stringify(ODD))}`, noughts: noughts(), missing: `minigames.html?game=missing&fill=1&time=0&seed=b&keep=${w('{"rounds":2,"by":0}')}`,
};
const FIRST = { bridge: 'c', train: 'i', maze: 'ArrowLeft', track: 'ArrowLeft', potato: 'Space', echo: 'Space', bugs: 'ArrowRight' };
for (const [group, look, plain] of [['young', 'young'], ['adult', 'adult'], ['plain', 'simple', true]]) for (const [g, path] of Object.entries(QUICK)) check(group, g, async () => {
  const p = await open(path, { look, plain }); await begin(p); const some = () => p.locator('.mini-hit, .mini-quiz-answers button:not([aria-disabled]), .mini-plain button:enabled, .mini-ask button:enabled').count(); await until(p, async () => (await some()) > 0, 'something to press');
  await axe(p, 'the game'); const was = await count(p); await press(p, 'Tab'); await held(p, 'Tab');
  // The arrows go to an answer, with a ring round it; in a game that is steered they steer.
  if (plain || !['maze', 'track'].includes(g)) { await press(p, 'ArrowRight'); await until(p, async () => { if (await p.evaluate(() => document.activeElement?.matches('.mini-hit, .mini-quiz button, .mini-plain button, .mini-ask button'))) return true; await press(p, 'ArrowRight'); return false; }, 'the arrows to come to an answer', 8000); await held(p, 'an answer'); }
  if (SHOTS && ((look === 'young' && g === 'sort') || (look === 'adult' && g === 'odd') || (plain && g === 'noughts'))) await picture(path, plain ? 'simple' : look, g);
  await p.evaluate(() => { document.activeElement.blur(); document.querySelector('.mini').focus(); window.__keyed.length = 0; });
  if (!plain || !['maze', 'track'].includes(g)) { const key = FIRST[g] ?? '1'; if (g === 'bugs') { await press(p, 'ArrowRight', 'Enter'); await held(p, 'a word'); } else { if (g === 'missing') await until(p, async () => (await p.locator('.mini-ask button:enabled, .mini-plain .mini-choices button:enabled').count()) > 0, 'the answers', 60000); await until(p, async () => {
    // What pops up, floats or flies isn't always there: the number of one that is.
    const k = ['popup', 'balloon', 'fruit'].includes(g) && !plain ? await p.evaluate(() => document.querySelector('.mini-hit[data-key]')?.dataset.key) : key; if (!k) return false;
    await press(p, k); await p.waitForTimeout(60); return (await p.evaluate(() => window.__keyed.length)) > 0;
  }, `${key} to be shown to the others`, 8000); await p.waitForTimeout(300); await held(p, `after ${key}`); } }
  await until(p, async () => (await count(p)) > 0, 'something to be said'); void was; await pauses(p); return p;
});
// What’s missing is typed in every look but the young one: the box has the keyboard by itself, a wrong word and the right one are both typed, and the game is played to its end.
const THINGS = ['cup', 'plate', 'egg', 'bread', 'knife', 'milk', 'spoon'].map((x) => ({ w: x, c: '' }));
for (const [group, look, plain] of [['type', 'simple'], ['adult', 'adult'], ['plain', 'simple', true]]) check(group, 'missing, typed', async () => {
  const p = await open(`minigames.html?game=missing&fill=1&time=0&seed=b&share=typed&items=${w(JSON.stringify(THINGS))}&keep=${w('{"rounds":2}')}`, { look, plain }); await begin(p);
  // What has gone, from the game's own rules: a drawn table can't be read.
  const gone = () => p.evaluate(async (items) => { const [r, c] = await Promise.all([import('/src/minigames/rules.ts'), import('/src/minigames/classicRules.ts')]), play = window.miniPlay(), i = r.currentWord({ game: 'missing', items, settings: { rounds: 2 } }, play); return i === null ? null : { i, word: items[c.trayAt(items, { rounds: 2 }, r.seedOf(play), i).answers[0]].w }; }, THINGS);
  const type = async (text) => { const was = await count(p); await press(p, 'Control+a'); await p.keyboard.type(text); await press(p, 'Enter'); return was; }; let last = null, n = 0, back = 0;
  while (!(await isOver(p))) {
    const now = await until(p, async () => { if (await isOver(p)) return 'over'; const g = await gone(); return g && g.i !== last && (await p.locator('.mini-ask input:enabled').count()) > 0 && g; }, 'the box to type in', 60000); if (now === 'over') break; last = now.i; if (now.i >= 1000) back++;
    await until(p, async () => /^input/.test((await focus(p)).what), 'the box to have the keyboard'); await held(p, 'the box');
    if (!n++) { await axe(p, 'the box'); await says(p, /^Not/, await type('lorry')); await held(p, 'a wrong word'); await until(p, async () => /^input/.test((await focus(p)).what), 'the box to have the keyboard still'); }
    await says(p, /^(Right|Finished)/, await type(now.word)); await held(p, 'the right word');
  }
  assert.equal(n, 3, 'two rounds, and the one that went wrong'); assert.equal(back, 1); await finish(p); return p;
});
/** The ring in a look, at twice the size. */
const picture = async (path, look, name) => { const p = await open(path, { look, scale: 2 }); await begin(p); await until(p, async () => (await hits(p)).length > 1, 'the answers'); await p.waitForTimeout(2500); await until(p, async () => { await press(p, 'ArrowRight'); return p.evaluate(() => !!document.activeElement?.matches('.mini-hit')); }, 'the arrows to come to an answer'); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/ring-${look}-${name}.png` }); await p.context().close(); };
check('page', 'only the game with the keyboard answers', async () => {
  const p = await open(gurl('taboo,hangman', `&me=p0&people=2&set=${w('{"mode":"individual"}')}`), { size: [1100, 860] }); await p.locator('.ca-kind-hangman .ca-tg-key').first().waitFor();
  const taboo = () => p.locator('.ca-taboo-word').innerText(), gone = () => p.locator('.ca-tg-key:disabled').count(), word = await taboo();
  await p.locator('.ca-tg-key').first().focus(); await press(p, 'Tab', 'g'); await until(p, async () => (await gone()) === 1, 'the letter to be played', 4000); assert.equal(await taboo(), word, 'the other game answered as well');
  // Shortcuts of the browser are left alone, and so is somebody who types.
  await press(p, 'Control+b', 'Alt+c'); assert.equal(await gone(), 1); await p.getByLabel('Something else on the page').focus(); await p.keyboard.type('gsab 12'); assert.equal(await p.getByLabel('Something else on the page').inputValue(), 'gsab 12'); assert.equal(await gone(), 1); assert.equal(await taboo(), word);
  // No trap: Tab goes on out of every game, and back.
  await p.locator('.ca-tg-key:enabled').last().focus(); await tabTo(p, 'Something else', 10).catch(async () => assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Something else on the page')); await press(p, 'Shift+Tab'); assert.ok((await focus(p)).in); return p;
});
check('page', 'a minigame lets the keyboard go, and keeps it on the whole screen', async () => {
  const p = await open(url('popup', W).replace('&fill=1', ''), { look: 'simple' }); await begin(p); let out = false; for (let i = 0; i < 20 && !out; i++) { await press(p, 'Tab'); out = !(await focus(p)).in; } assert.ok(out, 'Tab never leaves the game');
  await p.locator('.mini').focus(); await tabTo(p, 'Full screen'); await press(p, 'Enter'); await p.locator('.mini.is-full').waitFor(); for (let i = 0; i < 24; i++) { await press(p, i < 12 ? 'Tab' : 'Shift+Tab'); assert.ok((await focus(p)).in, 'the keyboard is behind the game'); }
  await tabTo(p, 'Leave full screen'); await press(p, 'Enter'); await until(p, async () => !(await p.locator('.mini.is-full').count()), 'the game to be small again'); await held(p, 'small again');
  // M turns the sound off and on where M is no answer.
  const was = await count(p); await press(p, 'm'); await says(p, /Sound (off|on)/, was); return p;
});

// ---------------------------------------------------------------- run
let failed = 0, ran = 0; const began = Date.now();
{ const p = await open(url('popup', W), { look: 'simple' }); await p.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 240000 }); await p.context().close(); }
for (const c of checks) {
  if (ONLY.length && !ONLY.some((o) => c.name.toLowerCase().includes(o))) continue;
  ran++; versus = false;
  // TRIES=2 (the workflows): a check that fails is run once more, and the log says so. A busy machine draws slowly.
  for (let left = Number(process.env.TRIES ?? 1); left > 0; left--) { const at = Date.now(); let ok = true; versus = false;
  try { const p = await c.run(); assert.deepEqual(p.errors, [], 'errors in the page'); console.log(`✓ ${c.name} (${Math.round((Date.now() - at) / 1000)} s)`); }
  catch (e) { ok = false; if (left === 1) failed++; console.log(`${left > 1 ? 'Once more:' : '✗'} ${c.name} (${Math.round((Date.now() - at) / 1000)} s)\n   ${String(e.stack ?? e).split('\n').slice(0, 80).join('\n   ')}`); if (process.env.FAILED) for (const [i, x] of browser.contexts().flatMap((y) => y.pages()).entries()) await x.screenshot({ path: `${process.env.FAILED}/failed-${c.name.replace(/\W+/g, '-')}-${i}.png` }).catch(() => {}); }
  for (const x of browser.contexts()) await x.close().catch(() => {});
  if (ok) break; }
}
await browser.close(); server?.kill();
assert.ok(ran, 'no check has that name');
console.log(failed ? `${failed} of ${ran} failed` : `All ${ran} can be played with a keyboard (${Math.round((Date.now() - began) / 1000)} s)`);
process.exit(failed ? 1 : 0);
