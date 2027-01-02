// Minigames in a lesson: added and set up by a teacher, played by learners, seen live in the teacher's pane.
// They are journeys of test/smoke.mjs. On their own, with the test dev server running:
//   BASE_URL=http://localhost:5197 node test/minigame-play.mjs [part of a name…]
//   MINI_SHOTS=dir saves pictures at twice the size.
import assert from 'node:assert/strict';
import { onDevice } from './as-learner.mjs';
import { pathToFileURL } from 'node:url';

export const until = async (p, what, f, ms = 40000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await f().catch(() => false)) return; await p.waitForTimeout(80); } assert.fail(what); };
const WORDS = [['airport', 'A place where planes land.'], ['ticket', 'You need it to travel.'], ['suitcase', 'You carry your clothes in it.'], ['passport', 'You show it at the border.']];

/** The lesson of the stand-in class with these minigames in it, a task each, taught live unless `teach` is false. */
export async function lesson(T, d, BASE, tasks, { teach = true } = {}) {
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
      const mini = { game: t.game, title: '', items: (t.words ?? words).map(([w, c]) => ({ w, c })), ...(t.look ? { look: t.look } : {}), settings: { time: 0, lives: 3, shuffle: false, sound: false, rush: false, ...t.settings } };
      await addTask(d.classId, d.itemId, n, 'task', { title: t.title, instructions: 'Play the game.', content: { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'mini-' + t.id, mini, board: !!t.board } }] } }, { id: t.id });
      await setTaskFlags(d.classId, d.itemId, t.id, { interaction: t.way, ...(t.way === 'groups' ? { grouping: 'pairs' } : {}) });
    }
  }, { d, tasks, words: WORDS });
  // A second round is in a lesson that is already being taught: there the bar has no way to start.
  const teaching = await T.locator('.end-lesson').count() > 0;
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${tasks[0].id}`);
  if (!teach) return;
  if (!teaching) { await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Teaching/ }).click(); }
  await T.locator('.live-panel').waitFor();
  // Follow me is on at the start. Here the learners go from game to game by themselves, so it is turned off.
  const follow = T.getByRole('button', { name: 'Follow me', exact: true });
  if (!teaching) { await follow.and(T.getByRole('button', { pressed: true })).click(); await follow.and(T.getByRole('button', { pressed: false })).waitFor(); }
}
/** A learner's own page in the lesson. world: the drawn game; without it, the plain version, which plays the same. */
export async function learner(ctx, BASE, d, name, task, size, { world = false, touch = false } = {}) {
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
export const fits = async (p, what) => {
  const r = await p.locator('.mini').first().evaluate((e) => {
    const b = e.getBoundingClientRect(); let top = 0, bottom = innerHeight;
    for (let x = e.parentElement; x; x = x.parentElement) if (!e.matches('.is-full') && getComputedStyle(x).overflowY !== 'visible' && x !== document.body && x !== document.documentElement) { const r = x.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
    return { top: b.top - top, bottom: bottom - b.bottom, wide: document.documentElement.scrollWidth - innerWidth };
  });
  assert.ok(r.top >= -1 && r.bottom >= -1 && r.wide <= 0, `${what}: the game is not all on the screen ${JSON.stringify(r)}`);
};
export const pane = (T) => T.locator('.live-panel').innerText();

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
  // The game has marked itself: there is nothing to check or hand in, and no mark.
  await M.getByText('Your teacher can see your score.', { exact: false }).first().waitFor();
  assert.equal(await M.getByRole('button', { name: 'Check answers' }).count(), 0, 'a game waits for Check answers');
  assert.doesNotMatch(await M.locator('.task-frame').innerText(), /of \d+ correct|\d+%/, 'a game counts as a mark');
  assert.doesNotMatch(await M.locator('body').innerText(), /\d+ of \d+ answered/, 'the task counts a game as a question');
  if (shots) await M.screenshot({ path: `${shots}/live-checked.png` });
  // The other task has no title: it is called by its number.
  await T.evaluate(async (d) => { const { saveTask } = await import('/src/lib/tasks.ts'); await saveTask(d.classId, d.itemId, 'mp', { title: '' }); }, d);
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=mp`); await T.locator('.live-panel').waitFor();
  await until(M, 'the learner is not told which task the teacher is on', async () => /is on Task \d+\. Go there/.test(await M.locator('body').innerText()));
  // Reports: the score and the words to look at again, for the teacher.
  await T.goto(`${BASE}/class/${d.classId}?tab=reports`);
  const name = await T.evaluate((d) => JSON.parse(localStorage.mockfs)[`classes/${d.classId}/items/${d.itemId}`].title, d);
  await T.locator('.rp').getByRole('button', { name, exact: false }).first().click(); const game = T.locator('.rp-game[data-game="mini-mb"]');
  if (!(await game.waitFor({ timeout: 4000 }).then(() => true, () => false))) throw Error('Reports has no game: ' + (await T.locator('body').innerText()).slice(0, 900));
  await until(T, 'Reports doesn’t have the score', async () => /Mia Chan\s+Finished: 4 of 4 right · \d+ points\s+ticket/.test(await game.innerText()));
  if (shots) await game.screenshot({ path: `${shots}/reports.png` });
}

/** The answers in the picture on this screen: each with its place. */
const hitsOf = (p) => p.locator('.mini-hit').evaluateAll((all) => all.map((e) => ({ id: e.dataset.point, label: e.getAttribute('aria-label') })));
const hit = (p, label) => p.locator('.mini-hit').and(p.getByRole('button', { name: label, exact: true }));
/** Whose outline lies on this answer here. */
const pointersOn = (p, label) => p.evaluate((label) => {
  const e = [...document.querySelectorAll('.mini-hit')].find((x) => x.getAttribute('aria-label') === label); if (!e) return [];
  // An outline stops at the edge of the picture.
  const all = e.getBoundingClientRect(), f = e.closest('.mini-frame, .mini').getBoundingClientRect(), left = Math.max(all.left, f.left), top = Math.max(all.top, f.top), r = { left, top, width: Math.min(all.right, f.right) - left, height: Math.min(all.bottom, f.bottom) - top };
  return [...document.querySelectorAll('.pt-mark')].filter((m) => { const b = m.getBoundingClientRect(); return getComputedStyle(m).visibility === 'visible' && Math.abs(b.left + b.width / 2 - r.left - r.width / 2) < 12 && Math.abs(b.top + b.height / 2 - r.top - r.height / 2) < 12 && b.width > 4; })
    .flatMap((m) => [...m.querySelectorAll('.pt-one:not(.is-fading)')].map((o) => o.dataset.who));
}, label);
/** One points at an answer while it is up (this one, or any), and the other screen has their outline on the same answer. */
async function points(from, to, who, label) {
  // Found and pointed at in one step, and looked for in the other page itself: an answer is up for a few seconds only,
  // and a busy machine can take as long between two steps of a test. Away first, so each try is sent again.
  const at = await from.evaluate(async (label) => {
    const move = (e) => { const r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, composed: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };
    move(document.querySelector('.mini-plate')); await new Promise((r) => setTimeout(r, 200));
    const e = [...document.querySelectorAll('.mini-hit')].find((x) => !label || x.getAttribute('aria-label') === label); if (!e) return '';
    move(e); return e.getAttribute('aria-label');
  }, label);
  if (!at) return false;
  // As long as an answer is up: a machine drawing several games at once shows a new picture only twice a second.
  for (const end = Date.now() + 3500; Date.now() < end;) { if ((await pointersOn(to, at)).includes(who)) return true; await to.waitForTimeout(60); }
  return false;
}
const uidOf = (p) => p.evaluate(() => sessionStorage.getItem('mockuid'));
/** Presses an answer that is up now, found and pressed in one step: on a busy machine it may be gone between two. `not`: any other one. Its name, or ''. */
const press = (p, { label, not }, by = 'mouse') => p.evaluate(({ label, not, by }) => {
  const e = [...document.querySelectorAll('.mini-hit')].find((x) => (label ? x.getAttribute('aria-label') === label : x.getAttribute('aria-label') !== not)); if (!e) return '';
  const name = e.getAttribute('aria-label'), r = e.getBoundingClientRect(), at = { bubbles: true, cancelable: true, composed: true, isPrimary: true, pointerId: by === 'touch' ? 7 : 1, pointerType: by, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  if (document.elementFromPoint(at.clientX, at.clientY) !== e) return '';
  e.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 })); e.dispatchEvent(new PointerEvent('pointerup', at)); e.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
  return name;
}, { label, not, by });
const middle = async (l) => { const b = await l.boundingBox({ timeout: 1000 }); return [b.x + b.width / 2, b.y + b.height / 2]; };

export async function oneGame({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'mt', title: 'Together', game: 'popup', way: 'groups' }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'mt', { width: 1000, height: 720 }, { world: true }), L = await learner(ctx, BASE, d, 'Leo', 'mt', { width: 390, height: 844 }, { world: true });
  const A = await learner(ctx, BASE, d, 'Ana', 'mt', { width: 900, height: 700 });
  // Three drawn games at once are more than a test machine can do: the teacher's is the plain one.
  await T.evaluate(() => { window.__miniPlain = true; });
  const mia = await uidOf(M), leo = await uidOf(L);
  await M.locator('.mini-go').click();
  // One of them starts, and the other is in the same game; a learner of another group is not.
  await L.locator('.mini-plate').waitFor(); await M.locator('.mini-hit').first().waitFor(); await L.locator('.mini-hit').first().waitFor();
  assert.equal(await A.locator('.mini-go').innerText(), 'Play', 'a learner of another group is in their game');
  await until(L, 'the two screens show different answers', async () => { const [a, b] = await Promise.all([hitsOf(M), hitsOf(L)]); return a.length === 3 && JSON.stringify(a) === JSON.stringify(b); });
  // Sizes differ, the frame doesn't: four across and three down on both.
  for (const p of [M, L]) { const f = await p.locator('.mini-frame').boundingBox(); assert.ok(Math.abs(f.width / f.height - 4 / 3) < 0.02, `the frame is ${f.width} × ${f.height}`); await fits(p, 'a shared game'); }
  // Mia points at an answer: Leo sees her on the same one, and Ana sees nobody.
  assert.equal(await clueOf(M), 'A place where planes land.');
  await until(L, 'Leo does not see what Mia points at', () => points(M, L, mia, 'airport'), 90000);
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
    if ((await L.locator('.mini-lives').getAttribute('aria-label')) === '3 of 3 tries left') wrong = (await press(L, { not: 'airport' }, 'touch')) || wrong;
    await L.waitForTimeout(500); return (await L.locator('.mini-lives').getAttribute('aria-label')) === '2 of 3 tries left';
  });
  await until(M, 'a wrong answer counts on one screen only', async () => (await M.locator('.mini-lives').getAttribute('aria-label')) === '2 of 3 tries left');
  await until(M, 'Leo’s tap does not show at Mia', () => M.evaluate((u) => window.pulses.includes(u), leo));
  // Both tap the right one, almost together: it counts once.
  await until(M, 'the right answer is not taken', async () => {
    if ((await M.locator('.mini-facts').innerText()).includes('2 / 4')) return true;
    if ((await hit(M, 'airport').count()) && (await hit(L, 'airport').count())) await Promise.all([press(M, { label: 'airport' }), press(L, { label: 'airport' }, 'touch')]);
    await M.waitForTimeout(400); return false;
  });
  for (const p of [M, L, T]) await until(p, 'one right answer does not count for everyone', async () => (await p.locator('.mini-facts').innerText()).includes('2 / 4'));
  // Each screen counts it up when its own stars have come: then all of them say the same.
  let scores; await until(M, 'the score does not go up on every screen', async () => { scores = await Promise.all([M, L, T].map((p) => p.locator('.mini-facts .mini-score').innerText())); return scores.every((x) => Number(/\d+/.exec(x)?.[0]) >= 10 && x === scores[0]); });
  assert.ok(scores.every((x) => x === scores[0]), 'the screens show different scores: ' + scores.map((x) => x.trim()).join(', '));
  // Who gave each answer is in the teacher's pane.
  await T.locator('button.lg-cell.is-mini').first().click();
  await until(T, 'the pane does not say who answered', async () => { const t = await pane(T); return new RegExp(`${wrong}\\s*Leo`).test(t) && /by (Mia|Leo)/.test(t); });
  if (shots) await T.screenshot({ path: `${shots}/shared-teacher.png` });
  // The phone's game on the whole screen: the others' pointers are there as well. Turned round, the game goes on.
  await L.getByRole('button', { name: 'Full screen' }).click(); await L.locator('.mini.is-full').waitFor();
  await fits(L, 'the whole screen'); await M.mouse.move(600, 420);
  await until(L, 'no pointers in a game on the whole screen', () => points(M, L, mia), 90000);
  assert.ok(await L.locator('.mini.is-full .pt-layer').count(), 'the pointers lie under the game');
  if (shots) await L.screenshot({ path: `${shots}/shared-full.png` });
  await L.setViewportSize({ width: 844, height: 390 }); await L.waitForTimeout(600); await fits(L, 'turned on its side');
  assert.ok((await L.locator('.mini-facts').innerText()).includes('2 / 4'), 'the game starts again when the phone is turned');
  await until(L, 'no pointers once the phone is turned', () => points(M, L, mia), 90000);
  await until(M, 'nobody sees where the phone points from the whole screen', () => points(L, M, leo), 90000);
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

/** The task shows as learners see it until it is opened to edit. */
async function editTask(T) {
  await T.locator('.lesson-task-surface').first().waitFor();
  if (await T.locator('.lesson-task-surface:not(.is-editing)').count()) await T.getByRole('button', { name: 'Edit task', exact: true }).click();
  await T.locator('.lesson-task-surface.is-editing .task-editor .ProseMirror').first().waitFor();
}
/** What the open task holds, from its editor. */
const minis = (p) => p.locator('.task-editor .ProseMirror').first().evaluate((el) => { const out = []; el.editor.state.doc.descendants((n) => { if (n.type.name === 'miniGame') out.push(n.attrs); }); return JSON.parse(JSON.stringify(out)); });

export async function inTheEditor({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`);
  await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Editing/ }).click();
  await editTask(T);
  await T.locator('.task-editor .ProseMirror').first().evaluate((el) => { el.editor.commands.setContent({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Words for a journey.' }] }, { type: 'paragraph' }] }, true); el.editor.commands.focus('end'); });
  const trigger = T.locator('.lesson-tools-row .tb-add').first(), add = T.getByRole('dialog', { name: 'Add to task' }), find = add.getByRole('searchbox', { name: 'Search items to add' });
  await trigger.click();
  // The window is fetched the first time: a second press only if none came, as the first press would be under the window.
  await add.waitFor({ timeout: 10000 }).catch(() => trigger.click());
  // A group of their own, apart from the communicative activities; Hangman is no longer there, and its name finds the game that does its job.
  const groups = add.getByRole('tab', { name: 'Minigames' }).or(add.getByRole('button', { name: 'Minigames', exact: true })).first();
  await groups.click();
  for (const name of ['Word bridge', 'Pop-ups', 'Maze run']) await add.getByText(name, { exact: true }).first().waitFor();
  if (shots) await T.screenshot({ path: `${shots}/add.png` });
  await find.fill('hangman');
  await add.getByRole('option', { name: /word bridge/i }).first().waitFor();
  assert.equal(await add.getByRole('option', { name: /hangman/i }).count(), 0, 'Hangman is still offered');
  await add.getByRole('option', { name: /word bridge/i }).first().click();
  await add.waitFor({ state: 'hidden' });
  await T.locator('.task-editor').getByText('No words yet').or(T.locator('.task-editor .mini')).first().waitFor();
  // Its settings are on the right, and what it shows changes as they are filled in.
  const side = T.locator('.mini-words'); await side.waitFor();
  // The choice of game comes first, as in the file, then its words, then how it is played.
  assert.deepEqual(await T.evaluate(() => [...document.querySelectorAll('.mini-pick, .mini-words, [aria-label="Time"], [role=switch][aria-label="Sound"]')].map((e) => e.className.toString().match(/mini-(pick|words)/)?.[1] ?? 'played').filter((x, i, a) => x !== a[i - 1])), ['pick', 'words', 'played'], 'the order of a game’s settings');
  await side.getByLabel('Word 1', { exact: true }).fill('airport'); await side.getByLabel('Clue 1', { exact: true }).fill('A place where planes land.');
  await side.getByLabel('Word 2', { exact: true }).fill('ticket'); await side.getByLabel('Clue 2', { exact: true }).fill('You need it to travel.');
  await until(T, 'the game does not show the words it was given', async () => /2 words/.test(await T.locator('.task-editor .mini').first().innerText()));
  assert.equal(await T.locator('.task-editor .mini-go').count(), 0, 'a game in the editor can be played, so a click does more than choose it');
  await T.getByRole('switch', { name: 'The bridge crumbles' }).click();
  await until(T, 'the settings are not kept', async () => { const [m] = await minis(T); return m.mini.items[0].w === 'airport' && m.mini.settings.rush === false && !!m.id; });
  if (shots) await T.screenshot({ path: `${shots}/editor-bridge.png` });
  // Another game with the same words.
  await T.locator('.mini-games label', { hasText: 'Pop-ups' }).click();
  await until(T, 'the words are lost when the game changes', async () => { const [m] = await minis(T); return m.mini.game === 'popup' && m.mini.items[1].w === 'ticket'; });
  assert.match(await T.locator('.mini-opts, .mini-words').first().locator('xpath=ancestor::*[3]').innerText(), /Pop-ups needs 3 words/i, 'the pane does not say what is missing');
  await T.locator('.mini-games label', { hasText: 'Word bridge' }).click();
  // Duplicated, it is a game of its own: its answers are kept apart.
  await T.locator('.task-editor .ProseMirror').first().evaluate(async (el) => { const { freshIds } = await import('/src/lib/clip.ts'), e = el.editor; let n = null; e.state.doc.descendants((x) => { if (x.type.name === 'miniGame') n = x.toJSON(); }); e.commands.insertContentAt(e.state.doc.content.size, freshIds(n)); });
  const two = await minis(T); assert.equal(two.length, 2); assert.notEqual(two[0].id, two[1].id, 'a copy shares its answers with the first one');
  // As still pictures (a slide): one line, and nothing to answer.
  const paper = await T.evaluate(async (mini) => { const { minigameOnPaper } = await import('/src/minigames/paper.ts'); const m = minigameOnPaper({ mini }); if (m.count || m.answers.length) throw Error('There is nothing to answer on paper.'); return m.blocks.flatMap((b) => b.runs ?? []).map((r) => r.t).join(''); }, two[0].mini);
  assert.equal(paper, 'You can only play Word bridge on screen.');
  // As a learner it is there to play.
  await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /As a learner/ }).first().click();
  const device = await onDevice(T); await device.locator('.mini-go').first().waitFor(); await fits(device, 'as a learner, under a line of text');
  if (shots) await T.screenshot({ path: `${shots}/editor-as-learner.png` });
}

/** A game in a lesson has a link of its own, in its settings; who opens it gets the class's look and the game's own pictures. */
export async function lessonLink({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await T.setViewportSize({ width: 1440, height: 900 });
  await T.evaluate(async ({ d, PNG }) => {
    const { addTask } = await import('/src/lib/tasks.ts');
    const fs = JSON.parse(localStorage.mockfs), C = `classes/${d.classId}`, R = `${C}/items/${d.itemId}/tasks/`;
    for (const k of Object.keys(fs)) if (k.startsWith(R)) delete fs[k];
    fs[`${C}/media/cup1`] = { data: PNG, name: 'cup' }; fs[C].lessonStyle = 'young'; localStorage.mockfs = JSON.stringify(fs);
    const mini = { game: 'odd', title: 'Which one goes?', items: [{ w: 'ham, *cup, egg, bread', c: '', p: ['', 'media:cup1'] }, { w: 'run, jump, *chair, swim', c: '' }, { w: 'red, *seven, blue, green', c: '' }], settings: { sound: false, shuffle: false } };
    await addTask(d.classId, d.itemId, 0, 'task', { title: 'Odd one out', instructions: 'Play the game.', content: { type: 'doc', content: [{ type: 'miniGame', attrs: { id: 'mini-link', mini, board: false } }, { type: 'paragraph' }] } }, { id: 'linked' });
  }, { d, PNG });
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=linked`);
  await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Editing/ }).click(); await editTask(T);
  await T.locator('.task-editor .mini').first().click();
  const part = T.getByRole('region', { name: 'Link to play', exact: true }); await part.getByRole('button', { name: 'Turn on the link', exact: true }).click();
  const box = part.getByLabel('Link to play', { exact: true }); await box.waitFor(); const url = await box.inputValue(); assert.match(url, /\/g\/[2-9a-z]{12}$/);
  if (shots) { await part.scrollIntoViewIfNeeded(); await T.screenshot({ path: `${shots}/lesson-link.png` }); }
  const wide = await part.evaluate((e) => e.scrollWidth - e.clientWidth); assert.ok(wide <= 1, 'the link is wider than the pane');
  // Somebody without an account.
  const g = await ctx.newPage(); await g.addInitScript(() => { sessionStorage.setItem('mockuid', ''); window.__miniPlain = true; }); await g.goto(new URL(url).pathname.replace(/^/, BASE));
  await g.getByLabel('Nickname', { exact: true }).fill('Ana'); assert.match(await g.locator('h1').innerText(), /Which one goes\?/); await g.getByRole('button', { name: 'Go to the game', exact: true }).click();
  assert.match(await g.locator('.mini-back img').getAttribute('src'), /\/odd\.webp/, 'a Young learner class’s game is dressed for adults'); await g.getByRole('button', { name: 'Play', exact: true }).click();
  await g.getByRole('button', { name: /cup/ }).first().waitFor();
  assert.equal(await g.evaluate(async (code) => { const { guestSounds } = await import('/src/minigames/share.ts'); return guestSounds(code)('cup1'); }, url.split('/').pop()), PNG, 'the game’s own picture does not come with its link');
  await g.close();
  // The teacher chooses the simple look: it is kept with the lesson, and the same link has it, on its page and in the game.
  await T.getByLabel('Look', { exact: true }).first().click(); await T.getByRole('option', { name: 'Simple', exact: true }).click();
  await until(T, 'the look is not kept with the lesson', async () => T.evaluate(() => /"look":"simple"/.test(localStorage.mockfs.replaceAll('\\', ''))));
  assert.match(await T.locator('.task-editor .mini-back img').first().getAttribute('src'), /odd-simple/, 'the lesson still shows another look');
  const h = await ctx.newPage(); await h.addInitScript(() => { sessionStorage.setItem('mockuid', ''); }); await h.goto(new URL(url).pathname.replace(/^/, BASE));
  await h.getByLabel('Nickname', { exact: true }).fill('Ben'); assert.match(await h.locator('.mini-behind').getAttribute('src'), /odd-simple/); if (shots) await h.screenshot({ path: `${shots}/link-simple.png` });
  await h.getByRole('button', { name: 'Go to the game', exact: true }).click(); assert.match(await h.locator('.mini-back img').getAttribute('src'), /odd-simple/); await h.getByRole('button', { name: 'Play', exact: true }).click();
  await h.locator('.mini.is-on[data-look="simple"] canvas').waitFor(); await h.locator('.mini-hits').getByRole('button', { name: 'cup', exact: true }).waitFor(); if (shots) { await h.waitForTimeout(1500); await h.screenshot({ path: `${shots}/link-simple-play.png` }); }
  await h.close();
}

/** Every game in the drawn version on a phone, upright and on its side: its frame and all there is to press are on the screen. */
export async function onPhones({ ctx }, BASE, { shots } = {}) {
  const words = { sort: 'cat:animal|red:colour|dog:animal|blue:colour|horse:animal|green:colour', safari: 'ship:sheep|cup:cap', drums: 'banana:ba-NA-na|table:TA-ble', train: 'She often reads at home.:', bugs: 'My sister goes to school.:My sister go school.', echo: 'She lives in Rome.:' }, wrong = [];
  const p = await ctx.newPage(); await p.addInitScript(() => { window.__miniQuality = 0; });
  await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/test/minigames.html`);
  const games = await p.evaluate(async () => (await import('/src/minigames/model.ts')).MINI_GAMES.map((g) => g.k));
  for (const k of games) for (const look of ['', 'simple']) {
    await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/test/minigames.html?game=${k}${look && '&look=' + look}&rush=0&sound=0${words[k] ? `&words=${encodeURIComponent(words[k])}` : ''}`);
    await p.getByRole('button', { name: 'Play', exact: true }).click(); await p.locator('.mini.is-on').waitFor({ timeout: 60000 });
    for (const [width, height] of [[390, 844], [844, 390]]) {
      if (width > 400) { await p.setViewportSize({ width, height }); await p.locator('.mini.is-tall').waitFor({ state: 'detached' }); await p.waitForTimeout(400); }
      const f = await p.locator('.mini-frame').first().boundingBox(), where = `${look} ${k} at ${width} by ${height}`;
      // In the games drawn over the whole screen the scenery passes the edges; what is read and pressed never does.
      const whole = await p.locator('.mini.is-planned, .mini:has(.mini-quiz)').count();
      if (whole) { const cut = await p.locator('.mini-plate, .mini-tools button, .mini-facts .mini-pill, .mini-quiz-answers button, .mini-quiz-ask > div').evaluateAll((all) => all.map((e) => [e.getAttribute('aria-label') || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)).map(([n]) => n)); if (cut.length) wrong.push(`${where}: off the screen: ${cut.join(', ')}`); }
      else if (f.x < -1 || f.y < -1 || f.x + f.width > width + 1 || f.y + f.height > height + 1) wrong.push(`${where}: the frame is ${Object.values(f).map(Math.round)}`);
      const out = await p.locator('.mini-hit').evaluateAll((all) => all.map((e) => [e.getAttribute('aria-label'), e.getBoundingClientRect()]).filter(([, r]) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(([n]) => n));
      if (out.length) wrong.push(`${where}: off the screen: ${out.join(', ')}`);
      if (shots) await p.screenshot({ path: `${shots}/phone-${k}${look}-${width}.png` });
    }
  }
  await p.close(); assert.deepEqual(wrong, []);
}

export async function oldHangman({ p: T, demo: d }, BASE) {
  // A lesson made before Hangman was taken out of Add: it opens, and is still a Hangman.
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`);
  await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Editing/ }).click();
  await editTask(T);
  await T.locator('.task-editor .ProseMirror').first().evaluate(async (el) => { const { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts'); el.editor.commands.setContent({ type: 'doc', content: [newCommunicativeActivity('hangman'), { type: 'paragraph' }] }, true); });
  await T.locator('.task-editor').getByText('Word 1 of 5').first().waitFor();
  const kept = await T.locator('.task-editor .ProseMirror').first().evaluate((el) => el.editor.getJSON().content[0].attrs.kind);
  assert.equal(kept, 'hangman');
}

/** A game that is left gives everything back: however many are opened in a lesson, only the last can still be in memory. */
export async function givenBack({ ctx, p: T, demo: d }, BASE) {
  const verbs = [['doing', 'enjoy'], ['to do', 'want'], ['doing', 'finish'], ['to do', 'hope']], kinds = ['sort', 'potato', 'sort', 'sort'];
  await lesson(T, d, BASE, kinds.map((game, n) => ({ id: 'gb' + n, title: 'Game ' + n, game, way: 'own', words: verbs })), { teach: false });
  const M = await learner(ctx, BASE, d, 'Mia', 'gb0', { width: 1180, height: 820 }, { world: true });
  await M.evaluate(() => {
    const get = HTMLCanvasElement.prototype.getContext; window.drawn = [];
    HTMLCanvasElement.prototype.getContext = function (type, ...more) { const gl = get.call(this, type, ...more); if (gl && /webgl/.test(type) && !window.drawn.some((x) => x.deref() === gl)) window.drawn.push(new WeakRef(gl)); return gl; };
  });
  for (const n of kinds.keys()) {
    await M.locator('.task-list, .ll-tasks, nav').getByText('Game ' + n, { exact: true }).first().click();
    await M.locator('.task-frame').getByText('Game ' + n, { exact: true }).first().waitFor();
    await M.locator('.mini-go').click(); await M.locator('.mini-canvas[data-engine]').waitFor(); await M.waitForTimeout(1500);
  }
  const cdp = await ctx.newCDPSession(M);
  const kept = async () => { for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await M.waitForTimeout(150); } return M.evaluate(() => window.drawn.filter((x) => x.deref()?.canvas.dataset.engine).length); };
  assert.ok(await M.evaluate(() => window.drawn.length) >= kinds.length, 'the games were not drawn');
  await until(M, 'games that were left are still in memory', async () => await kept() <= 1, 8000);
}

export const miniJourneys = {
  'Minigames: a game that is left gives back its picture and its page, however many are opened': givenBack,
  'Minigames: added from their own group, set up on the right, and played as a learner': inTheEditor,
  'Minigames: a game in a lesson has a link of its own, with the class’s look and its pictures': lessonLink,
  'Minigames: a lesson that has a Hangman still opens': oldHangman,
  'Minigames: every game is all on the screen of a phone, upright and on its side': onPhones,
  'Minigames: each word a learner answers reaches the teacher’s pane as it happens': liveAnswers,
  'Minigames: a group plays one game, on a desktop and a phone, and sees each other point': oneGame,
  'Minigames: the sentence games show the teacher what was tried, and a hunt is one on two screens': sentences,
};

/** Runs these journeys against the test dev server. */
export async function runJourneys(miniJourneys) {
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(miniJourneys);
