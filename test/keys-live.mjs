// Two learners in one copy of a game, one with the keyboard: what she answers with a key, and where she goes with the
// arrows, has her name on it on the other learner's screen and on the teacher's, as a tap has. What only she may see
// (her ships, her cards) never leaves her screen. Journeys of test/smoke.mjs; on their own, with the dev server running:
//   BASE_URL=http://localhost:5197 node test/keys-live.mjs [part of a name]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { learner as player, lesson, runJourneys, until } from './minigame-play.mjs';
import { FLAT, learner, lesson as fishLesson, openLesson, speech, stored, teach } from './go-fish-journeys.mjs';
import { lesson as gridLesson } from './grid-journeys.mjs';

const uidOf = (p) => p.evaluate(() => sessionStorage.getItem('mockuid'));
/** Keeps every mark this page shows from now on: whose, the name on it, whether it was a press, and the thing it lies on. */
const watch = (p) => p.evaluate(() => {
  window.__marks = []; if (window.__watching) return; window.__watching = true;
  const look = () => { for (const m of document.querySelectorAll('.pt-mark')) {
    const b = m.getBoundingClientRect(); if (getComputedStyle(m).visibility !== 'visible' || (!b.width && !m.classList.contains('is-spot'))) continue;
    const x = b.left + b.width / 2, y = b.top + b.height / 2, on = [...document.querySelectorAll('[data-point], .mini-hit, .mini button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && Math.abs(r.left + r.width / 2 - x) < 14 && Math.abs(r.top + r.height / 2 - y) < 14; }).map((e) => e.dataset.point ?? e.getAttribute('aria-label') ?? e.textContent.trim());
    const names = [...m.querySelectorAll('.pt-tags b')]; for (const [i, one] of [...m.querySelectorAll('.pt-one')].entries()) window.__marks.push({ who: one.dataset.who, says: names[i]?.textContent.trim() ?? '', pressed: !!one.querySelector('.pt-pulse'), on, x, y });
  } requestAnimationFrame(look); }; look();
});
const marks = (p, who) => p.evaluate((who) => window.__marks.filter((m) => m.who === who), who);
/** What this person has told the others they point at, anywhere. */
const said = (p, id) => p.evaluate((id) => { const out = []; const walk = (n) => { if (!n || typeof n !== 'object') return; for (const [k, v] of Object.entries(n)) { if (k === id && v?.h) out.push(v.h.k); walk(v); } }; walk(JSON.parse(localStorage.mockrtdb ?? '{}').copies); return out; }, id);

const GAMES = [
  { id: 'kn', title: 'Sort them', game: 'sort', look: 'simple', words: [['chair', 'Furniture'], ['apple', 'Food'], ['bread', 'Food']], keys: ['2', 'b'], thing: 'group1' },
  { id: 'kl', title: 'Spell it', game: 'bridge', look: 'simple', words: [['coffee', 'You drink it.']], keys: ['c'], label: 'c' },
  { id: 'ks', title: 'Pass it', game: 'echo', look: 'simple', words: [['I like tea.', '']], keys: ['Space'], thing: 'listen' },
  { id: 'kv', title: 'Win it', game: 'ladder', look: 'simple', words: [['went | goes | gone | going', 'We ___ to the beach yesterday.'], ['much | many | few | lots', 'How ___ milk is there?'], ['than | that | then | as', 'My bag is heavier ___ yours.']], keys: ['1'], thing: 'a0', once: true },
  { id: 'km', title: 'Run', game: 'maze', look: 'simple', keys: ['ArrowLeft', 'ArrowRight', 'w', 's'], moves: true },
];
async function minigames({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, GAMES.map((g) => ({ ...g, way: 'groups' })));
  const size = { width: 1000, height: 720 }, M = await player(ctx, BASE, d, 'Mia', 'kn', size, { world: true }), L = await player(ctx, BASE, d, 'Leo', 'kn', { width: 820, height: 700 }, { world: true });
  // No answer is right on purpose, so a game may end: Enter begins it again.
  const again = async () => { if (await M.locator('.mini-go').count()) { await M.locator('.mini-go').first().focus(); await M.keyboard.press('Enter'); await M.locator('.mini.is-on').waitFor(); await M.locator('.mini').focus(); await M.waitForTimeout(400); } };
  const mia = await uidOf(M);
  for (const [n, g] of GAMES.entries()) {
    if (n) for (const p of [M, L]) { await p.goto(`${BASE}/learn/${d.itemId}?task=${g.id}`); await p.locator('.task-frame .mini').first().waitFor(); }
    await M.bringToFront(); await M.locator('.mini-go').waitFor(); await M.locator('.mini-go').focus(); await M.keyboard.press('Enter');
    for (const p of [M, L]) await p.locator('.mini.is-on').waitFor(); if (!g.moves) await L.locator('.mini-hit, .mini-quiz-answers button').first().waitFor();
    // The first of them is watched on the whole screen, which each has of their own.
    if (!n) { await L.getByRole('button', { name: 'Full screen' }).click(); await L.locator('.mini.is-full').waitFor(); }
    if (!n) { await T.locator('.copy-row', { hasText: 'Group 1' }).locator('button').first().click(); await T.locator('.mini-plate').waitFor(); await watch(T); }
    await watch(L); await M.mouse.move(4, 4); await M.locator('.mini').focus(); await L.waitForTimeout(300); await L.evaluate(() => { window.__marks = []; });
    const right = (m) => m.says.includes('Mia') && (g.moves || (m.pressed && m.on.some((x) => (g.thing ? x === g.thing : x.startsWith('t')))));
    let i = 0;
    await until(L, `${g.game}: Leo does not see what Mia did with ${g.keys.join(', ')}`, async () => { await again(); await M.keyboard.press(g.keys[i++ % g.keys.length]); await M.waitForTimeout(500); return (await marks(L, mia)).some(right); });
    // The answer says who chose it: her name is there once, not on her mark as well.
    if (g.once) { await L.waitForTimeout(400); assert.equal(await L.evaluate(() => [...document.querySelectorAll('.pt-tags b, .mini-votes i')].filter((e) => e.textContent === 'Mia' && e.getClientRects().length && getComputedStyle(e).visibility === 'visible').length), 1, 'Mia is written on her answer twice'); }
    if (g.moves) await until(L, 'the place does not move with her', async () => { await again(); await M.keyboard.press(g.keys[i++ % g.keys.length]); await M.waitForTimeout(500); return new Set((await marks(L, mia)).map((m) => `${Math.round(m.x / 8)},${Math.round(m.y / 8)}`)).size > 1; });
    if (!n) await until(T, 'the teacher does not see what Mia chose with a key', async () => { await again(); await M.keyboard.press(g.keys[i++ % 2]); await M.waitForTimeout(400); return (await marks(T, mia)).some((m) => m.pressed && m.says.includes('Mia')); });
    if (shots) { await again(); await M.keyboard.press(g.keys[0]); await L.waitForTimeout(350); await L.screenshot({ path: `${shots}/live-${g.game}.png` }); }
    // Going to an answer with Tab is pointing at it, and presses nothing.
    if (!n) { await M.waitForTimeout(2600); await L.evaluate(() => { window.__marks = []; }); await until(L, 'Tab does not point', async () => { await again(); await M.keyboard.press('ArrowRight'); await M.waitForTimeout(400); return (await marks(L, mia)).some((m) => !m.pressed && m.on.some((x) => x.startsWith('group'))); }); await L.keyboard.press('Escape'); }
  }
  // A game she plays alone tells nobody.
  await M.close(); await L.close();
}

async function ships(s, BASE) {
  const d = await gridLesson(s, 'ships', 'groups', { gridSquares: 5, gridShips: 2 }); await openLesson(s, BASE, d);
  const quiet = [speech('no'), FLAT], M = await learner(s, BASE, d, 'Mia', quiet), L = await learner(s, BASE, d, 'Leo', quiet), P = { [d.uids.Mia]: M, [d.uids.Leo]: L };
  await s.p.bringToFront(); await teach(s.p); for (const p of [M, L]) await p.locator('.gg[data-ready], .gg-grid').first().waitFor();
  await watch(L); await M.bringToFront(); await M.locator('.gg').first().waitFor();
  // Her ships are hers: she picks one up, carries it and puts it down, and nothing is even sent.
  await M.locator('.gg-grid[data-can], .gg-grid').first().waitFor(); await M.locator('.ca').first().focus(); const sent = [];
  await M.locator('.gg-grid [data-cell][tabindex="0"]').first().focus();
  for (const k of ['Enter', 'ArrowRight', 'ArrowDown', 'r', 'ArrowLeft', 'Enter', 'ArrowDown', 'ArrowRight', 'Enter', 'Escape']) { await M.keyboard.press(k); await M.waitForTimeout(160); sent.push(...await said(M, d.uids.Mia)); }
  assert.deepEqual(sent, [], 'where she puts her ships is sent'); assert.deepEqual((await marks(L, d.uids.Mia)).filter((m) => m.on.length), [], 'Leo sees where Mia puts her ships');
  // Nor what she looks at on the other side's sea: the square she says is shown by the game itself.
  for (const p of [M, L]) { await p.bringToFront(); await p.getByRole('button', { name: 'Start' }).click(); }
  const room = async () => Object.entries(await stored(s.p)).find(([k]) => /\/activities\/[^/]+\/rooms\//.test(k))[1].state.grid;
  await until(s.p, 'the ships are hidden', async () => (await room()).step !== 'place');
  const g = await room(), me = g.sides[g.turn].who[0], A = P[me], B = me === d.uids.Mia ? L : M;
  await A.bringToFront(); await A.locator('.gg-grid[data-can] [data-cell][tabindex="0"]').first().focus(); await watch(B);
  for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft']) { await A.keyboard.press(k); await A.waitForTimeout(200); assert.deepEqual(await said(A, me), [], 'a square she only looks at is sent'); }
  assert.deepEqual(await marks(B, me), []);
  return s;
}

async function hand(s, BASE) {
  const d = await fishLesson(s, 'groups'); await openLesson(s, BASE, d);
  const quiet = [speech('no'), FLAT], P = {}; for (const n of ['Mia', 'Leo', 'Sara']) P[d.uids[n]] = await learner(s, BASE, d, n, quiet);
  await s.p.bringToFront(); await teach(s.p); for (const p of Object.values(P)) await p.locator('.gf-hand').waitFor();
  const room = async () => Object.entries(await stored(s.p)).find(([k]) => /\/activities\/[^/]+\/rooms\//.test(k))[1].state.fish, f = await room(), me = f.seats[f.turn].id, A = P[me], [B] = Object.entries(P).filter(([u]) => u !== me).map(([, p]) => p);
  await watch(B); await A.bringToFront(); await A.locator('.gf-hand button').first().focus(); const sent = [];
  for (const k of ['2', '1', 'ArrowRight', 'ArrowLeft', '1']) { await A.keyboard.press(k); await A.waitForTimeout(250); sent.push(...await said(A, me)); }
  assert.equal(await A.locator('.gf-hand [aria-pressed="true"], .gf-choices button').count() > 0, true, 'the keys choose no card');
  // What is on a card is never sent, nor which of her own cards it is.
  const names = f.hands[me]; assert.ok(!sent.some((k) => names.some((n) => k.includes(n))), 'which card she chose is sent'); assert.deepEqual((await marks(B, me)).filter((m) => m.on.length), [], 'the others see what she does with her cards');
  return s;
}

async function letters(s, BASE) {
  const d = await gridLesson(s, 'hangman', 'groups'); await openLesson(s, BASE, d); const M = await learner(s, BASE, d, 'Mia', []), L = await learner(s, BASE, d, 'Leo', []);
  await s.p.bringToFront(); await teach(s.p); for (const p of [M, L]) await p.locator('.ca-tg-key').first().waitFor();
  await watch(L); await M.bringToFront(); await M.locator('.ca-tg-key').first().focus();
  // A name stays under three seconds, so a slow computer can miss one letter's: another letter is typed, and its name looked for on that letter.
  let seen = false;
  for (const letter of ['e', 't', 'a', 'o']) {
    await M.bringToFront(); await M.keyboard.press(letter);
    for (const end = Date.now() + 8000; !seen && Date.now() < end; await L.waitForTimeout(60)) seen = !!(await L.evaluate(([who, letter]) => [...document.querySelectorAll('.pt-mark')].some((m) => { const e = [...document.querySelectorAll('.ca-tg-key')].find((x) => x.textContent.trim().toLowerCase().startsWith(letter)).getBoundingClientRect(), b = m.getBoundingClientRect(); return m.querySelector(`.pt-one[data-who="${who}"]`) && /Mia/.test(m.textContent) && Math.abs(b.left + b.width / 2 - e.left - e.width / 2) < 14 && Math.abs(b.top + b.height / 2 - e.top - e.height / 2) < 14; }), [d.uids.Mia, letter]).catch(() => false));
    if (seen) break;
  }
  assert.ok(seen, 'Leo does not see a letter Mia typed');
  return s;
}

export const keysJourneys = { 'Minigames: an answer given with the keyboard has the learner’s name on it on the others’ screens': minigames };
export const keysTableJourneys = {
  'Hangman: a letter typed on the keyboard has the learner’s name on it on the others’ screens': letters,
  'Battleships: what a learner does on the sea with the keyboard stays with the learner': ships,
  'Go fish: a card chosen with the keyboard stays with the learner': hand,
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys({ ...keysJourneys, ...keysTableJourneys });
