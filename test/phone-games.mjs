// Minigames on a phone feel like apps (src/minigames/phone): opened from their picture, played, paused with Back, turned, typed in, ended,
// and found on the learner's shelf. Real touches, by CDP. Journeys of test/smoke.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { learner } from './phone-learner.mjs';
import { seedPeople } from './people-seed.mjs';

const until = async (p, what, f, ms = Number(process.env.PHONE_WAIT) || 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) { last = await f().catch((e) => String(e)); if (last === true) return; } throw Error(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };

/** Three games in one lesson, one in a hidden lesson, one in a locked one and one in an exam. Runs in the page. */
const seed = () => {
  const d = JSON.parse(localStorage.mockdemo), fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/`;
  const task = (id, title, order, game, items, settings = {}, more = {}) => ({ kind: 'task', title, instructions: 'Play the game.', order, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'mini-' + id, board: false, mini: { game, title, look: 'simple', items: items.map(([w, c]) => ({ w, c })), settings: { time: 0, lives: 3, shuffle: false, sound: true, rush: false, ...settings } } } }] }, ...more });
  const lesson = (id, title, tasks, more = {}) => { fs[at + id] = { type: 'lesson', title, order: 800, hidden: false, locked: false, mode: 'online', taskCount: Object.keys(tasks).length, createdAt: Date.now() + 1000, ...more }; for (const [k, t] of Object.entries(tasks)) fs[`${at}${id}/tasks/${k}`] = t; };
  const quiz = [['am | is | are | be', 'My name’s Rosa and I … from Chile.'], ['gets | get | getting | is get', 'Lena … up at seven every day.'], ['went | go | goed | gone', 'Last summer we … to Rome.']];
  const grid = [['My name … Sam.', 'is'], ['I … tired.', 'am'], ['They … my friends.', 'are'], ['She … a doctor.', 'is'], ['We … at home.', 'are'], ['He … from Spain.', 'is'], ['It … cold today.', 'is'], ['The dogs … in the garden.', 'are'], ['You … early.', 'are']];
  const words = [['planet', 'The Earth is one.'], ['library', 'You can borrow books here.'], ['bridge', 'It takes you over a river.'], ['breakfast', 'The first meal of the day']];
  lesson('phone-games', 'Holiday games', { top: task('top', 'Win the prize', 0, 'ladder', quiz), grid: task('grid', 'Three in a row', 1, 'noughts', grid), maze: task('maze', 'Find the place', 2, 'maze', words) });
  lesson('hidden-games', 'Hidden games', { t: task('h', 'Hidden game', 0, 'fruit', words) }, { hidden: true });
  lesson('locked-games', 'Locked games', { t: task('l', 'Locked game', 0, 'fruit', words) }, { locked: true });
  lesson('exam-games', 'Exam games', { t: task('e', 'Exam game', 0, 'fruit', words, {}, { exam: true }) }, { type: 'exam' });
  lesson('part-games', 'Part games', { a: task('pa', 'Closed game', 0, 'fruit', words, {}, { locked: true }), b: task('pb', 'Unseen game', 1, 'fruit', words, {}, { hidden: true }) });
  localStorage.mockfs = JSON.stringify(fs);
};
/** A phone in the lesson of games. `full`: its browser has real full screen (Android); an iPhone's hasn't. */
async function phone(s, BASE, { full = false, reduce = false, shown = [], width, height } = {}) {
  const x = await learner(s, BASE, { seed, reduce, width, height }), { f, ctx } = x;
  await ctx.addInitScript(({ full, shown }) => {
    window.__miniQuality = 0; window.__miniIntro = false; window.awake = []; if (!full) delete Element.prototype.requestFullscreen;
    if (!localStorage.gamesReady) { localStorage.gamesReady = '1'; localStorage.setItem('mini-shown', JSON.stringify(shown)); }
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { const l = { on: true, release: async () => { l.on = false; } }; window.awake.push(l); return l; } } });
    sessionStorage.setItem('ll.pictureLater:' + sessionStorage.getItem('mockuid'), '1');
  }, { full, shown });
  const game = f.locator('.mini').first(), end = f.locator('.mini-card.is-end');
  const open = async (task) => { await f.goto(`${BASE}/learn/phone-games?task=${task}`); await f.locator('.task-frame .mini-go').waitFor().catch(async (e) => { await pic(f, 'game-failed'); throw Error(`${e.message}\n${f.url()}\n${await f.locator('body').innerText()}\n${s.errors.join('\n')}`); }); await f.waitForTimeout(500); };
  const whole = () => f.evaluate(() => { const g = document.querySelector('.mini.is-app'), b = g?.getBoundingClientRect(); return !!b && b.x === 0 && b.y === 0 && Math.abs(b.width - innerWidth) < 1 && Math.abs(b.height - innerHeight) < 1 && g.contains(document.elementFromPoint(innerWidth / 2, 3)) && g.contains(document.elementFromPoint(innerWidth / 2, innerHeight - 3)); });
  const awake = () => f.evaluate(() => window.awake.some((l) => l.on));
  const answer = (w) => f.locator('.mini-quiz-answers button').filter({ hasText: new RegExp(`${w}$`) }).first();
  // A question takes no answer in its first moments, so a double tap never answers the next one (SETTLE in prizeRules.ts). A person takes longer than this to read it.
  const choose = async (w) => { await answer(w).and(f.locator(':not([aria-disabled=true])')).waitFor(); await f.waitForTimeout(600); await answer(w).tap(); };
  const pictureTap = async () => { const b = await f.locator('.task-frame .mini').boundingBox(); await f.touchscreen.tap(b.x + b.width / 2, b.y + b.height * 0.45); };
  const turn = async (w, h) => { await f.setViewportSize({ width: w, height: h }); await f.waitForTimeout(700); };
  return { ...x, game, end, open, whole, awake, answer, choose, pictureTap, turn };
}
/** Everything that can be pressed is large enough for a thumb, on the screen, and not under anything. */
const thumbs = (f, what) => f.evaluate(async () => { await Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {}))); return [...document.querySelectorAll('.mini.is-app button, .mini.is-app input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[aria-hidden=true]'); }).flatMap((e) => {
  const r = e.getBoundingClientRect(), n = (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30);
  return [...(r.width < 43.5 || r.height < 43.5 ? [`${n} is ${Math.round(r.width)} by ${Math.round(r.height)}`] : []), ...(r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ? [`${n} is off the screen`] : [])];
}); }).then((l) => assert.deepEqual(l, [], what));

async function openPlayLeave(s, BASE, axe) {
  const x = await phone(s, BASE), { f } = x;
  await x.open('top'); const card = await f.locator('.task-frame .mini').boundingBox(), at = f.url();
  await x.pictureTap(); await until(f, 'The picture has the whole screen', x.whole); assert(await f.locator('.mini.is-app .mini-tells .gd-row svg').first().isVisible(), 'pictures show how it is played'); await pic(f, 'game-opened');
  assert.equal(await f.locator('.mini.is-app .mini-go').count(), 1, 'one Play button'); assert.equal(await x.awake(), false, 'nothing is played yet'); await thumbs(f, 'The start'); await axe(f, 'A minigame opened on a phone');
  // Back leaves it, and the page is as it was.
  await f.goBack(); await f.locator('.mini.is-app').waitFor({ state: 'detached' }); assert.equal(f.url(), at); assert.deepEqual(await f.locator('.task-frame .mini').boundingBox(), card, 'the picture is back in its place');
  await f.locator('.task-frame .mini-go').tap(); await f.locator('.mini.is-app.is-on').waitFor(); await x.answer('am').waitFor();
  // The finger shows the way once, over nothing that can be read or pressed.
  const finger = f.locator('.mini-finger'); await finger.waitFor(); await pic(f, 'game-finger');
  const over = await f.evaluate(() => { const m = document.querySelector('.mini-finger').getBoundingClientRect(); return [...document.querySelectorAll('.mini.is-app button, .mini-quiz-ask > div')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.left < m.right && m.left < r.right && r.top < m.bottom && m.top < r.bottom; }).map((e) => e.textContent); }); assert.deepEqual(over, [], 'the finger covers nothing');
  assert.ok(await f.evaluate(() => [...document.querySelectorAll('[aria-live]')].some((e) => /Tap the answer/.test(e.textContent))), 'and a screen reader says it');
  // Nothing a finger does moves the page, and the screen stays awake.
  await until(f, 'The screen stays awake', x.awake); const y = await f.evaluate(() => [scrollY, document.querySelector('.task-body')?.scrollTop ?? 0]);
  await x.touch([[[200, 200], [200, 60]]]); await finger.waitFor({ state: 'detached' }); assert.deepEqual(await f.evaluate(() => [scrollY, document.querySelector('.task-body')?.scrollTop ?? 0]), y, 'the page stays still');
  assert.equal(await f.evaluate(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('.mini.is-app').dispatchEvent(e); return e.defaultPrevented && getComputedStyle(document.querySelector('.mini.is-app')).userSelect === 'none' && getComputedStyle(document.querySelector('.mini.is-app')).touchAction !== 'auto'; }), true, 'no held menu, no chosen words, no zoom');
  assert.deepEqual(await f.locator('.mini.is-app .mini-tools button:visible').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label'))), ['Pause'], 'Pause is the only button'); await thumbs(f, 'While playing');
  const low = await x.answer('am').boundingBox(); assert.ok(low.y > 300, 'the answers are in the lower half');
  await x.choose('am'); await x.answer('gets').waitFor();
  // Turned both ways, the same question is there with all its answers.
  await x.turn(844, 390); assert.ok(await x.whole()); await x.answer('gets').waitFor(); await thumbs(f, 'On its side'); await pic(f, 'game-side');
  await x.turn(390, 844); await x.answer('gets').waitFor();
  // Back pauses first. Sound, how to play and Leave are there.
  await f.goBack(); const sheet = f.getByRole('dialog', { name: 'Paused' }); await sheet.waitFor(); await until(f, 'The phone may sleep', async () => !(await x.awake())); await thumbs(f, 'Paused'); await axe(f, 'A minigame paused on a phone'); await pic(f, 'game-paused');
  for (const n of ['Carry on', 'Start again', 'Leave']) await sheet.getByRole('button', { name: n, exact: true }).waitFor(); await sheet.locator('.gd-row').waitFor(); await sheet.getByRole('switch', { name: 'Sound' }).waitFor();
  await x.turn(844, 390); await thumbs(f, 'Paused on its side'); await x.turn(390, 844);
  await sheet.getByRole('button', { name: 'Carry on', exact: true }).tap(); await sheet.waitFor({ state: 'detached' }); await x.answer('gets').waitFor(); await until(f, 'Awake again', x.awake);
  // Back twice leaves, and the next time the game goes on from there.
  await f.goBack(); await sheet.waitFor(); await f.goBack(); await f.locator('.mini.is-app').waitFor({ state: 'detached' }); assert.equal(f.url(), at); assert.equal(await f.evaluate(() => document.documentElement.hasAttribute('data-game-on')), false);
  await f.locator('.task-frame').getByRole('button', { name: 'Carry on', exact: true }).tap(); await x.answer('gets').waitFor(); assert.equal(await finger.count(), 0, 'the finger comes once');
  await x.ctx.close();
}

async function endAndNext(s, BASE, axe) {
  const x = await phone(s, BASE, { shown: ['ladder', 'noughts', 'maze'] }), { f } = x, { end } = x;
  await x.open('top'); await f.locator('.task-frame .mini-go').tap(); await f.locator('.mini.is-app.is-on').waitFor();
  const play = async (l) => { for (const w of l) { await x.choose(w); await until(f, `After ${w}`, async () => (await end.count()) > 0 || !(await x.answer(w).isVisible())); } await end.waitFor(); };
  await play(['am', 'gets', 'went']); await end.getByText('Best score on this phone: 1,000,000').waitFor(); await until(f, 'The coins are counted', async () => /1,000,000/.test(await end.locator('.mini-total').innerText())); await thumbs(f, 'The end'); await axe(f, 'The end of a minigame on a phone'); await pic(f, 'game-end');
  await x.turn(844, 390); await thumbs(f, 'The end on its side'); await x.turn(390, 844);
  // The best stays on this phone only: nothing of it is in what is saved for the teacher.
  assert.equal(await f.evaluate(() => /mini-bests|Best score/.test(localStorage.mockfs)), false); assert.ok(await f.evaluate(() => !!localStorage.getItem('mini-bests')));
  await end.getByRole('button', { name: 'Play again' }).tap(); await end.waitFor({ state: 'detached' }); await x.answer('am').waitFor(); await x.choose('is'); await end.waitFor(); await end.getByText('Best score on this phone: 1,000,000').waitFor();
  // Next game is the next one of the lesson, on the whole screen all the way.
  await end.getByRole('button', { name: /^Next game/ }).tap(); await f.locator('.mini.is-app[data-game=noughts] .mini-go').waitFor(); assert.ok(await x.whole()); assert.equal(await f.locator('.mini.is-app').count(), 1); await until(f, 'Only the game is there', async () => (await f.locator('.is-crossing').count()) === 0);
  await f.getByRole('button', { name: 'Leave the game', exact: true }).tap(); await f.locator('.mini.is-app').waitFor({ state: 'detached' }); assert.equal(await x.title(), 'Three in a row', 'and leaving it is that task');
  await x.ctx.close();
}

async function typing(s, BASE) {
  const x = await phone(s, BASE, { shown: ['noughts'] }), { f } = x;
  await x.open('grid'); await f.locator('.task-frame .mini-go').tap(); await f.locator('.mini.is-app.is-on').waitFor(); await f.locator('.mini-hit').nth(2).waitFor(); await f.waitForTimeout(500);
  await f.locator('.mini-hit').nth(2).tap(); const box = f.getByRole('textbox', { name: 'Your answer' }); await box.waitFor(); assert.equal(await f.evaluate(() => document.activeElement.tagName), 'DIV', 'the keyboard waits for a tap');
  // The keyboard makes the window lower, as it does on Android.
  await box.tap(); const seen = async (what) => { const l = await f.evaluate(() => ['.mini-ask input', '.mini-ask .mini-go', '.mini-plate'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { q, top: r.top, bottom: r.bottom, left: r.left, right: r.right, W: innerWidth, H: innerHeight }; })); for (const r of l) assert.ok(r.top >= 0 && r.bottom <= r.H && r.left >= 0 && r.right <= r.W, `${what}: ${JSON.stringify(r)}`); assert.ok(l[2].bottom <= l[0].top, `${what}: the question is over the field`); };
  await x.turn(390, 480); await seen('Upright'); await f.keyboard.type('ar'); await pic(f, 'game-typing');
  await x.turn(390, 844); await x.turn(844, 390); assert.equal(await box.inputValue(), 'ar', 'turning keeps what was typed'); await box.tap(); await x.turn(844, 190); await seen('On its side'); await x.turn(844, 390); await x.turn(360, 640); assert.equal(await box.inputValue(), 'ar'); await box.tap(); await x.turn(360, 350); await seen('A small phone');
  await x.turn(360, 640); await x.ctx.close();
}

async function fullScreen(s, BASE) {
  const x = await phone(s, BASE, { full: true, reduce: true }), { f } = x, full = () => f.evaluate(() => !!document.fullscreenElement);
  await x.open('top'); await f.locator('.task-frame .mini-go').tap(); await f.locator('.mini.is-app.is-on').waitFor(); await until(f, 'Real full screen', full); await x.answer('am').waitFor(); assert.ok(await f.evaluate(() => document.querySelector('.mini.is-app').contains(document.elementFromPoint(195, 700))), 'the game is over the page');
  // With less motion the finger is there and still.
  await f.locator('.mini-finger').waitFor(); assert.equal(await f.evaluate(() => document.querySelector('.mini-finger').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length), 0, 'the finger is still');
  // Android's Back ends full screen first: that pauses the game.
  await f.evaluate(() => document.exitFullscreen()); const sheet = f.getByRole('dialog', { name: 'Paused' }); await sheet.waitFor(); await sheet.getByRole('button', { name: 'Carry on', exact: true }).tap(); await until(f, 'Full screen again', full);
  await f.getByRole('button', { name: 'Pause', exact: true }).tap(); await sheet.getByRole('button', { name: 'Leave', exact: true }).tap(); await f.locator('.mini.is-app').waitFor({ state: 'detached' }); await until(f, 'The page as it was', async () => !(await full()));
  await x.ctx.close();
}

async function shelf(s, BASE, axe) {
  const x = await phone(s, BASE, { shown: ['ladder', 'maze'] }), { f } = x, tile = (n) => f.locator('.gs-tile button').filter({ hasText: n });
  await f.goto(`${BASE}/?show=lessons`); await f.getByRole('button', { name: 'Games', exact: true }).tap(); await tile('Win the prize').waitFor(); await f.locator('.gs[aria-busy=false]').waitFor(); await pic(f, 'shelf');
  const names = await f.locator('.gs-tile b').allInnerTexts(); for (const n of ['Win the prize', 'Three in a row', 'Find the place']) assert.ok(names.includes(n), n); for (const n of ['Hidden game', 'Locked game', 'Exam game', 'Closed game', 'Unseen game']) assert.ok(!names.includes(n), `${n} isn’t theirs to play now`);
  assert.deepEqual(names.slice(0, 3), ['Win the prize', 'Three in a row', 'Find the place'], 'the newest lesson is first'); await axe(f, 'The shelf of games');
  await tile('Win the prize').tap(); await f.locator('.mini.is-app .mini-go').waitFor(); await until(f, 'The game has the screen', x.whole); await f.locator('.mini.is-app .mini-go').tap(); await x.choose('am'); await x.answer('gets').waitFor();
  await f.goBack(); await f.getByRole('dialog', { name: 'Paused' }).getByRole('button', { name: 'Leave', exact: true }).tap(); await f.waitForURL(/part=games/);
  // What was begun is over the others, and goes on where it was.
  await f.getByRole('heading', { name: 'Carry on' }).waitFor(); await f.getByRole('button', { name: /^Carry on Win the prize/ }).waitFor(); await pic(f, 'shelf-carry-on'); await f.getByRole('button', { name: /^Carry on Win the prize/ }).tap();
  await f.locator('.mini.is-app').getByRole('button', { name: 'Carry on', exact: true }).tap(); await x.choose('gets'); await x.choose('went'); await x.end.waitFor(); await x.end.getByRole('button', { name: 'Leave', exact: true }).tap(); await f.waitForURL(/part=games/); await f.getByRole('button', { name: /^Play Win the prize/ }).waitFor(); assert.equal(await f.getByRole('heading', { name: 'Carry on' }).count(), 0);
  await tile('Win the prize').locator('.gamecard-stars').waitFor();
  // Nothing shared yet says how games get here.
  await f.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); for (const k of Object.keys(fs)) if (/\/items\/[^/]+$/.test(k)) fs[k].hidden = true; localStorage.mockfs = JSON.stringify(fs); }); await f.reload(); await f.getByText('No games yet').waitFor(); await pic(f, 'shelf-empty');
  // A computer keeps its lessons as they were: no shelf, and a picture that is only a picture.
  await x.ctx.close();
}

/** The same from a message, from a link without an account, and from the teacher's own page of the game. */
async function everywhere(s, BASE, axe) {
  const demo = await seedPeople(s.p, BASE), code = await s.p.evaluate(async (chat) => {
    const fs = JSON.parse(localStorage.mockfs), mini = { game: 'ladder', title: 'Holiday questions', look: 'simple', items: ['I … late.', 'I … here.', 'I … at home.'].map((c) => ({ w: 'am | is | are | be', c })), settings: { time: 0, lives: 3, shuffle: false, sound: true, rush: false } };
    const old = Object.entries(fs).find(([k]) => k.startsWith(`chats/${chat}/msgs/`) && k.split('/').length === 4);
    fs[`chats/${chat}/msgs/game1`] = { ...old[1], by: 'teacher1', name: 'Arda', role: 'teacher', text: 'Play this', content: { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'mg-chat', mini } }] }, blocks: 1 };
    fs['sharedDocs/mg-phone'] = { kind: 'minigame', title: 'Holiday questions', owner: 'teacher1', ownerName: 'Arda', docKey: 'k', members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now(), mini };
    localStorage.mockfs = JSON.stringify(fs);
    const { httpsCallable } = await import('/test/mock/functions.ts'); return (await httpsCallable({}, 'minigameLink')({ action: 'on', docId: 'mg-phone' })).data;
  }, demo.miaChat);
  const x = await phone({ ...s, demo }, BASE, { shown: ['ladder'] }), { f } = x, card = f.locator('.gamecard', { hasText: 'Holiday questions' }).last();
  // In a message the picture opens it, and the score goes to whoever sent it.
  await f.goto(`${BASE}/people?c=${demo.miaChat}`); await card.waitFor(); const pic1 = await card.locator('img').first().boundingBox(); await f.touchscreen.tap(pic1.x + pic1.width / 2, pic1.y + pic1.height / 2); await f.locator('.mini.is-app .mini-go').waitFor(); await until(f, 'From a chat it has the whole screen', x.whole); await axe(f, 'A minigame opened from a message on a phone'); await pic(f, 'game-from-chat');
  await f.locator('.mini.is-app .mini-go').tap(); for (let i = 0; i < 3; i++) { await x.choose('am'); await f.locator('.mini-quiz-answers .is-right').waitFor({ timeout: 5000 }).catch(() => {}); } await x.end.waitFor(); await x.end.getByText('Arda can see your best score.').waitFor(); await thumbs(f, 'The end of a game from a chat'); await pic(f, 'game-from-chat-end');
  await x.end.getByRole('button', { name: 'Leave', exact: true }).tap(); await f.locator('.mini.is-app').waitFor({ state: 'detached' }); assert.match(f.url(), /people\?c=/); await card.locator('.gamecard-score').waitFor();
  // From a link, for somebody with no account.
  await f.addInitScript(() => sessionStorage.setItem('mockuid', '')); await f.goto(`${BASE}/g/${code.code}`); await f.getByLabel('Nickname', { exact: true }).fill('Mia'); await f.getByRole('button', { name: 'Go to the game', exact: true }).tap();
  await f.locator('.mini.is-app .mini-go').waitFor(); await until(f, 'From a link it has the whole screen', x.whole); await f.locator('.mini.is-app .mini-go').tap(); await x.answer('am').waitFor(); await f.goBack(); await f.getByRole('dialog', { name: 'Paused' }).waitFor(); await f.goBack(); await f.getByLabel('Nickname', { exact: true }).waitFor(); await x.ctx.close();
}

/** A teacher with a phone: the page of a game in My Files, made on the Minigames page and opened from its list. */
async function teachersOwn(s, BASE, axe) {
  const kept = await s.p.evaluate(() => {
    const fs = JSON.parse(localStorage.mockfs), g = (id, title, game, look, items) => { fs[`sharedDocs/${id}`] = { kind: 'minigame', title, owner: 'teacher1', ownerName: 'Arda', docKey: 'k', members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now(), mini: { game, title: '', look, items, settings: { time: 0, lives: 3, shuffle: false, sound: true, rush: false } } }; };
    g('mg-paper', 'Holiday questions', 'ladder', 'simple', ['I … late.', 'I … here.', 'I … at home.'].map((c) => ({ w: 'am | is | are | be', c }))); g('mg-3d', 'At the market', 'maze', 'young', [['stall', 'a small open shop'], ['coin', 'round money'], ['bag', 'you carry it'], ['price', 'what it costs']].map(([w, c]) => ({ w, c })));
    localStorage.mockfs = JSON.stringify(fs); return { ...localStorage };
  });
  const ctx = await s.ctx.browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: process.env.PHONE_SHOTS ? 3 : 1 }), f = await ctx.newPage(); f.setDefaultTimeout(Number(process.env.PHONE_WAIT) || 30000); f.on('pageerror', (e) => s.errors.push('Phone: ' + e.message));
  await f.addInitScript((l) => { window.__miniQuality = 0; window.__miniIntro = false; delete Element.prototype.requestFullscreen; if (!localStorage.copied) { for (const k in l) localStorage.setItem(k, l[k]); localStorage.copied = '1'; } sessionStorage.setItem('mockuid', 'teacher1'); }, kept);
  const app = f.locator('.mini.is-app'), sheet = f.getByRole('dialog', { name: 'Paused' });
  for (const [id, title] of [['mg-paper', 'Holiday questions'], ['mg-3d', 'At the market']]) {
    // From the list of games, as a teacher comes to it.
    await f.goto(`${BASE}/minigames`); await f.getByText(title, { exact: true }).first().tap(); await f.waitForURL(`**/doc/${id}*`); const at = f.url(); await f.locator('.mini-go').waitFor(); await axe(f, `The page of a teacher’s own game on a phone: ${title}`); await pic(f, `own-${id}`);
    await f.locator('.mini-go').first().tap(); await f.locator('.mini.is-app.is-on').waitFor(); await until(f, 'It has the whole screen', () => f.evaluate(() => { const r = document.querySelector('.mini.is-app').getBoundingClientRect(); return r.x === 0 && r.y === 0 && Math.abs(r.width - innerWidth) < 1 && Math.abs(r.height - innerHeight) < 1 && document.querySelector('.mini.is-app').contains(document.elementFromPoint(195, 820)); }));
    await f.waitForTimeout(700); await thumbs(f, `Playing ${title}`); await pic(f, `own-${id}-playing`);
    if (id === 'mg-paper') { await f.locator('.mini-quiz-answers button').filter({ hasText: /am$/ }).tap(); await f.locator('.mini-quiz-answers .is-right').waitFor(); }
    // Pause, go on, then Back twice: paused, and out to the page it came from.
    await f.getByRole('button', { name: 'Pause', exact: true }).tap(); await sheet.waitFor(); await thumbs(f, `Paused: ${title}`); await sheet.getByRole('button', { name: 'Carry on', exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
    await f.goBack(); await sheet.waitFor(); await f.goBack(); await app.waitFor({ state: 'detached' }); assert.equal(f.url(), at); await f.getByRole('button', { name: 'Game settings' }).tap(); await f.locator('.side-sheet').getByRole('tab', { name: 'Game', exact: true }).waitFor(); await pic(f, `own-${id}-settings`);
  }
  await ctx.close();
}

/** One swipe is one track, however long it is, and how each game is played is shown with no words. */
async function oneTrack(s, BASE) {
  const x = await phone(s, BASE, { shown: ['track'] }), { f } = x, lane = () => f.evaluate(() => window.miniPlay()?.m?.v?.l ?? 1);
  await f.goto(`${BASE}/test/minigames.html?game=track&share=one-track&me=Mia&people=Mia&rush=0&lives=9`); await f.locator('.mini-go').first().tap(); await f.locator('.mini.is-on .mini-steer').waitFor(); await until(f, 'The run begins', () => f.evaluate(() => Date.now() > (window.miniPlay()?.s ?? Infinity) + 800));
  const y = 460, from = 40, to = 350, line = (a, z) => [[[a, y], [z, y]]];
  await x.touch(line(from, to)); await until(f, 'A long swipe right', async () => (await lane()) === 2 || lane());
  await x.touch(line(to, from)); await until(f, 'A long swipe left goes to the middle', async () => (await lane()) === 1 || lane()); await f.waitForTimeout(500); assert.equal(await lane(), 1, 'one swipe is one track');
  await x.touch(line(to, from)); await until(f, 'The next swipe left', async () => (await lane()) === 0 || lane());
  // A swipe that begins on an answer is a swipe as well, and does not choose that answer's track.
  await f.waitForFunction(() => document.querySelectorAll('.mini.is-on .mini-hit').length === 3); const from0 = await lane(); let b = null; for (const end = Date.now() + 30000; !b && Date.now() < end;) b = await f.evaluate((n) => { const r = document.querySelectorAll('.mini.is-on .mini-hit')[n]?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null; }, from0 === 0 ? 0 : 2) ?? await f.waitForTimeout(100); assert.ok(b, 'an answer to swipe on'); const x0 = b.x + b.width / 2, y0 = b.y + b.height / 2;
  await x.touch([[[x0, y0], [from0 === 0 ? 380 : 10, y0]]]); await until(f, 'A swipe that begins on an answer', async () => (await lane()) === (from0 === 0 ? 1 : from0 - 1) || [from0, await lane()]);
  // High on the picture, above the part the game is played in, and on the question itself, a swipe is a swipe as well.
  for (const [what, top] of [['high on the picture', 260], ['on the question', 140]]) { const was = await lane(), high = (x) => [x, top]; await x.touch([was === 0 ? [high(from), high(to)] : [high(to), high(from)]]); await until(f, `A swipe ${what}`, async () => (await lane()) === (was === 0 ? 1 : was - 1) || [was, await lane()]); }
  // The finger comes down on an answer, and the answers go before it moves: the same swipe still counts.
  await f.waitForFunction(() => document.querySelectorAll('.mini.is-on .mini-hit').length === 3, null, { timeout: 60000 });
  const lane2 = await lane(), held = await f.evaluate((n) => { const r = document.querySelectorAll('.mini.is-on .mini-hit')[n]?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; }, lane2 === 0 ? 0 : 2); assert.ok(held, 'an answer to hold');
  const c = await f.context().newCDPSession(f), finger = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints }); await finger('touchStart', [{ x: held[0], y: held[1], id: 1 }]);
  await f.waitForFunction(() => !document.querySelectorAll('.mini.is-on .mini-hit').length, null, { timeout: 60000 }); const before = await lane();
  for (let k = 1; k <= 6; k++) await finger('touchMove', [{ x: held[0] + (before === 0 ? 1 : -1) * 20 * k, y: held[1], id: 1 }]); await finger('touchEnd', []); await c.detach();
  await until(f, 'A swipe that began on an answer that has gone', async () => (await lane()) === (before === 0 ? 1 : before - 1) || [before, await lane()]);
  // While an answer is shown it runs on, and a swipe still counts.
  await until(f, 'An answer is shown', () => f.evaluate(() => { const p = window.miniPlay(); return !p.d && !document.querySelectorAll('.mini.is-on .mini-hit').length; }), 60000);
  const from1 = await lane(); await x.touch(from1 === 0 ? line(from, to) : line(to, from), { ms: 60, n: 4 }); await until(f, 'A swipe while an answer is shown', async () => (await lane()) === (from1 === 0 ? 1 : from1 - 1) || [from1, await lane()], 3000);
  // Every game: pictures before Play, words only for a screen reader.
  await f.goto(`${BASE}/test/guide-sheet.html`); await f.locator('.gd-row').first().waitFor();
  const rows = await f.locator('.gd-row').evaluateAll((all) => all.map((r) => [r.querySelectorAll('svg.gd').length, [...r.querySelectorAll('svg text')].map((t) => t.textContent).join('')]));
  assert.equal(rows.length, 21, 'every game has its pictures'); assert.deepEqual(rows.filter(([n, words]) => !n || /[^123]/.test(words)), [], 'no words in the pictures');
}
/** Noughts and crosses: a tap that chooses a square is never an answer as well, once or twice quickly, wherever the answers come up. */
async function oneTap(s, BASE) {
  const x = await phone(s, BASE, { shown: ['noughts'] }), { f } = x, now = () => f.evaluate(() => window.miniPlay()?.a?.[0] ?? null);
  f.setDefaultTimeout(90000); // a computer with no graphics of its own draws this table slowly
  for (const [square, taps] of [[7, 1], [8, 1], [9, 2]]) {
    await f.goto(`${BASE}/test/minigames.html?game=noughts&fill=1&seed=b&set=0&share=tap${square}&me=Mia&people=Mia`); await f.locator('.mini-go').first().tap();
    const at = f.locator(`.mini-hit[data-point=q${square - 1}]`); await at.waitFor({ timeout: 40000 }); await f.waitForTimeout(500);
    const b = await at.boundingBox(), px = b.x + b.width / 2, py = b.y + b.height * 0.6; for (let n = 0; n < taps; n++) await f.touchscreen.tap(px, py);
    await until(f, `Square ${square} is chosen`, async () => (await now())?.q === square - 1); await f.locator('.mini-ask button').first().waitFor().catch(async (e) => { await pic(f, 'one-tap-failed'); throw e; }); await f.waitForTimeout(500);
    assert.deepEqual(await now(), { q: square - 1 }, `${taps === 1 ? 'a tap' : 'a quick double tap'} on square ${square} only chooses it`);
  }
  // An answer pressed for itself counts.
  await f.locator('.mini-ask button').first().tap(); await until(f, 'The answer counts', async () => { const k = await now(); return !!(k.r || k.x) || k; });
  await x.ctx.close();
}
export const phoneGamesJourneys = {
  'A minigame on a phone: a tap that chooses a square in Noughts and crosses never answers as well': oneTap,
  'A minigame on a phone: one swipe is one track, and pictures show how every game is played': oneTrack,
  'A minigame on a phone: a teacher’s own game opens, plays, pauses and is left, from Minigames and its page': teachersOwn,
  'A minigame on a phone: it opens from its picture like an app, Back pauses it and then leaves, and turning keeps the place': openPlayLeave,
  'A minigame on a phone: the end counts the score, keeps the best on the phone and goes on to the next game': endAndNext,
  'A minigame on a phone: the keyboard never covers the question or the field, and turning keeps what was typed': typing,
  'A minigame on a phone: real full screen where there is one, and leaving it is a Back': fullScreen,
  'A minigame on a phone: a message and a link open it in the same way': everywhere,
  'A learner’s phone: the shelf of games has what they may play, and what they began comes first': shelf,
};
