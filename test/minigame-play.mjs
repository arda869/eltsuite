// Minigames in a lesson: added and set up by a teacher, played by learners, seen live in the teacher's pane.
// They are journeys of test/smoke.mjs. On their own, with the test dev server running:
//   BASE_URL=http://localhost:5197 node test/minigame-play.mjs [part of a name…]
//   MINI_SHOTS=dir saves pictures at twice the size.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

export const until = async (p, what, f, ms = 40000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await f().catch(() => false)) return; await p.waitForTimeout(80); } assert.fail(what); };
const WORDS = [['airport', 'A place where planes land.'], ['ticket', 'You need it to travel.'], ['suitcase', 'You carry your clothes in it.'], ['passport', 'You show it at the border.']];

/** The lesson of the stand-in class with these minigames in it, a task each, taught live. */
async function lesson(T, d, BASE, tasks) {
  await T.setViewportSize({ width: 1440, height: 900 });
  await T.evaluate(async ({ d, tasks, words }) => {
    const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts');
    const fs = JSON.parse(localStorage.mockfs), C = `classes/${d.classId}`, R = `${C}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(R) || k.startsWith(`${C}/groupSets/`) || k.startsWith(`${C}/answers/`)) delete fs[k];
    const L = Object.entries(fs).filter(([k]) => k.startsWith(`${C}/learners/`)).map(([k, v]) => ({ id: k.split('/').pop(), first: v.displayName.split(' ')[0] }));
    const pair = ['Mia', 'Leo'].map((n) => L.find((l) => l.first === n).id), rest = L.map((l) => l.id).filter((id) => !pair.includes(id));
    fs[`${C}/groupSets/pairs`] = { name: 'Pairs', createdAt: 1, groups: [{ id: 'p1', name: 'Group 1', members: pair }, { id: 'p2', name: 'Group 2', members: rest }] };
    localStorage.mockfs = JSON.stringify(fs);
    for (const [n, t] of tasks.entries()) {
      const mini = { game: t.game, title: '', items: (t.words ?? words).map(([w, c]) => ({ w, c })), settings: { time: 0, lives: 3, shuffle: false, sound: false, rush: false, ...t.settings } };
      await addTask(d.classId, d.itemId, n, 'task', { title: t.title, instructions: 'Play the game.', content: { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'mini-' + t.id, mini, board: !!t.board } }] } }, { id: t.id });
      await setTaskFlags(d.classId, d.itemId, t.id, { interaction: t.way, ...(t.way === 'groups' ? { grouping: 'pairs' } : {}) });
    }
  }, { d, tasks, words: WORDS });
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${tasks[0].id}`);
  await T.locator('.mode-btn').click();
  await T.getByRole('menuitemradio', { name: /Teaching/ }).click();
  await T.locator('.live-panel').waitFor();
}
/** A learner's own page in the lesson. world: the drawn game; without it, the plain version, which plays the same. */
async function learner(ctx, BASE, d, name, task, size, { world = false, touch = false } = {}) {
  const p = await ctx.newPage();
  await p.addInitScript((world) => { window.__miniQuality = 0; window.__miniPlain = !world; }, world);
  await p.setViewportSize(size);
  await p.goto(`${BASE}/dev.html?as=${name}`);
  await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
  await p.goto(`${BASE}/learn/${d.itemId}?task=${task}`);
  await p.locator('.task-frame .mini').first().waitFor();
  return p;
}
const clueOf = (p) => p.locator('.mini-plate span').innerText();
const wordNow = async (p) => { const c = await clueOf(p); return WORDS.find((w) => w[1] === c)[0]; };
/** Spells the word that is asked, from its first missing letter. */
async function spell(p, { but = 0 } = {}) {
  const word = await wordNow(p);
  for (const ch of word.slice(0, word.length - but)) await p.locator('.mini-choices button:not(:disabled)').getByText(ch, { exact: true }).first().click();
  return word;
}

/** The game is all on the screen, with nothing to scroll in or round it. */
const fits = async (p, what) => {
  const r = await p.locator('.mini').first().evaluate((e) => {
    const b = e.getBoundingClientRect(); let top = 0, bottom = innerHeight;
    for (let x = e.parentElement; x; x = x.parentElement) if (!e.matches('.is-full') && getComputedStyle(x).overflowY !== 'visible' && x !== document.body && x !== document.documentElement) { const r = x.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
    return { top: b.top - top, bottom: bottom - b.bottom, wide: document.documentElement.scrollWidth - innerWidth };
  });
  assert.ok(r.top >= -1 && r.bottom >= -1 && r.wide <= 0, `${what}: the game is not all on the screen ${JSON.stringify(r)}`);
};
const pane = (T) => T.locator('.live-panel').innerText();

export async function liveAnswers({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'mb', title: 'Spell it', game: 'bridge', way: 'own' }, { id: 'mp', title: 'Find it', game: 'popup', way: 'own' }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'mb', { width: 1180, height: 820 });
  await fits(M, 'before the start'); await fits(T, 'the teacher’s screen');
  await M.locator('.mini-go').click(); await M.locator('.mini-choices button').first().waitFor();
  await fits(M, 'while playing');
  // Each letter, each wrong try and each word, as they happen and with nothing loaded again.
  await T.evaluate(() => { window.stillHere = true; });
  await spell(M);
  await until(T, 'the first word does not reach the teacher', async () => /1 of 4 right · 20 points/.test(await pane(T)));
  const cell = T.locator('button.lg-cell.is-mini'); await cell.click();
  const list = T.locator('.lp-response .mini-answers');
  await list.waitFor();
  assert.match(await list.locator('li').nth(0).innerText(), /airport/);
  await until(M, 'the second word is not asked', async () => (await wordNow(M)) === 'ticket');
  await M.locator('.mini-choices button').getByText('k', { exact: true }).first().click();
  await until(T, 'a wrong letter does not reach the teacher', async () => /k/.test(await list.locator('li.is-now .mini-tried').innerText()));
  await M.locator('.mini-choices button').getByText('t', { exact: true }).first().click(); await M.locator('.mini-choices button').getByText('i', { exact: true }).first().click();
  await until(T, 'how far a word is does not reach the teacher', async () => /2 of 6 in place/.test(await list.locator('li.is-now').innerText()));
  if (shots) { await T.screenshot({ path: `${shots}/live-pane.png` }); await M.screenshot({ path: `${shots}/live-learner.png` }); }
  // Left and come back: the game goes on from there.
  await M.reload(); await M.locator('.mini-go').waitFor();
  assert.equal(await M.locator('.mini-go').innerText(), 'Carry on', 'a game that was begun is offered as new');
  await M.locator('.mini-go').click(); await M.locator('.mini-choices button').first().waitFor();
  assert.equal(await wordNow(M), 'ticket'); assert.equal(await M.locator('.mini-slots i.is-in, .mini-slots i:not(:empty)').count(), 2, 'the letters in place are lost');
  for (const ch of 'cket') await M.locator('.mini-choices button:not(:disabled)').getByText(ch, { exact: true }).first().click();
  for (const w of ['suitcase', 'passport']) { await until(M, w + ' is not asked', async () => (await wordNow(M)) === w); await spell(M); }
  await M.locator('.mini-stars').waitFor();
  await until(T, 'the end does not reach the teacher', async () => /Finished: 4 of 4 right/.test(await pane(T)));
  assert.equal(await list.locator('li.is-right').count(), 3); assert.equal(await list.locator('li.is-later').count(), 1, 'a word that took two tries looks like one that was right at once');
  if (shots) await M.screenshot({ path: `${shots}/live-result.png` });
  // The leaderboard is off until the teacher turns it on.
  assert.equal(await M.locator('.mini-board').count(), 0, 'learners see a leaderboard nobody turned on');
  await T.getByRole('switch', { name: 'Class leaderboard' }).click();
  await M.locator('.mini-board').waitFor();
  assert.match(await M.locator('.mini-board li.is-me').innerText(), /1\s*You\s*\d+/);
  if (shots) { await M.screenshot({ path: `${shots}/live-board.png` }); await T.screenshot({ path: `${shots}/live-pane-end.png` }); }
  await T.getByRole('switch', { name: 'Class leaderboard' }).click();
  await until(M, 'the leaderboard stays after it is turned off', async () => (await M.locator('.mini-board').count()) === 0);
  assert.equal(await T.evaluate(() => window.stillHere), true, 'the teacher’s page was loaded again');
  // Checked: the words with how they went, no marks.
  await M.getByRole('button', { name: 'Check answers' }).click();
  const yes = M.getByRole('dialog').getByRole('button', { name: /check/i }); if (await yes.count()) await yes.first().click();
  await M.locator('.mini-kept').waitFor();
  assert.doesNotMatch(await M.locator('.task-frame').innerText(), /of \d+ correct|\d+%/, 'a game counts as a mark');
  if (shots) await M.screenshot({ path: `${shots}/live-checked.png` });
}

/** The answers in the picture on this screen: each with its place. */
const hitsOf = (p) => p.locator('.mini-hit').evaluateAll((all) => all.map((e) => ({ id: e.dataset.point, label: e.getAttribute('aria-label') })));
const hit = (p, label) => p.locator('.mini-hit').and(p.getByRole('button', { name: label, exact: true }));
/** Whose outline lies on this answer here. */
const pointersOn = (p, label) => p.evaluate((label) => {
  const e = [...document.querySelectorAll('.mini-hit')].find((x) => x.getAttribute('aria-label') === label); if (!e) return [];
  const r = e.getBoundingClientRect();
  return [...document.querySelectorAll('.pt-mark')].filter((m) => { const b = m.getBoundingClientRect(); return getComputedStyle(m).visibility === 'visible' && Math.abs(b.left + b.width / 2 - r.left - r.width / 2) < 12 && Math.abs(b.top + b.height / 2 - r.top - r.height / 2) < 12 && b.width > 4; })
    .flatMap((m) => [...m.querySelectorAll('.pt-one:not(.is-fading)')].map((o) => o.dataset.who));
}, label);
/** One points at an answer while it is up (this one, or any), and the other screen has their outline on the same answer. */
async function points(from, to, who, label) {
  label ??= (await hitsOf(from))[0]?.label;
  if (!label || !(await hit(from, label).count()) || !(await hit(to, label).count())) return false;
  const [x, y] = await middle(hit(from, label)); await from.mouse.move(x + 4, y); await from.mouse.move(x, y);
  for (let i = 0; i < 12; i++) { if ((await pointersOn(to, label)).includes(who)) return true; await to.waitForTimeout(60); }
  return false;
}
const uidOf = (p) => p.evaluate(() => sessionStorage.getItem('mockuid'));
/** A finger on the screen, as a phone sends it. */
async function finger(p) {
  const c = await p.context().newCDPSession(p); await c.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const at = async (x, y) => [{ x, y }];
  return { down: async (x, y) => c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: await at(x, y) }), move: async (x, y) => c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: await at(x, y) }), up: () => c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) };
}
const middle = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

export async function oneGame({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'mt', title: 'Together', game: 'popup', way: 'groups' }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'mt', { width: 1000, height: 720 }, { world: true }), L = await learner(ctx, BASE, d, 'Leo', 'mt', { width: 390, height: 844 }, { world: true });
  const A = await learner(ctx, BASE, d, 'Ana', 'mt', { width: 900, height: 700 });
  // Three drawn games at once are more than a test machine can do: the teacher's is the plain one.
  await T.evaluate(() => { window.__miniPlain = true; });
  const mia = await uidOf(M), leo = await uidOf(L), touch = await finger(L);
  await M.locator('.mini-go').click();
  // One of them starts, and the other is in the same game; a learner of another group is not.
  await L.locator('.mini-plate').waitFor(); await M.locator('.mini-hit').first().waitFor(); await L.locator('.mini-hit').first().waitFor();
  assert.equal(await A.locator('.mini-go').innerText(), 'Play', 'a learner of another group is in their game');
  await until(L, 'the two screens show different answers', async () => { const [a, b] = await Promise.all([hitsOf(M), hitsOf(L)]); return a.length === 3 && JSON.stringify(a) === JSON.stringify(b); });
  // Sizes differ, the frame doesn't: four across and three down on both.
  for (const p of [M, L]) { const f = await p.locator('.mini-frame').boundingBox(); assert.ok(Math.abs(f.width / f.height - 4 / 3) < 0.02, `the frame is ${f.width} × ${f.height}`); await fits(p, 'a shared game'); }
  // Mia points at an answer: Leo sees her on the same one, and Ana sees nobody.
  assert.equal(await clueOf(M), 'A place where planes land.');
  await until(L, 'Leo does not see what Mia points at', () => points(M, L, mia, 'airport'));
  if (shots) { await L.screenshot({ path: `${shots}/shared-phone.png` }); await M.screenshot({ path: `${shots}/shared-desktop.png` }); }
  assert.equal(await A.locator('.pt-mark').count(), 0, 'a learner of another group sees them point');
  await M.mouse.move(4, 4);
  // The teacher looks in, and sees them too.
  await T.locator('.copy-row', { hasText: 'Group 1' }).locator('button').first().click();
  await T.locator('.mini-plate').waitFor();
  // Leo taps a wrong answer on his phone: his press shows at Mia, and it is wrong for both.
  await M.evaluate(() => { window.pulses = []; new MutationObserver(() => document.querySelectorAll('.pt-pulse').forEach((e) => window.pulses.push(e.closest('.pt-one').dataset.who))).observe(document.body, { subtree: true, childList: true }); });
  let wrong = '';
  await until(L, 'Leo’s wrong answer is not taken', async () => {
    const other = (await hitsOf(L)).find((h) => h.label !== 'airport'); if (!other) return false;
    const [x, y] = await middle(hit(L, other.label)); await touch.down(x, y); await touch.up(); wrong = other.label;
    await L.waitForTimeout(500); return (await L.locator('.mini-lives').getAttribute('aria-label')) === '2 of 3 tries left';
  });
  await until(M, 'a wrong answer counts on one screen only', async () => (await M.locator('.mini-lives').getAttribute('aria-label')) === '2 of 3 tries left');
  await until(M, 'Leo’s tap does not show at Mia', () => M.evaluate((u) => window.pulses.includes(u), leo));
  // Both tap the right one, almost together: it counts once.
  await until(M, 'the right answer does not come up again', async () => (await hit(M, 'airport').count()) > 0 && (await hit(L, 'airport').count()) > 0);
  const [lx, ly] = await middle(hit(L, 'airport'));
  await hit(M, 'airport').click(); await touch.down(lx, ly); await touch.up();
  for (const p of [M, L, T]) await until(p, 'one right answer does not count for everyone', async () => (await p.locator('.mini-facts').innerText()).includes('2 / 4'));
  const scores = await Promise.all([M, L, T].map((p) => p.locator('.mini-facts .mini-pill').nth(1).innerText()));
  assert.ok(scores.every((x) => x === scores[0]), 'the screens show different scores: ' + scores.map((x) => x.trim()).join(', '));
  // Who gave each answer is in the teacher's pane.
  await T.locator('button.lg-cell.is-mini').first().click();
  await until(T, 'the pane does not say who answered', async () => { const t = await pane(T); return new RegExp(`${wrong}\\s*Leo`).test(t) && /by Mia/.test(t); });
  if (shots) await T.screenshot({ path: `${shots}/shared-teacher.png` });
  // The phone's game on the whole screen: the others' pointers are there as well. Turned round, the game goes on.
  await L.getByRole('button', { name: 'Full screen' }).click(); await L.locator('.mini.is-full').waitFor();
  await fits(L, 'the whole screen'); await M.mouse.move(600, 420);
  await until(L, 'no pointers in a game on the whole screen', () => points(M, L, mia));
  assert.ok(await L.locator('.mini.is-full .pt-layer').count(), 'the pointers lie under the game');
  if (shots) await L.screenshot({ path: `${shots}/shared-full.png` });
  await L.setViewportSize({ width: 844, height: 390 }); await L.waitForTimeout(600); await fits(L, 'turned on its side');
  assert.ok((await L.locator('.mini-facts').innerText()).includes('2 / 4'), 'the game starts again when the phone is turned');
  if (shots) await L.screenshot({ path: `${shots}/shared-turned.png` });
  // Paused by one, paused for all.
  await L.getByRole('button', { name: 'Pause' }).click();
  await M.getByRole('dialog', { name: 'Paused' }).waitFor();
  await M.getByRole('button', { name: 'Carry on' }).last().click();
  await until(L, 'the game does not go on for everyone', async () => (await L.getByRole('dialog', { name: 'Paused' }).count()) === 0);
}

/** The sentence games: what learners tried, in the teacher's pane, and one hunt on two screens. */
export async function sentences({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  const tried = (text) => until(T, `the pane does not show “${text}”`, async () => (await T.locator('.lp-response .mini-answers .mini-tried').allInnerTexts()).some((x) => x.includes(text)));
  await lesson(T, d, BASE, [{ id: 'st', title: 'Order it', game: 'train', way: 'own', words: [['She lives in Rome.', ''], ['I like tea.', '']] }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'st', { width: 1180, height: 820 }), word = (w) => M.locator('.mini-choices').getByRole('button', { name: w, exact: true });
  await M.locator('.mini-go').click(); await word('she').click(); await word('in').click();
  await T.locator('button.lg-cell.is-mini').first().waitFor(); await T.locator('button.lg-cell.is-mini').first().click(); await tried('she in');
  await until(T, 'how far a sentence is does not reach the teacher', async () => /1 of 4 in place/.test(await T.locator('.lp-response .mini-answers li.is-now').innerText()));
  for (const w of ['lives', 'in', 'Rome']) await word(w).click();
  await until(T, 'the finished sentence does not reach the teacher', async () => /1 of 2 right/.test(await pane(T)));
  if (shots) await T.screenshot({ path: `${shots}/train-pane.png` });
  await M.close();
  await lesson(T, d, BASE, [{ id: 'sb', title: 'Mend it', game: 'bugs', way: 'groups', words: [['My sister goes to school.', 'My sister go school.'], ['I am here.', 'I is here.']] }]);
  const A = await learner(ctx, BASE, d, 'Mia', 'sb', { width: 1000, height: 720 }, { world: true }), L = await learner(ctx, BASE, d, 'Leo', 'sb', { width: 390, height: 844 }, { world: true }), mia = await uidOf(A);
  await A.locator('.mini-go').click(); await hit(L, 'go').waitFor(); await hit(A, 'go').waitFor();
  await until(L, 'Leo does not see what Mia points at', () => points(A, L, mia, 'sister'));
  await hit(A, 'go').click(); await hit(L, 'goes').waitFor(); const wrong = (await hitsOf(L)).find((h) => h.id.startsWith('o') && h.label !== 'goes').label;
  await hit(L, wrong).click(); await until(A, 'Leo’s wrong choice does not count for Mia', async () => (await A.locator('.mini-lives').getAttribute('aria-label')) === '2 of 3 tries left');
  await T.locator('button.lg-cell.is-mini').first().click(); await tried(`go → ${wrong}`); if (shots) { await T.screenshot({ path: `${shots}/bugs-pane.png` }); await A.screenshot({ path: `${shots}/bugs-shared.png` }); }
  await hit(A, 'goes').click(); await hit(L, 'school').click(); await hit(A, 'to school').waitFor(); await hit(A, 'to school').click();
  for (const p of [A, L]) await until(p, 'the mended text does not count for both', async () => (await p.locator('.mini-facts').innerText()).includes('2 / 2'));
}

export const miniJourneys = {
  'Minigames: each word a learner answers reaches the teacher’s pane as it happens': liveAnswers,
  'Minigames: a group plays one game, on a desktop and a phone, and sees each other point': oneGame,
  'Minigames: the sentence games show the teacher what was tried, and a hunt is one on two screens': sentences,
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import('playwright');
  const BASE = process.env.BASE_URL ?? 'http://localhost:5197', shots = process.env.MINI_SHOTS, want = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  let bad = 0;
  for (const [name, run] of Object.entries(miniJourneys)) {
    if (want.length && !want.some((w) => name.includes(w))) continue;
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 }), p = await ctx.newPage(), errors = [];
    const watch = (x) => { x.on('pageerror', (e) => errors.push(e.message)); if (process.env.MINI_LOG) x.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text()) && console.log('  ', m.text().slice(0, 300))); };
    watch(p); ctx.on('page', watch);
    try {
      await p.goto(BASE + '/dev.html?seed&as=teacher'); await p.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 });
      await run({ ctx, p, demo: await p.evaluate(() => JSON.parse(localStorage.mockdemo)) }, BASE, { shots });
      assert.deepEqual(errors, [], 'page errors'); console.log('PASS ' + name);
    } catch (e) { bad++; console.error('FAIL ' + name + '\n', e); if (shots) for (const [i, x] of ctx.pages().entries()) await x.screenshot({ path: `${shots}/fail-${i}.png` }).catch(() => {}); }
    await ctx.close();
  }
  await browser.close(); if (bad) process.exit(1);
}
