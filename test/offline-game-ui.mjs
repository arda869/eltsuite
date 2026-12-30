// A game downloaded as one file: the real players (scripts/build-offline.mjs), the real file, opened from disk with the network
// off. Only the source's Firestore is simulated. A word game in 3D, a quiz, one in cut paper and Go fish are each played to the
// end; then the places a teacher downloads one from.
//   node scripts/build-offline.mjs && node test/offline-game-ui.mjs [part of a check’s name…]
//   OFFLINE_GAME_PORT=5345 the port of its own test server. BASE_URL uses one that is running.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { lesson } from './minigame-play.mjs';

const PORT = process.env.OFFLINE_GAME_PORT || '5345', BASE = process.env.BASE_URL || `http://127.0.0.1:${PORT}`, OUT = resolve('outputs/offline-games'), want = process.argv.slice(2);
const server = process.env.BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', PORT, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
/** Half a second of sound: a word a teacher recorded. */
const WAV = (() => { const n = 12000, b = Buffer.alloc(44 + n * 2); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 9) * 400), 44 + i * 2); return 'data:audio/wav;base64,' + b.toString('base64'); })();
const settings = { time: 0, lives: 3, shuffle: false, sound: true, rush: false };
const WORDS = [['stall', 'a small open shop'], ['coin', 'round money'], ['bag', 'you carry it']];
const mini = (game, look, items, more) => ({ game, look, title: '', items, settings, ...more });

mkdirSync(OUT, { recursive: true });
let browser, source, bad = 0;
const until = async (p, what, f, ms = 40000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await f().catch(() => false)) return; await p.waitForTimeout(80); } assert.fail(what); };
const axe = async (p, what) => { await p.evaluate(AXE); assert.deepEqual(await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)), [], what); };
const fits = async (p, what) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1), `${what}: the page scrolls`);

/** The file of one game, as the app makes it, on disk. */
async function made(name, game) {
  const file = await source.evaluate(async ({ game }) => { const { makeOfflineFile } = await import('/src/offline/export.ts'); if (game.kind) { const { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts'); const table = newCommunicativeActivity(game.kind); table.attrs.settings = { ...table.attrs.settings, look: game.look }; game = { title: game.title, space: 'offline-games', table }; } return makeOfflineFile({ game }); }, { game: { space: 'offline-games', ...game } });
  const path = resolve(OUT, name + '.html'); writeFileSync(path, file.html); return { ...file, path, data: JSON.parse(/<script id="offline-data" type="application\/json">(.*?)<\/script>/s.exec(file.html)[1]) };
}
/** It, open on a device with no network. Whatever it asks for that isn't in it is written down. */
async function opened(file, { size = { width: 1280, height: 800 }, plain = false, calm = false, phone = false, forgets = false } = {}) {
  const ctx = await browser.newContext({ offline: true, viewport: size, reducedMotion: calm ? 'reduce' : 'no-preference', ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2, screen: size } : {}) }), p = await ctx.newPage(), errors = [], asked = []; p.setDefaultTimeout(60000);
  await p.addInitScript((plain) => {
    window.__miniQuality = 0; window.__miniScene = true; if (plain) window.__miniPlain = true;
    // __said: how many sounds that came as a file were played, and not the game's own effects, which it makes itself.
    window.__said = 0; const files = new WeakSet(), decode = BaseAudioContext.prototype.decodeAudioData, go = AudioBufferSourceNode.prototype.start;
    BaseAudioContext.prototype.decodeAudioData = async function (...a) { const b = await decode.apply(this, a); files.add(b); return b; };
    AudioBufferSourceNode.prototype.start = function (...a) { if (files.has(this.buffer)) window.__said++; return go.apply(this, a); };
    window.__played = 0; const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer && Math.abs(this.buffer.duration - 0.5) < 0.02) window.__played++; return start.apply(this, a); };
  }, plain);
  // An iPhone has no real full screen, and a window in it can't be turned here.
  if (phone) await p.addInitScript(() => { delete Element.prototype.requestFullscreen; });
  // A device that lets a file keep nothing: asking for the storage is itself an error, as in a private window.
  if (forgets) await p.addInitScript(() => { for (const k of ['localStorage', 'sessionStorage', 'indexedDB']) Object.defineProperty(window, k, { configurable: true, get() { throw new DOMException('Not allowed', 'SecurityError'); } }); });
  p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) asked.push(r.url()); });
  p.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text())) errors.push(m.text()); });
  const go = async () => { await p.goto(pathToFileURL(file.path).href, { waitUntil: 'commit' }); await p.locator('#offline-cover-title').waitFor(); };
  await go();
  return { p, go, ready: () => p.locator('#offline-loading').waitFor({ state: 'detached' }), end: async () => { assert.deepEqual(errors, [], 'errors in the file'); assert.deepEqual(asked, [], 'the file asks the network for something'); await ctx.close(); } };
}
const cover = (p) => p.evaluate(async () => { await document.fonts.ready; const t = (q) => document.querySelector(q)?.textContent.trim() ?? '', i = document.querySelector('.cv-art img'); await i.decode(); return { by: t('.cv-by'), kicker: t('.cv-k'), title: t('#offline-cover-title'), says: document.querySelector('#offline-loading').textContent, art: i.naturalWidth, logo: !!document.querySelector('#offline-loading svg') }; });

const checks = {
  'a word game in 3D: the cover, pictures, formatting, keyboard, the end, and carrying on after a reload': async () => {
    const file = await made('bridge-young', { title: 'At the market', mini: mini('bridge', 'young', WORDS.map(([w, c], i) => ({ w, c, ...(i === 1 ? { cp: [PNG], about: { c0: { alt: 'A drawing of a coin' } }, rich: { c: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: c, marks: [{ type: 'bold' }] }] }] } } } : {}), notes: 'ONLY-FOR-TEACHERS' })), { teacher: 'ONLY-FOR-TEACHERS' }) });
    assert.equal(file.name, 'At the market.html'); assert.deepEqual(file.warnings, []); assert.ok(!file.html.includes('ONLY-FOR-TEACHERS'), 'something for teachers is in the file'); assert.ok(file.html.length < 3.2e6, `the file is ${file.html.length} long`);
    assert.ok(!/https?:\/\/[^"'\s<>]*(googleapis|firebase|gstatic)/.test(JSON.stringify(file.data)), 'an address is in the game');
    const { p, go, ready, end } = await opened(file), c = await cover(p);
    assert.deepEqual([c.kicker, c.title, c.by, c.logo], ['Word bridge', 'At the market', 'Prepared by Elif Kaya', true]); assert.match(c.says, /ELT Suite/); assert.match(c.says, /Opening your game/); assert.ok(c.art >= 1000);
    await p.screenshot({ path: `${OUT}/cover.png` }); await ready(); await axe(p, 'the start'); await fits(p, 'the start');
    // Its own first scene stands behind the card, from the file alone.
    await p.locator('.mini-scene img').waitFor(); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/before-play.png` });
    await p.getByRole('button', { name: 'Play', exact: true }).focus(); await p.keyboard.press('Enter'); await p.locator('.mini[data-ready], .mini-canvas').first().waitFor(); assert.equal(await p.locator('.mini-plain').count(), 0, 'it is not drawn');
    const clue = (t) => p.locator('.mini-plate', { hasText: t }).waitFor(), spell = async (w) => { for (const x of w) { await p.keyboard.press(x); await p.waitForTimeout(350); } };
    await clue('a small open shop'); await p.waitForTimeout(800); await axe(p, 'while it is played'); await spell('stall'); await clue('round money');
    await p.waitForFunction(() => { const e = document.querySelector('.mini-plate button[aria-label^="A drawing of a coin"] img'); return e?.naturalWidth > 0 && !!document.querySelector('.mini-plate .mini-ink :is(b,strong)'); });
    await p.screenshot({ path: `${OUT}/bridge.png` });
    // Closed and opened again, it is where it was.
    await go(); await ready(); const on = p.getByRole('button', { name: /^(Carry on|Play)$/ }).first(); await on.waitFor(); assert.equal(await on.innerText(), 'Carry on'); await on.click(); await clue('round money'); await p.waitForTimeout(800);
    await spell('coin'); await clue('you carry it'); await p.waitForTimeout(800); await spell('bag');
    const result = p.getByRole('dialog', { name: 'Your result' }); await result.waitFor(); assert.match(await result.innerText(), /3 of 3/); await axe(p, 'the end'); await p.screenshot({ path: `${OUT}/bridge-end.png` });
    await end();
  },
  'a quiz: its answers with keys, the helps without a class to ask, and the best score on this device': async () => {
    const ask = [['went | goes | gone | going', 'We ___ to the beach.'], ['much | many | few | lots', 'How ___ milk is there?'], ['than | that | then | as', 'It is heavier ___ yours.']];
    const file = await made('ladder-adult', { title: 'Quiz night', mini: mini('ladder', 'adult', ask.map(([w, c]) => ({ w, c }))) }), { p, ready, go, end } = await opened(file); await ready(); await axe(p, 'the start');
    await p.getByRole('button', { name: 'Play', exact: true }).click();
    for (const [w, c] of ask) {
      await p.locator('.mini-quiz:not(.is-got):not(.is-missed) .mini-quiz-answers button:not([aria-disabled])').first().waitFor(); await until(p, `“${c}” does not come`, async () => (await p.locator('.mini-quiz-ask').innerText()).includes(c.split('___ ')[1])); await p.waitForTimeout(450);
      assert.equal(await p.locator('[data-point=help-ask]').count(), 0, 'it offers a class to ask'); assert.equal(await p.locator('[data-point=help-half]').count(), 1);
      const at = (await p.locator('.mini-quiz-word').allInnerTexts()).indexOf(w.split(' | ')[0]); await p.keyboard.press('abcd'[at]); await p.locator('.mini-quiz.is-got').waitFor(); if (c === ask[0][1]) { await axe(p, 'a right answer'); await p.screenshot({ path: `${OUT}/quiz.png` }); }
    }
    const result = p.getByRole('dialog', { name: 'Your result' }); await result.waitFor(); assert.match(await result.innerText(), /You won the top prize/);
    assert.ok(await p.evaluate(() => Object.entries(localStorage).some(([k, v]) => k.endsWith('.best') && Number(v) > 0)), 'the best score is not kept');
    // The next go ends at once, and says what there was to beat.
    await result.getByRole('button', { name: 'Play again' }).click(); await result.waitFor({ state: 'detached' }); await p.locator('.mini-quiz-answers button:not([aria-disabled])').first().waitFor(); await p.waitForTimeout(450);
    const asked = await p.locator('.mini-quiz-ask').innerText(), right = ask.find(([, c]) => asked.includes(c.split('___ ')[1]))[0].split(' | ')[0]; await p.keyboard.press('abcd'[(await p.locator('.mini-quiz-word').allInnerTexts()).findIndex((x) => x !== right)]); await result.waitFor(); await result.getByText('Your best score on this device is 1,000,000.').waitFor(); await axe(p, 'the end'); await end();
  },
  'on a phone with nothing kept, a 3D game and one in cut paper: opened like an app, paused, turned and played to the end': async () => {
    const quiz = ['I … late.', 'I … here.', 'I … at home.'].map((c) => ({ w: 'am | is | are | be', c }));
    for (const [name, game] of [['phone-balloon', mini('balloon', 'young', WORDS.map(([w, c]) => ({ w, c })))], ['phone-prize', mini('ladder', 'simple', quiz)]]) {
      const file = await made(name, { title: 'At the market', mini: game }); assert.deepEqual(file.warnings, []);
      const { p, ready, end } = await opened(file, { size: { width: 390, height: 844 }, phone: true, forgets: true }); await ready();
      const pic = (n) => p.screenshot({ path: `${OUT}/${name}-${n}.png` }), done = p.locator('.mini-card.is-end'), sheet = p.getByRole('dialog', { name: 'Paused' });
      await pic('start'); await p.getByRole('button', { name: 'Play', exact: true }).tap(); await p.locator('.mini.is-app.is-on').waitFor(); assert.equal(await p.locator('.mini-plain').count(), 0, 'it is not drawn');
      await p.locator('.mini-count3').waitFor({ state: 'detached' }); await until(p, 'the first question', () => p.locator('.mini-plate, .mini-quiz-ask').first().isVisible()); await p.waitForTimeout(4500); await pic('playing');
      await p.getByRole('button', { name: 'Pause', exact: true }).tap(); await sheet.waitFor(); await pic('paused'); await sheet.getByRole('button', { name: 'Carry on', exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
      await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(900); await pic('sideways'); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(900);
      const play = async () => { for (let i = 0; i < 400 && !(await done.count()); i++) {
        if (game.game === 'ladder') await p.locator('.mini-quiz-answers button:not([aria-disabled=true])').filter({ hasText: /am$/ }).tap({ timeout: 1500 }).catch(() => {});
        else { const at = await p.evaluate(({ words, late }) => { const clue = document.querySelector('.mini-plate')?.textContent ?? '', w = words.find(([, c]) => clue.includes(c))?.[0], r = w && [...document.querySelectorAll('.mini-hit')].find((x) => x.getAttribute('aria-label')?.includes(w))?.getBoundingClientRect(); if (!r || r.top <= 170 || r.bottom >= innerHeight) return null;
          const x = r.x + r.width / 2, y = r.y + r.height / 2; if (!late) return [x, y];
          // A balloon keeps rising. On a machine so slow that a finger sent from here always comes too late, what stands at that point is pressed from the page.
          const on = document.elementFromPoint(x, y); for (const k of ['pointerdown', 'pointerup']) on?.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })); return null; }, { words: WORDS, late: i >= 40 }); if (at) await p.touchscreen.tap(...at); }
        await p.waitForTimeout(350); } if (!(await done.count())) await pic('stuck'); await done.waitFor({ timeout: 5000 }); };
      await play(); await p.waitForTimeout(1500); await pic('end'); assert.equal(await done.getByRole('button', { name: /^Next game/ }).count(), 0, 'a file has only its own game'); await axe(p, `${name}, the end`);
      // Again, from the same card, and it is a new game.
      await done.getByRole('button', { name: 'Play again', exact: true }).tap(); await done.waitFor({ state: 'detached' }); await p.locator('.mini.is-app.is-on').waitFor(); await p.getByRole('button', { name: 'Pause', exact: true }).tap(); await sheet.getByRole('button', { name: 'Leave', exact: true }).tap(); await p.locator('.mini.is-app').waitFor({ state: 'detached' }); await pic('left'); await end();
    }
  },
  'a game in cut paper, on a phone, with a teacher’s own recording and less movement': async () => {
    await source.evaluate(async (url) => { const { doc, setDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'); await setDoc(doc(db, 'classes/offline-games/media/said'), { data: url, type: 'audio/wav', size: url.length, use: 'minigame' }); }, WAV);
    const words = ['I have a red bag.', 'She likes green tea.', 'They live by the sea.'], file = await made('echo-simple', { title: '', mini: mini('echo', 'simple', words.map((w) => ({ w, c: '' })), { sounds: words.map((say) => ({ say, by: 'voice', audioId: 'said' })) }) });
    assert.deepEqual(file.warnings, []); assert.equal(file.data.mini.sounds.length, 3); assert.ok(file.html.length < 2.2e6);
    const { p, ready, end } = await opened(file, { size: { width: 390, height: 844 }, calm: true }), c = await cover(p); assert.equal(c.kicker, '', 'the game’s name stands twice'); await ready(); await fits(p, 'the start on a phone'); await axe(p, 'the start on a phone');
    await p.getByRole('button', { name: 'Play', exact: true }).click(); await p.getByRole('button', { name: /^Listen/ }).first().click(); await until(p, 'the recording is not played', () => p.evaluate(() => window.__played > 0)); await fits(p, 'the game on a phone'); await axe(p, 'the game on a phone'); await p.screenshot({ path: `${OUT}/phone.png` }); await end();
  },
  'a game with no recordings carries the AI voice, and says so when a sound couldn’t be had': async () => {
    const game = { title: 'Sounds', mini: mini('echo', 'simple', ['I have a red bag.', 'She likes green tea.', 'They live by the sea.'].map((w) => ({ w, c: '' }))) };
    const file = await made('echo-voice', game); assert.equal(Object.keys(file.data.voices).length, 3); assert.deepEqual(file.silent, []);
    const { p, ready, end } = await opened(file); await ready(); await p.getByRole('button', { name: 'Play', exact: true }).click(); await p.getByRole('button', { name: /^Listen/ }).first().click(); await until(p, 'the AI voice is not heard', () => p.evaluate(() => window.__said > 0)); await end();
    await source.evaluate(() => { localStorage.setItem('mockSpoken', 'down'); sessionStorage.clear(); }); await source.reload(); await source.evaluate(async () => { const { auth } = await import('/src/lib/firebase.ts'); auth.currentUser = { uid: 'offline-teacher', ...auth.currentUser, displayName: 'Elif Kaya' }; });
    try { assert.equal((await made('echo-silent', game)).silent.length, 3); } finally { await source.evaluate(() => localStorage.removeItem('mockSpoken')); }
  },
  'balloons in cut paper, played to the end': async () => {
    const file = await made('balloon-simple', { title: 'Shops', mini: mini('balloon', 'simple', WORDS.map(([w, c]) => ({ w, c }))) }), { p, ready, end } = await opened(file); await ready(); await p.getByRole('button', { name: 'Play', exact: true }).click();
    // On a slow machine a press can come between two questions: then, like anyone playing, it presses again.
    for (const [w, c] of WORDS) { await p.locator('.mini-plate', { hasText: c }).waitFor();
      let next = 0; await until(p, `“${w}” isn’t popped`, async () => { if (!(await p.locator('.mini-plate').innerText().catch(() => '')).includes(c) || await p.getByRole('dialog', { name: 'Your result' }).count() > 0) return true; if (Date.now() >= next) { next = Date.now() + 4000; await p.getByRole('button', { name: new RegExp(`(^|\\b)${w}\\b`) }).first().press('Enter', { timeout: 2000 }); } return false; }); }
    await p.getByRole('dialog', { name: 'Your result' }).waitFor(); await p.screenshot({ path: `${OUT}/balloons-end.png` }); await end();
  },
  'balloons against the computer: the same computer after a reload, and who has won': async () => {
    const file = await made('balloon-computer', { title: 'Shops', mini: mini('balloon', 'simple', WORDS.map(([w, c]) => ({ w, c })), { settings: { ...settings, computer: true, level: 1 } }) }), { p, go, ready, end } = await opened(file, { size: { width: 390, height: 780 } });
    const score = () => p.locator('.riv-card').getAttribute('aria-label'), begin = async (name) => { await ready(); await p.getByRole('button', { name, exact: true }).click(); await p.locator('.riv-card').waitFor(); };
    const pop = async ([w, c]) => { await p.locator('.mini-plate', { hasText: c }).waitFor(); let next = 0; await until(p, `“${w}” isn’t popped`, async () => { if (!(await p.locator('.mini-plate').innerText().catch(() => '')).includes(c) || await p.getByRole('dialog', { name: 'Your result' }).count() > 0) return true; if (Date.now() >= next) { next = Date.now() + 4000; await p.getByRole('button', { name: new RegExp(`(^|\\b)${w}\\b`) }).first().press('Enter', { timeout: 2000 }); } return false; }); };
    await begin('Play'); assert.equal(await score(), 'The computer has 0'); await fits(p, 'against the computer'); await pop(WORDS[0]); await pop(WORDS[1]); await p.locator('.mini-plate', { hasText: WORDS[2][1] }).waitFor(); const was = await score();
    await go(); await begin('Carry on'); await p.locator('.mini-plate', { hasText: WORDS[2][1] }).waitFor(); assert.equal(await score(), was, 'it did something else after a reload'); await pop(WORDS[2]);
    // Everything right is never less than the computer has.
    const board = p.getByRole('dialog', { name: 'Your result' }); await board.waitFor(); assert.match(await board.getByRole('heading').first().innerText(), /^(You win|A draw)$/); assert.match(await p.locator('.riv-end').getAttribute('aria-label'), /^You 60, the computer \d+\.$/); await end();
  },
  'every other game opens and starts, whatever games there are': async () => {
    const lines = { sort: [['cat', 'animal'], ['red', 'colour'], ['dog', 'animal'], ['blue', 'colour'], ['horse', 'animal'], ['green', 'colour']], safari: [['ship', 'sheep'], ['cup', 'cap'], ['pen', 'pan']], drums: [['banana', 'ba-NA-na'], ['table', 'TA-ble']], train: [['She often reads at home.', '']], bugs: [['My sister goes to school.', 'My sister go school.']], echo: [['She lives in Rome.', '']] }, usual = [...WORDS, ['shelf', 'you put books on it'], ['lamp', 'it gives light']];
    const all = await source.evaluate(async ({ lines, usual }) => { const { MINI_GAMES, newMini } = await import('/src/minigames/model.ts'), { MINI_SETS, setGame } = await import('/src/minigames/sets.ts'); return MINI_GAMES.map((g) => { const set = MINI_SETS.find((s) => s.game === g.k); if (!set) { const m = newMini(g.k); return { k: g.k, mini: { ...m, items: (lines[g.k] ?? usual).map(([w, c]) => ({ w, c })) } }; } const x = setGame(set); return { k: g.k, mini: { ...newMini(g.k), ...x, settings: { ...newMini(g.k).settings, ...x.settings } } }; }); }, { lines, usual });
    for (const [i, g] of all.entries()) {
      const look = ['young', 'adult', 'simple'][i % 3], file = await made('every', { title: 'Every game', mini: { ...g.mini, look } }), { p, ready, end } = await opened(file, { plain: look !== 'simple' }); assert.ok((await cover(p)).art >= 1000, g.k);
      assert.equal(Object.keys(file.data.voices ?? {}).length > 0, ['safari', 'drums', 'train', 'bugs', 'echo'].includes(g.k), `${g.k}: its sounds in the file`);
      await ready(); await p.locator('.mini-go').first().click(); await p.locator('.mini-cover').waitFor({ state: 'detached' }); await p.waitForTimeout(500); assert.equal(await p.locator('.mini[data-game]').getAttribute('data-game'), g.k); await end().catch((e) => { throw Error(`${g.k}, ${look}: ${e.message}`); });
    }
  },
  'Go fish against the computer, to the end': async () => {
    const file = await made('goFish-young', { kind: 'goFish', look: 'young', title: 'Food' }), { p, ready, go, end } = await opened(file); assert.equal((await cover(p)).kicker, 'Go fish'); await ready(); await axe(p, 'the start'); await p.getByText('You play the computer.').waitFor();
    assert.ok(Object.keys(file.data.voices).length > 20, 'the computer players’ lines are not in the file'); assert.deepEqual(file.silent, []);
    await p.getByRole('button', { name: 'Play', exact: true }).click(); await p.locator('.gft[data-ready]').waitFor(); await p.waitForTimeout(1500); await axe(p, 'at the table'); await p.screenshot({ path: `${OUT}/go-fish.png` });
    const items = file.data.table.content.map((x) => x.attrs), id = (x) => x.activityItemId, state = () => p.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('.table'))[1]).fish);
    const type = async (words) => { await p.locator('.gft-type input').fill(words); await p.locator('.gft-type').getByRole('button').first().click(); }, after = (f) => until(p, `nothing happens after ${f.step}`, async () => (await state()).n > f.n, 60000); let reloaded = false;
    for (let n = 0; n < 160; n++) {
      const f = await state(), me = f.hands.me; if (f.step === 'won') break; assert.ok(n < 159, 'the game does not end');
      if ((f.step === 'answer' ? f.ask.to : f.seats[f.turn].id) !== 'me') { await after(f); continue; }
      if (n > 0 && !reloaded) { reloaded = true; await go(); await ready(); await p.getByRole('button', { name: 'Carry on', exact: true }).click(); await p.locator('.gft[data-ready]').waitFor(); assert.equal((await state()).round, f.round); continue; }
      const of = (x) => items.find((i) => id(i) === x), hold = (m) => me.filter((x) => of(x).match === m).length;
      if (f.step === 'ask') {
        const need = items.filter((i) => !me.includes(id(i)) && hold(i.match)).sort((a, b) => hold(b.match) - hold(a.match))[0], to = f.seats.find((x) => x.id !== 'me' && f.hands[x.id].includes(id(need))) ?? f.seats.find((x) => x.id !== 'me');
        await p.locator('.gft-type input').waitFor(); await type(`${to.name}, do you have ${/s$/.test(need.title) ? 'any' : 'a'} ${need.title}?`);
      } else if (f.step === 'answer') await p.locator('.gft-acts').getByRole('button', { name: me.includes(f.ask.card) ? /^Yes/ : /^(No|Sorry|Go fish)/ }).click();
      else if (f.step === 'please') await p.locator('.gft-acts').getByRole('button', { name: /please/i }).click();
      else { await p.locator('.gft-hand').getByRole('button', { name: of(me.find((x) => x !== f.last?.card)).title, exact: true }).click(); await p.getByRole('button', { name: 'Give this card' }).click(); }
      await after(f);
    }
    assert.ok(reloaded); await p.getByRole('button', { name: 'Deal again' }).waitFor(); await axe(p, 'the end of the round'); await p.screenshot({ path: `${OUT}/go-fish-end.png` }); await end();
  },
  'Battleships and Secret picture start against the computer, on a phone too': async () => {
    for (const [kind, look, size] of [['ships', 'simple', { width: 1280, height: 800 }], ['secretPicture', 'adult', { width: 390, height: 844 }]]) {
      const file = await made(`${kind}-${look}`, { kind, look, title: 'Verbs' }), { p, ready, end } = await opened(file, { size }); await ready(); await fits(p, kind); await p.getByRole('button', { name: 'Play', exact: true }).click(); await p.locator('.gg-room').waitFor(); await p.waitForTimeout(1500); await axe(p, kind); await fits(p, kind);
      if (kind === 'ships') { await p.getByRole('button', { name: 'Start', exact: true }).click(); await until(p, 'the battle does not start', () => p.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('.table'))[1]).grid.step === 'fire')); }
      await end();
    }
  },
  'where a teacher downloads one: the game’s Share menu, Minigames, My Files and a lesson': async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: process.env.MINI_SHOTS ? 2 : 1 }), p = await ctx.newPage(), errors = []; p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + '/dev.html?seed&as=teacher'); await p.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 }); const demo = await p.evaluate(() => JSON.parse(localStorage.mockdemo));
    const saved = async (press) => { const [f] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), press()]), html = readFileSync(await f.path(), 'utf8'); assert.match(html, /id="offline-loading"/); return f.suggestedFilename(); }, shot = async (n) => { await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${n}.png` }); };
    await p.goto(BASE + '/minigames'); await p.locator('.mk-cards').getByRole('button', { name: /^Pop-ups/ }).click(); await p.waitForURL('**/doc/*');
    const share = async () => { await p.locator('.dp-share').click(); await p.getByRole('menuitem', { name: 'Download offline game', exact: true }).waitFor(); };
    // With only the samples it came with, it asks first. Without words there is nothing to play: it says what is needed.
    await share(); await p.getByRole('menuitem', { name: 'Download offline game', exact: true }).click(); await p.getByText('This game still has the sample words.', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Change the words', exact: true }).click();
    await p.getByRole('tab', { name: 'Words and clues', exact: true }).click(); await p.getByRole('button', { name: 'Clear the samples', exact: true }).click(); await p.locator('.mini-sample').waitFor({ state: 'detached' });
    await share(); await p.getByRole('menuitem', { name: 'Download offline game', exact: true }).click(); await p.getByText('This game isn’t ready to download yet.', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Got it', exact: true }).click();
    await p.getByRole('tab', { name: 'Words and clues', exact: true }).click(); await p.getByLabel('Word 1', { exact: true }).click(); for (const t of WORDS.flat()) { await p.keyboard.type(t); await p.keyboard.press('Enter'); }
    await p.getByLabel('Title of the game').or(p.locator('input.dp-title')).first().fill('Rooms at home'); await p.keyboard.press('Enter');
    await share(); await shot('app-share'); assert.equal(await saved(() => p.getByRole('menuitem', { name: 'Download offline game', exact: true }).click()), 'Rooms at home.html');
    await p.getByRole('tab', { name: 'Link', exact: true }).click(); const button = p.getByRole('button', { name: 'Download offline game', exact: true }); await button.scrollIntoViewIfNeeded(); await axe(p, 'the Link tab'); await shot('app-link'); await saved(() => button.click());
    for (const [at, row] of [['/minigames', '.af-row'], ['/my-files', '[data-sel]']]) {
      await p.goto(BASE + at); await p.locator(row, { hasText: 'Rooms at home' }).first().click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Download offline game', exact: true }).waitFor(); await shot('app-menu' + at.replace('/', '-')); assert.equal(await saved(() => p.getByRole('menuitem', { name: 'Download offline game', exact: true }).click()), 'Rooms at home.html');
    }
    // In a lesson: from the pane with the game's settings, both kinds of game.
    await lesson(p, demo, BASE, [{ id: 'og', title: 'Spell it', game: 'bridge', way: 'own' }], { teach: false });
    await p.evaluate(async (d) => { const { addTask } = await import('/src/lib/tasks.ts'), { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts'); await addTask(d.classId, d.itemId, 1, 'task', { title: 'Ask for food', instructions: '', content: { type: 'doc', content: [newCommunicativeActivity('goFish')] } }, { id: 'of' }); }, demo);
    for (const [task, click, name] of [['og', '.mini', 'Spell it.html'], ['of', '.ca-part[data-part="0:title"]', 'Ask for food.html']]) {
      await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}?task=${task}`); await p.locator(click).first().click(); await button.waitFor(); await button.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot('app-lesson-' + task); assert.equal(await saved(() => button.click()), name);
    }
    assert.deepEqual(errors, []); await ctx.close();
  },
};

try {
  if (server) for (let i = 0; i < 120; i++) { if (await fetch(BASE).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  source = await browser.newPage(); source.setDefaultTimeout(120000); await source.goto(BASE + '/test/friday-fixture.html'); await source.waitForLoadState('networkidle'); await source.reload();
  await source.evaluate(async () => { const { auth } = await import('/src/lib/firebase.ts'); auth.currentUser = { uid: 'offline-teacher', ...auth.currentUser, displayName: 'Elif Kaya' }; });
  for (const [name, run] of Object.entries(checks)) {
    if (want.length && !want.some((w) => name.includes(w))) continue;
    try { await run(); console.log('PASS ' + name); } catch (e) { bad++; console.error('FAIL ' + name + '\n', e); /* A game left open keeps drawing, and slows every check after it. */ for (const c of browser.contexts()) if (c !== source.context()) await c.close().catch(() => {}); }
  }
} finally { await browser?.close(); if (server) try { process.kill(-server.pid); } catch { /* it has stopped */ } }
process.exit(bad ? 1 : 0);
