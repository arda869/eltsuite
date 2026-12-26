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
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let server = null;
if (!process.env.BASE_URL) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; ; i++) { try { if ((await fetch(`${BASE}/test/minigames.html`)).ok) break; } catch { /* not up yet */ } if (i > 120) { server.kill(); throw new Error('The test server did not start'); } await wait(500); }
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const checks = [], check = (group, name, run) => checks.push({ name: `${group}: ${name}`, run });

// ---------------------------------------------------------------- what every check needs
/** Everything a live region has said, in order. */
const heard = (p) => p.evaluate(() => window.__heard ?? []), count = async (p) => (await heard(p)).length;
const until = async (p, f, what, ms = 45000) => { for (const end = Date.now() + ms; ;) { const r = await f(); if (r) return r; if (Date.now() > end) throw Error(`Waited for: ${what}. It last said “${(await heard(p)).slice(-4).join(' / ')}”.`); await p.waitForTimeout(50); } };
const says = (p, words, from = 0) => until(p, async () => (await heard(p)).slice(from).some((x) => (words instanceof RegExp ? words.test(x) : x.includes(words))), `it to say “${words}”`, 15000);
const axe = async (p, where) => {
  if (!(await p.evaluate(() => !!window.axe))) await p.evaluate(axeSource);
  const r = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })), bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  if (bad.length) throw Error(`${where}: ${bad.map((v) => `${v.id} (${v.nodes.slice(0, 3).map((n) => `${n.target}: ${n.failureSummary?.split('\n')[1]?.trim()}`).join(', ')})`).join('; ')}`);
};
/** What has the keyboard: whether it is in the game, and whether anybody can see where it is. */
const focus = (p, inside = '.mini, .ca, .game-host') => p.evaluate((inside) => {
  const e = document.activeElement, seen = (e) => { const s = getComputedStyle(e); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 && !/rgba\(.*, 0\)|transparent/.test(s.outlineColor)) || /0px 0px 0px [2-9]/.test(s.boxShadow); };
  const ring = e && getComputedStyle(e, '::after');
  return { in: !!e?.closest(inside), seen: !!e && (seen(e) || (e.matches('.mini') && ring.content !== 'none' && parseFloat(ring.borderTopWidth) >= 2) || !!e.querySelector('.ca-spot-cursor') || (e.matches('input, textarea') && !!e.parentElement && seen(e.parentElement))), what: e ? `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).split(' ').join('.')} “${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40)}”` : 'nothing' };
}, inside);
const held = async (p, when) => { let f; for (let i = 0; i < 12; i++) { f = await focus(p); if (f.in && f.seen) return f; await p.waitForTimeout(50); } assert.ok(f.in, `${when}: the keyboard is not in the game any more but on ${f.what}`); assert.fail(`${when}: nothing shows where the keyboard is (${f.what})`); };
const open = async (path, { look, calm = false, plain = false, size = [1000, 760], scale = 1 } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: calm ? 'reduce' : 'no-preference', deviceScaleFactor: scale }), p = await ctx.newPage();
  p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.setDefaultTimeout(45000);
  await p.addInitScript(([plain]) => {
    window.__miniQuality = 0; if (plain) window.__miniPlain = true;
    // What is said: every change of the words in a live region.
    const said = (window.__heard = []), last = new WeakMap();
    const look = () => document.querySelectorAll('[aria-live]:not([aria-live=off]), [role=status], [role=alert]').forEach((e) => { const t = e.textContent.replace(/\s+/g, ' ').trim(); if (t && last.get(e) !== t) said.push(t); last.set(e, t); });
    new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true });
  }, [plain]);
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
const begin = async (p) => { await tabTo(p, 'Play'); await held(p, 'the start'); await press(p, 'Enter'); await p.locator('.mini.is-on').waitFor(); };
/** The end: said, and the keyboard is on Play again, which begins it again. */
const finish = async (p) => {
  await until(p, () => isOver(p), 'the result', 60000); const f = await held(p, 'the result'); assert.match(f.what, /Play again/, 'the keyboard is not on Play again');
  await says(p, /^(Finished|The end)\./); await axe(p, 'the result');
  await press(p, 'Space'); await until(p, async () => !(await isOver(p)) && (await p.locator('.mini.is-on').count()) > 0, 'the game to begin again'); await held(p, 'Play again');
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
  for (let i = 0; i < 60; i++) { if ((await p.evaluate(() => document.activeElement?.matches('.mini-hit') && document.activeElement.getAttribute('aria-label'))) === name) { await held(p, `on “${name}”`); return press(p, 'Enter'); } await press(p, ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'][i % 6]); }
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
  for (const [n, word] of ['ship', 'cup'].entries()) { await until(p, async () => (await p.locator('.mini-dots').getAttribute('aria-label')).includes(`${n + 1} of`), 'the next word'); const was = await count(p); await choose(p, word, HOW[n]); await says(p, `Right. ${word}`, was); await held(p, 'a right answer'); }
  await finish(p); return p;
});
const ODD = [{ w: '*carrot, apple, banana, pear', c: 'It’s a vegetable.' }, { w: '*sofa, plate, cup, bowl', c: 'It’s furniture.' }, { w: '*run, slow, quick, tall', c: 'It’s a verb.' }];
const askBtns = (p) => p.locator('.mini-ask .mini-choices button').allInnerTexts();
check('choose', 'odd', async () => {
  const p = await open(`minigames.html?game=odd&fill=1&time=0&seed=b&items=${w(JSON.stringify(ODD))}&keep=${w('{"each":0,"why":1}')}`, { look: 'simple' }); await begin(p); await axe(p, 'the set'); await pauses(p);
  for (const [i, [word, why, bad]] of [['carrot', 'It’s a vegetable.', 'apple'], ['sofa', 'It’s furniture.', 'cup'], ['run', 'It’s a verb.', 'tall']].entries()) {
    const was = await count(p); await until(p, async () => (await hits(p)).some((x) => x.name === word), `the set of “${word}”`); if (!i) { await choose(p, bad); await says(p, bad, was); await held(p, 'a wrong answer'); }
    await choose(p, word, HOW[i]); await says(p, `Why is “${word}”`, was); await held(p, 'the odd one');
    const at = (await askBtns(p)).findIndex((x) => x.trim() === why); assert.ok(at >= 0, 'the reasons are not there');
    if (i === 0) await press(p, String(at + 1)); else if (i === 1) await press(p, 'abc'[at]); else { for (let k = 0; k < 5 && (await onName(p)) !== why; k++) await press(p, 'ArrowDown'); await held(p, 'a reason'); await press(p, 'Enter'); }
    await says(p, why, was); await held(p, 'a reason given');
  }
  await finish(p); return p;
});

check('move', 'maze', async () => {
  const p = await open(url('maze', W, '&share=maze'), { look: 'simple' }); await begin(p); await axe(p, 'the maze'); await pauses(p);
  // The arrows and W A S D run; a number runs to its door.
  const spot = () => p.evaluate(() => JSON.stringify(window.miniPlay?.()?.m?.v ?? null));
  for (const k of ['ArrowLeft', 'd', 'ArrowRight', 'a', 's']) { const was = await spot(); await press(p, k); await until(p, async () => (await spot()) !== was, `${k} to steer`, 4000); await p.waitForTimeout(250); } await held(p, 'running');
  // Caught on the way: back at the start, and off again.
  await until(p, async () => { if (await isOver(p)) return true; const good = WORD[await clue(p)]; if (good && (await hits(p)).some((x) => x.name === good)) await choose(p, good); await p.waitForTimeout(700); return false; }, 'the end of the maze', 120000);
  assert.ok((await heard(p)).some((x) => /^Right\. ticket/.test(x)), 'nothing says that a door was right'); await finish(p); return p;
});
check('move', 'track', async () => {
  const p = await open(`minigames.html?game=track&fill=1&time=0&seed=b&share=track&words=${w(W.split('|').slice(0, 3).join('|'))}`, { look: 'simple' }); await begin(p); await pauses(p);
  const spot = () => p.evaluate(() => JSON.stringify(window.miniPlay?.()?.m?.v ?? null));
  for (const k of ['ArrowLeft', 'ArrowRight', 'a', 'd', 'w']) { const was = await spot(); await press(p, k); await until(p, async () => (await spot()) !== was, `${k} to steer`, 4000); await p.waitForTimeout(700); } await held(p, 'running');
  await until(p, async () => { if (await isOver(p)) return true; const good = WORD[await clue(p)], list = await hits(p), at = list.find((x) => x.name === good); if (at) await press(p, at.key.split(' ')[0] || String(list.indexOf(at) + 1)); await p.waitForTimeout(120); return false; }, 'the end of the run', 120000);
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
  was = await count(p); await tabTo(p, 'Big drum'); await held(p, 'the drum'); await press(p, 'Enter'); await says(p, 'Right. cat', was); await finish(p); return p;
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
    const word = await clue(p), right = PAST.find((x) => x[0] === word)[1].split('|'); await says(p, word, was);
    if (await p.locator('.mini-ask input').count()) { await until(p, async () => /^input/.test((await focus(p)).what), 'the box to have the keyboard'); await held(p, 'the box'); await p.keyboard.type(right[0]); await press(p, 'Enter'); }
    else await press(p, 'abc'[(await askBtns(p)).findIndex((x) => x.trim() === right[0])]);
    await says(p, /is right|^Finished/, was); await held(p, 'an answer');
  }
  await finish(p); return p;
});
check('tap', 'missing', async () => {
  const p = await open(`minigames.html?game=missing&fill=1&time=0&seed=b&keep=${w('{"rounds":2}')}`, { look: 'simple' }); await begin(p); await pauses(p); let n = 0;
  while (n < 30) {
    await until(p, async () => (await isOver(p)) || (await p.locator('.mini-ask .mini-choices button:enabled').count()) > 0, 'something to answer'); if (await isOver(p)) break; if (!n) await axe(p, 'the answers');
    const all = await p.locator('.mini-ask .mini-choices button').evaluateAll((x) => x.map((b) => (b.disabled ? '' : b.textContent.trim()))), at = all.findIndex(Boolean), was = await count(p);
    if (n++ % 2) await press(p, String(at + 1)); else { for (let k = 0; k < 9 && (await onName(p)) !== all[at]; k++) await press(p, 'ArrowRight'); await held(p, 'an answer'); await press(p, 'Enter'); }
    await says(p, /^(Right|Not|Finished)/, was); await held(p, 'an answer given');
  }
  await finish(p); return p;
});

// ---------------------------------------------------------------- run
let failed = 0, ran = 0; const began = Date.now();
{ const p = await open(url('popup', W), { look: 'simple' }); await p.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 240000 }); await p.context().close(); }
for (const c of checks) {
  if (ONLY.length && !ONLY.some((o) => c.name.toLowerCase().includes(o))) continue;
  ran++; const at = Date.now();
  try { const p = await c.run(); assert.deepEqual(p.errors, [], 'errors in the page'); console.log(`✓ ${c.name} (${Math.round((Date.now() - at) / 1000)} s)`); }
  catch (e) { failed++; console.log(`✗ ${c.name} (${Math.round((Date.now() - at) / 1000)} s)\n   ${String(e.stack ?? e).split('\n').slice(0, 5).join('\n   ')}`); if (process.env.FAILED) for (const [i, x] of browser.contexts().flatMap((y) => y.pages()).entries()) await x.screenshot({ path: `${process.env.FAILED}/failed-${c.name.replace(/\W+/g, '-')}-${i}.png` }).catch(() => {}); }
  for (const x of browser.contexts()) await x.close();
}
await browser.close(); server?.kill();
assert.ok(ran, 'no check has that name');
console.log(failed ? `${failed} of ${ran} failed` : `All ${ran} can be played with a keyboard (${Math.round((Date.now() - began) / 1000)} s)`);
process.exit(failed ? 1 : 0);
