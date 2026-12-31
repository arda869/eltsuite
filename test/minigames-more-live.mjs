// Balloon pop, Fruit catch and Speed sort in a lesson: the teacher's pane follows each answer, and two people in one
// copy, a desktop beside a phone, play one game. They are journeys of test/smoke.mjs. On their own:
//   MINI_PORT=5933 node test/minigames-more-live.mjs [part of a name…]      MINI_SHOTS=dir saves pictures.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { behind, tabs } from './tabs.mjs';

const until = async (p, what, f, ms = 40000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await f().catch((e) => { if (e.code === 'ERR_ASSERTION') throw e; return false; })) return; await p.waitForTimeout(100); } assert.fail(what); };
const WORDS = [['airport', 'A place where planes land.'], ['ticket', 'You need it to travel.'], ['suitcase', 'You carry your clothes in it.'], ['passport', 'You show it at the border.']];
const GROUPS = [['chair', 'Countable'], ['advice', 'Uncountable'], ['coffee', 'Both'], ['music', 'Uncountable']];
// For each game: its list, the word asked first, a wrong answer to it and the right one.
const GAMES = {
  balloon: { name: 'Balloon pop', items: WORDS, wrong: 'ticket', right: 'airport' },
  fruit: { name: 'Fruit catch', items: WORDS, wrong: 'suitcase', right: 'airport' },
  sort: { name: 'Speed sort', items: GROUPS, wrong: 'Uncountable', right: 'Countable' },
};
const answerOf = (g, i) => (g === 'sort' ? GAMES[g].items[i][1] : GAMES[g].items[i][0]);
const askOf = (g, i) => (g === 'sort' ? GAMES[g].items[i][0] : GAMES[g].items[i][1]);

/** One task with this game in the stand-in class, taught live. */
async function lesson(T, d, BASE, game, way) {
  const id = `more-${way}-${game}`;
  await T.setViewportSize({ width: 1440, height: 900 });
  await T.addInitScript(() => { window.__miniQuality = 0; });
  await T.evaluate(async ({ d, id, game, way, words, title }) => {
    const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts');
    const fs = JSON.parse(localStorage.mockfs), C = `classes/${d.classId}`, R = `${C}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(R) || k.startsWith(`${C}/groupSets/`) || k.startsWith(`${C}/answers/`)) delete fs[k];
    const L = Object.entries(fs).filter(([k]) => k.startsWith(`${C}/learners/`)).map(([k, v]) => ({ id: k.split('/').pop(), first: v.displayName.split(' ')[0] }));
    const pair = ['Mia', 'Leo'].map((n) => L.find((l) => l.first === n).id), rest = L.map((l) => l.id).filter((x) => !pair.includes(x));
    fs[`${C}/groupSets/pairs`] = { name: 'Pairs', createdAt: 1, groups: [{ id: 'p1', name: 'Group 1', members: pair }, { id: 'p2', name: 'Group 2', members: rest }] };
    localStorage.mockfs = JSON.stringify(fs);
    const mini = { game, title: '', items: words.map(([w, c]) => ({ w, c })), settings: { time: 0, lives: 3, shuffle: false, sound: false } };
    await addTask(d.classId, d.itemId, 0, 'task', { title, instructions: 'Play the game.', content: { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'mini-' + id, mini, board: false } }] } }, { id });
    await setTaskFlags(d.classId, d.itemId, id, { interaction: way, ...(way === 'groups' ? { grouping: 'pairs' } : {}) });
  }, { d, id, game, way, words: GAMES[game].items, title: GAMES[game].name });
  const teaching = await T.locator('.end-lesson').count() > 0;
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${id}`);
  // The second game is in a lesson that is already being taught: there the bar has End the lesson, and no way to start.
  if (!teaching) { await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Teaching/ }).click(); }
  await T.locator('.live-panel').waitFor();
  return id;
}
/** A learner's own page, with the drawn game. */
async function learner(ctx, BASE, d, name, task, size) {
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    window.__miniQuality = 0;
    // While the screens are compared, the clock stands still within a second, and moves on only between frames.
    // One function throughout: whoever keeps the clock keeps this one.
    const raf = window.requestAnimationFrame.bind(window), clock = Date.now.bind(Date); let at = 0, step = false, still = 0, ahead = 0; const real = () => clock() + ahead;
    Date.now = () => still || (step && at) || real();
    window.requestAnimationFrame = (f) => raf((t) => { at = Math.floor(real() / 1000) * 1000; f(t); });
    window.stepped = (on) => { step = on; };
    // And quite still while a finger comes down, so what is pressed is what was aimed at.
    const drawn = async () => { for (let i = 0; i < 2; i++) await new Promise((r) => raf(r)); };
    window.hold = async (on) => { if (!on) { if (still) ahead = Math.max(ahead, still - clock()); still = 0; return; } still = real(); await drawn(); };
    // The answer may be down in the grass or past the edge just now. A machine that draws a frame a second would look
    // for it only a few times in a minute, so the learner's clock goes on to the moment it can be pressed.
    window.aim = async (label) => {
      await window.hold(true);
      for (let i = 0; i < 12; i++) {
        const e = [...document.querySelectorAll('.mini-hit')].find((x) => x.getAttribute('aria-label') === label && x.dataset.point !== 'parcel');
        if (e) { const r = e.getBoundingClientRect(), at = [r.left + r.width / 2, r.top + r.height / 2]; if (e.contains(document.elementFromPoint(...at))) return at; }
        still += 900; await drawn();
      }
      return null;
    };
  });
  await p.setViewportSize(size);
  await p.goto(`${BASE}/dev.html?as=${name}`);
  await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
  await p.goto(`${BASE}/learn/${d.itemId}?task=${task}`);
  await p.locator('.task-frame .mini').first().waitFor();
  return p;
}
const ask = (p) => p.locator('.mini-plate span').innerText();
const lives = (p) => p.locator('.mini-lives').getAttribute('aria-label');
const facts = (p) => p.locator('.mini-facts').innerText();
const pane = (T) => T.locator('.live-panel').innerText();
// Every answer that can be pressed now, and where it is in the frame. The word on the belt is not an answer.
const hits = (p) => p.evaluate(() => { const all = [...document.querySelectorAll('.mini-hit')], f = document.querySelector('.mini-frame').getBoundingClientRect(); return all.filter((e) => e.dataset.point !== 'parcel').map((e) => { const r = e.getBoundingClientRect(); return { label: e.getAttribute('aria-label'), x: (r.left + r.width / 2 - f.left) / f.width, y: (r.top + r.height / 2 - f.top) / f.height, w: r.width, h: r.height }; }); });
/** Presses an answer where it is, with a finger or the mouse, once it is where anyone could press it. False when it
 * isn't there in a whole round. */
const press = async (p, label, finger) => {
  try {
    const at = await p.evaluate((label) => window.aim(label), label);
    if (!at) return false;
    if (!finger) await p.mouse.click(...at);
    else for (const [type, touchPoints] of [['touchStart', [{ x: at[0], y: at[1] }]], ['touchEnd', []]]) await finger.send('Input.dispatchTouchEvent', { type, touchPoints });
    return true;
  } finally { await p.evaluate(() => window.hold(false)); }
};
const fingerOf = async (p) => { const c = await p.context().newCDPSession(p); await c.send('Emulation.setTouchEmulationEnabled', { enabled: true }); return c; };
const frameIs43 = async (p) => { const f = await p.locator('.mini-frame').boundingBox(); assert.ok(Math.abs(f.width / f.height - 4 / 3) < 0.02, `the frame is ${f.width} × ${f.height}`); };

export const pane3 = (game) => async ({ ctx, p: T, demo: d }, BASE, { shots } = {}) => {
  const g = GAMES[game], id = await lesson(T, d, BASE, game, 'own');
  const M = await learner(ctx, BASE, d, 'Mia', id, { width: 390, height: 844 }), finger = await fingerOf(M);
  await M.locator('.mini-go').click(); await M.locator('.mini-hit').first().waitFor({ timeout: 90000 });
  await T.evaluate(() => { window.stillHere = true; });
  assert.equal(await ask(M), askOf(game, 0));
  // A wrong answer, then the right one: each is in the pane as it happens.
  await until(M, 'the wrong answer is not taken', async () => { if ((await lives(M)) === '2 of 3 tries left') return true; await press(M, g.wrong, finger); await M.waitForTimeout(400); return (await lives(M)) === '2 of 3 tries left'; });
  await T.locator('button.lg-cell.is-mini').click({ timeout: 90000 }); // three pages of 3D drawn without a graphics card: a press can take long
  const list = T.locator('.lp-response .mini-answers'); await list.waitFor();
  await until(T, 'the wrong answer does not reach the teacher', async () => (await list.locator('li.is-now .mini-tried').innerText()).trim() === g.wrong);
  assert.match(await list.locator('li').first().innerText(), new RegExp(g.items[0][0]), 'the pane does not name the word');
  if (shots) { await T.screenshot({ path: `${shots}/live-${game}-teacher.png` }); await M.screenshot({ path: `${shots}/live-${game}-learner.png` }); }
  // The four words, and then the first one again: it went wrong, so it comes back with its sign.
  for (let n = 0; n < 5; n++) { const i = n % 4, back = n > 3;
    await until(M, `word ${i + 1} is not asked${back ? ' again' : ''}`, async () => (await ask(M)) === askOf(game, i) && (await M.locator('.mini-return').count()) === Number(back));
    const done = async () => (await M.locator('.mini-stars').count()) > 0 || (!back && (await ask(M)) === askOf(game, (i + 1) % 4));
    await until(M, `the right answer to word ${i + 1} is not taken`, async () => { if (await done()) return true; const taken = await press(M, answerOf(game, i), finger);
      // Time for a slow machine to draw the next word: a second press before that would be an answer to the next word.
      // (Not 10 seconds: a fruit comes round in 9.9, so a press that missed would miss again.)
      for (let k = 0; k < (taken ? 46 : 2) && !(await done()); k++) await M.waitForTimeout(250); return done(); }, 90000);
    if (!back) await until(T, `right answer ${i + 1} does not reach the teacher`, async () => new RegExp(`${i + 1} of 4 right`).test(await pane(T)));
  }
  await until(T, 'the end does not reach the teacher', async () => /Finished: 4 of 4 right/.test(await pane(T)));
  assert.equal(await list.locator('li.is-later').count(), 1); assert.equal(await list.locator('li.is-right').count(), 3);
  assert.deepEqual(await list.locator('.mini-word').allInnerTexts(), g.items.map(([w]) => w));
  assert.equal(await T.evaluate(() => window.stillHere), true, 'the teacher’s page was loaded again');
  if (shots) await T.screenshot({ path: `${shots}/live-${game}-end.png` });
};

/** Where the words of Balloon pop and Fruit catch stand in the part of the picture this screen has for them, from the game's own layout. Across: -1 and
 * 1 are the two columns. Up: 0 at the foot, 1 as high as they go. A phone's part is narrower and higher than a laptop's, so only this can be compared. */
const ways = async (p, game) => {
  const { outputFiles: [o] } = await build({ stdin: { contents: "export * from './src/minigames/more.ts'; export { playShape } from './src/minigames/playPlan.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error' });
  const m = await import('data:text/javascript;base64,' + Buffer.from(o.text).toString('base64')), at = await p.evaluate(() => { const q = document.querySelector('.mini-frame').closest('.mini'), f = document.querySelector('.mini-frame').getBoundingClientRect(); return { w: q.clientWidth, h: q.clientHeight, frame: f.width }; });
  const s = m.playShape(game, at.w, at.h, { top: 0, right: 0, bottom: 0, left: 0 }, { pic: false }); assert.ok(Math.abs(s.frame.w - at.frame) < 1.5, `the frame is ${at.frame} wide, not ${s.frame.w} as planned`);
  // The words are a little nearer than the middle of the scene (three/pick.ts).
  const f = m.pickField(s.zones), { foot, clue } = m.wayOf(f), near = 15.39 / (15.39 - 0.1);
  // Where a word is going behind the clue only its lower part can be pressed, so there its middle is told from its foot.
  const up = (y, h) => (y - h / 2 < s.zones.field.y + 0.002 ? ((0.5 - y - h / 2) * m.FIELD.h) / near + f.sign.h / 2 : ((0.5 - y + h / 2) * m.FIELD.h) / near - f.sign.h / 2);
  return ([x, y, h, id]) => { const top = game === 'fruit' ? m.topOf(f) - (Number(id.slice(4)) < 2 ? 0 : 0.8) : clue; return [((x - 0.5) * m.FIELD.w) / near / f.lane, (up(y, h) - foot) / (top - foot)]; };
};
export const together3 = (game) => async ({ ctx, p: T, demo: d }, BASE, { shots } = {}) => {
  const g = GAMES[game], id = await lesson(T, d, BASE, game, 'groups');
  // Only the pages being looked at draw: a machine without a graphics card can't keep up with three 3D games at once.
  await behind(T, true);
  const M = await learner(ctx, BASE, d, 'Mia', id, { width: 1180, height: 820 }), L = await learner(ctx, BASE, d, 'Leo', id, { width: 390, height: 844 }), finger = await fingerOf(L);
  await M.locator('.mini-go').click();
  for (const p of [M, L]) { await p.locator('.mini-hit').first().waitFor({ timeout: 90000 }); await frameIs43(p); }
  // The same answers at the same place in the game's part of the picture at the same moment, whatever the size of the screen and however
  // slowly this machine draws: both clocks move in whole seconds here, so frames of the same second show the same moment.
  for (const p of [M, L]) await p.evaluate(() => { window.stepped(true); window.seen = {}; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf((t) => { window.began = Date.now(); f(t); }); const l = document.querySelector('.mini-hits'); window.look = new MutationObserver(() => {
    if (window.began !== Date.now()) return; // the second changed while this frame was drawn: it may show either
    window.seen[Date.now()] = Object.fromEntries([...l.children].filter((e) => e.dataset.point !== 'parcel').map((e) => [e.getAttribute('aria-label'), [...['left', 'top', 'height'].map((k) => parseFloat(e.style[k]) / 100), e.dataset.point]]));
  }); window.look.observe(l, { subtree: true, childList: true, attributes: true }); });
  const [placeM, placeL] = game === 'sort' ? [(x) => x, (x) => x] : await Promise.all([M, L].map((p) => ways(p, game)));
  await until(L, 'no frames of the two screens to compare', async () => {
    const [a, b] = await Promise.all([M, L].map((p) => p.evaluate(() => window.seen))), shared = Object.keys(a).filter((t) => b[t] && Object.keys(a[t]).length).slice(1, -1);
    for (const t of shared) for (const k of Object.keys(a[t])) if (b[t][k]) { const [x, y] = placeM(a[t][k]), [X, Y] = placeL(b[t][k]); assert.ok(Math.abs(x - X) < 0.01 && Math.abs(y - Y) < 0.01, `the two screens show ${k} in different places: ${JSON.stringify([[x, y], [X, Y], a[t], b[t]])}`); }
    return shared.filter((t) => Object.keys(a[t]).some((k) => b[t][k])).length >= 5;
  }, 90000);
  for (const p of [M, L]) await p.evaluate(() => { window.look.disconnect(); window.stepped(false); });
  for (const h of await hits(L)) assert.ok(h.w >= 43.5 && h.h >= 43.5, `${h.label} is ${h.w} × ${h.h} to press`);
  if (shots) { await L.screenshot({ path: `${shots}/shared-${game}-phone.png` }); await M.screenshot({ path: `${shots}/shared-${game}-desktop.png` }); }
  // The teacher looks in at their copy.
  tabs([T, M, L]); await T.bringToFront();
  await T.locator('.copy-row', { hasText: 'Group 1' }).locator('button').first().click(); await T.locator('.mini-plate').waitFor({ timeout: 180000 }); // the third page of 3D on one processor
  // Leo's wrong answer counts for both.
  await L.bringToFront();
  await until(L, 'the wrong answer is not taken', async () => { if ((await lives(L)) === '2 of 3 tries left') return true; await press(L, g.wrong, finger); await L.waitForTimeout(400); return (await lives(L)) === '2 of 3 tries left'; });
  await until(M, 'a wrong answer counts on one screen only', async () => (await lives(M)) === '2 of 3 tries left');
  // Mia's right answer moves both on, and it counts once.
  await M.bringToFront();
  await until(M, 'the right answer is not taken', async () => { if ((await facts(M)).includes('2 / 4')) return true; const taken = await press(M, g.right); for (let n = 0; n < (taken ? 40 : 2) && !(await facts(M)).includes('2 / 4'); n++) await M.waitForTimeout(250); return (await facts(M)).includes('2 / 4'); }, 90000);
  await until(L, 'a right answer counts on one screen only', async () => (await facts(L)).includes('2 / 4') && (await ask(L)) === askOf(game, 1));
  const score = (p) => p.locator('.mini-facts .mini-score').innerText();
  // The score counts up to its new number, so a slow screen gets there later: both end on the same one, above nothing.
  await until(L, 'the screens show different scores', async () => { const [a, b] = await Promise.all([M, L].map(score)); return a === b && !/\b0$/.test(a.trim().replace(/\s+/g, ' ')); });
  // The pane says who gave each answer.
  await T.bringToFront();
  await T.locator('button.lg-cell.is-mini').click({ timeout: 90000 }); // three pages of 3D drawn without a graphics card: a press can take long
  await until(T, 'the pane does not say who answered', async () => { const t = await pane(T); return new RegExp(`${g.wrong}\\s*Leo`).test(t) && /by Mia/.test(t); });
  if (shots) await T.screenshot({ path: `${shots}/shared-${game}-teacher.png` });
};

export const moreJourneys = Object.fromEntries(Object.entries(GAMES).flatMap(([k, g]) => [
  [`${g.name}: each answer reaches the teacher’s pane as it happens`, pane3(k)],
  [`${g.name}: two people in one copy, a desktop and a phone, play one game`, together3(k)],
]));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { spawn } = await import('node:child_process'), { chromium } = await import('playwright');
  const PORT = Number(process.env.MINI_PORT || 5933), BASE = `http://localhost:${PORT}`, shots = process.env.MINI_SHOTS, want = process.argv.slice(2);
  const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  process.on('exit', () => server.kill());
  for (let i = 0; ; i++) { try { if ((await fetch(BASE + '/dev.html')).ok) break; } catch { /* not up yet */ } if (i > 120) throw new Error('The test server did not start'); await new Promise((r) => setTimeout(r, 500)); }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let bad = 0;
  for (const [name, run] of Object.entries(moreJourneys)) {
    if (want.length && !want.some((w) => name.includes(w))) continue;
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 }), p = await ctx.newPage(), errors = [];
    const watch = (x) => x.on('pageerror', (e) => errors.push(e.message)); watch(p); ctx.on('page', watch);
    try {
      await p.goto(BASE + '/dev.html?seed&as=teacher'); await p.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 });
      await run({ ctx, p, demo: await p.evaluate(() => JSON.parse(localStorage.mockdemo)) }, BASE, { shots });
      assert.deepEqual(errors, [], 'page errors'); console.log('PASS ' + name);
    } catch (e) { bad++; console.error('FAIL ' + name + '\n', String(e.stack ?? e).slice(0, 900)); if (shots) for (const [i, x] of ctx.pages().entries()) await x.screenshot({ path: `${shots}/fail-${i}.png` }).catch(() => {}); }
    await ctx.close();
  }
  await browser.close(); server.kill(); process.exit(bad ? 1 : 0);
}
