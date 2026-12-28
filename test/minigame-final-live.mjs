// The final scores of a minigame: a teacher and three learners, on their own and in groups; shown and hidden, coming by
// themselves, turned off, and still there after a page is loaded again. They are journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lesson, until } from './minigame-play.mjs';

const WORDS = [['cat', 'It says miaow.'], ['dog', 'It barks.']];
const axeSource = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const clean = async (p, what) => {
  await p.evaluate(axeSource);
  const bad = await p.evaluate(async () => (await window.axe.run('.mini-final')).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' ; ')}`));
  assert.deepEqual(bad, [], `axe on ${what}`);
};
async function open(ctx, BASE, d, name, task, size = { width: 1180, height: 820 }) {
  const p = await ctx.newPage();
  await p.addInitScript(() => { window.__miniQuality = 0; window.__miniPlain = true; });
  await p.setViewportSize(size); await p.goto(`${BASE}/dev.html?as=${name}`);
  await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
  await p.goto(`${BASE}/learn/${d.itemId}?task=${task}`); await p.locator('.task-frame .mini').first().waitFor({ timeout: 90000 });
  return p;
}
const screen = (p) => p.locator('.mini-final');
/** Every line as it is read: place, name, score. */
const linesOf = (p) => p.locator('.mini-final .mf-line').evaluateAll((all) => all.map((e) => ({ place: +e.dataset.place, name: e.querySelector('.mf-name b').firstChild.textContent, who: e.querySelector('.mf-name small')?.textContent ?? '', score: parseInt(e.querySelector('.mf-score').textContent, 10), me: e.classList.contains('is-me') })));
const start = async (p) => { await p.locator('.mini-go').click(); await p.locator('.mini-choices button').first().waitFor({ timeout: 60000 }); };
/** Spells both words. slips: a wrong letter first in this many of them, which makes a word worth less. */
async function finish(p, slips = 0) {
  if (await p.locator('.mini-go').isVisible().catch(() => false)) await start(p);
  for (const [n, [word, clue]] of WORDS.entries()) {
    await until(p, `${word} is not asked`, async () => (await p.locator('.mini-plate span').first().innerText()) === clue);
    if (n < slips) { await p.locator('.mini-choices button:not(:disabled)').filter({ hasNotText: word[0] }).first().click(); await p.waitForTimeout(400); }
    for (const ch of word) await p.locator('.mini-choices button:not(:disabled)').getByText(ch, { exact: true }).first().click();
  }
}
const showBtn = (T) => T.getByRole('button', { name: 'Show the final scores' }), hideBtn = (T) => T.locator('.live-panel').getByRole('button', { name: 'Hide the final scores' });
const up = async (all, what) => { for (const [i, p] of all.entries()) await until(p, `${what}: screen ${i + 1} has no final scores`, async () => screen(p).isVisible()); };
const gone = async (all, what) => { for (const [i, p] of all.entries()) await until(p, `${what}: screen ${i + 1} still has the final scores`, async () => (await screen(p).count()) === 0); };

export async function onTheirOwn({ ctx, p: T, demo: d }, BASE) {
  await lesson(T, d, BASE, [{ id: 'fo', title: 'Animals', game: 'bridge', way: 'own', words: WORDS }]);
  assert.equal(await T.getByRole('switch', { name: 'Final scores' }).isChecked(), true, 'the final scores are not on to begin with');
  assert.equal(await showBtn(T).isDisabled(), true, 'there is something to show before anybody has played');
  const M = await open(ctx, BASE, d, 'Mia', 'fo'), L = await open(ctx, BASE, d, 'Leo', 'fo', { width: 390, height: 844 }), S = await open(ctx, BASE, d, 'Sara', 'fo'), all = [T, M, L, S];
  await finish(M, 1); await start(L);
  await until(T, 'the button stays off', async () => showBtn(T).isEnabled());
  await T.waitForTimeout(4000); await gone(all, 'before everyone has finished');
  // Shown by the teacher while Leo still plays: he is there, calmly, and Sara, who has not begun, is not.
  await L.locator('.mini-choices button:not(:disabled)').getByText('c', { exact: true }).first().click();
  await showBtn(T).focus(); await T.keyboard.press('Enter'); await up(all, 'shown by the teacher');
  assert.deepEqual(await linesOf(M), [{ place: 1, name: 'Mia', who: '', score: 30, me: true }]);
  assert.equal((await linesOf(T))[0].me, false);
  await until(M, 'nobody is told once', async () => /Final scores\. You came 1st, with 30 points\./.test(await screen(M).locator('[role=status]').innerText()));
  assert.equal(await M.evaluate(() => document.activeElement?.className.includes('mini-final')), true, 'the keyboard is not brought to it');
  assert.equal(await hideBtn(T).evaluate((e) => e === document.activeElement), true, 'the teacher’s keyboard is taken from the button');
  // On a phone on its side the lesson's own bar stays at the foot of the screen: the button under the scores is over it, whole.
  for (const size of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
    await S.setViewportSize(size); await S.waitForTimeout(600); await S.locator('.mini-final').evaluate((e) => e.scrollIntoView({ block: 'nearest' })); await S.waitForTimeout(300);
    const at = await S.evaluate(() => { const b = document.querySelector('.mf-foot button').getBoundingClientRect(), f = document.querySelector('.frame-foot').getBoundingClientRect(), h = document.querySelector('.mf-top').getBoundingClientRect(); return { say: document.querySelector('.mf-foot button').textContent, bottom: Math.round(b.bottom), foot: Math.round(f.top), top: Math.round(h.top) }; });
    assert.equal(at.say, 'Go to the game'); assert.ok(at.bottom <= at.foot && at.top >= 0, `${size.width}: the button ends at ${at.bottom}, the bar starts at ${at.foot}, the heading at ${at.top}`);
  }
  await S.setViewportSize({ width: 1180, height: 820 });
  // Nobody's browser is given more than names and scores.
  const given = await T.evaluate(({ c }) => Object.values(JSON.parse(localStorage.mockrtdb).copies[c].fo.c).flatMap((x) => Object.values(x.final ?? {})), { c: d.classId });
  assert.ok(given.length >= 3); for (const f of given) { assert.deepEqual(Object.keys(f).sort(), ['l', 'r', 't', 'up']); for (const l of f.l) for (const k of Object.keys(l)) assert.ok(['n', 's', 'me', 'still'].includes(k), `a learner is given ${k}`); }
  // Leo goes on: the game has waited for him, and his score fills in on every screen.
  await until(M, 'who still plays is not said', async () => /Still playing\s*Leo/.test(await screen(M).innerText()));
  await L.getByRole('button', { name: 'Carry on playing' }).click(); await gone([L], 'carrying on');
  for (const ch of ['a', 't']) await L.locator('.mini-choices button:not(:disabled)').getByText(ch, { exact: true }).first().click();
  await until(L, 'dog is not asked', async () => (await L.locator('.mini-plate span').first().innerText()) === 'It barks.');
  for (const ch of 'dog') await L.locator('.mini-choices button:not(:disabled)').getByText(ch, { exact: true }).first().click();
  for (const p of [T, M]) await until(p, 'a new score does not fill in', async () => (await linesOf(p)).map((l) => `${l.place} ${l.name} ${l.score}`).join() === '1 Leo 40,2 Mia 30');
  await up([L], 'when he finishes');
  // The teacher takes it away; then Sara finishes and everyone has, but it was taken away for this play.
  await hideBtn(T).click(); await gone(all, 'hidden');
  await finish(S); await T.waitForTimeout(4500); await gone(all, 'taken away once');
  await showBtn(T).click(); await up(all, 'shown again');
  assert.deepEqual((await linesOf(S)).map((l) => [l.place, l.name, l.score, l.me]), [[1, 'Leo', 40, false], [1, 'Sara', 40, true], [3, 'Mia', 30, false]]);
  await T.waitForTimeout(3600); for (const [p, what] of [[T, 'the teacher’s screen'], [M, 'a learner’s screen'], [L, 'a phone']]) await clean(p, what);
  assert.equal(await L.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'the phone scrolls sideways');
  // A page loaded again, the teacher's too, and somebody who comes late.
  await T.reload(); await T.locator('.live-panel').waitFor(); await L.reload(); await up([T, L], 'after loading again');
  assert.equal(await hideBtn(T).count(), 1);
  const N = await open(ctx, BASE, d, 'Ken', 'fo'); await up([N], 'coming late'); assert.equal((await linesOf(N)).length, 3);
  // Back to their own result, and to the scores again.
  await M.getByRole('button', { name: 'See your result' }).click(); await M.locator('.mini-stars').waitFor(); await M.getByRole('button', { name: 'See the final scores' }).click(); await up([M], 'asked for again');
  // Full screen for a projector, and Escape: the full screen first, then the scores.
  await screen(T).getByRole('button', { name: 'Full screen', exact: true }).click(); await until(T, 'it is not the whole screen', async () => (await screen(T).boundingBox()).width >= 1439);
  await T.keyboard.press('Escape'); await until(T, 'Escape does not leave the full screen', async () => (await screen(T).boundingBox()).width < 1200);
  await T.keyboard.press('Escape'); await gone([T, M, L, S, N], 'Escape');
  // Off: it goes, and there is no button.
  await showBtn(T).click(); await up([T, M], 'before it is turned off');
  await T.getByRole('switch', { name: 'Final scores' }).click(); await gone([T, M, S], 'turned off'); assert.equal(await showBtn(T).count() + await hideBtn(T).count(), 0);
}

export async function comesByItself({ ctx, p: T, demo: d }, BASE) {
  await lesson(T, d, BASE, [{ id: 'fa', title: 'Animals', game: 'bridge', way: 'own', words: WORDS }, { id: 'fz', title: 'Again', game: 'bridge', way: 'own', words: WORDS }]);
  const all = []; for (const n of ['Mia', 'Leo', 'Sara']) all.push(await open(ctx, BASE, d, n, 'fa'));
  await finish(all[0]); await finish(all[1], 2); await T.waitForTimeout(3500); await gone([T, ...all], 'with Sara still to play');
  await finish(all[2], 1); await up([T, ...all], 'when everyone has finished');
  assert.deepEqual((await linesOf(T)).map((l) => [l.place, l.name, l.score]), [[1, 'Mia', 40], [2, 'Sara', 30], [3, 'Leo', 20]]);
  // Turned off, the same class finishes another game and nothing comes.
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=fz`); await T.getByRole('switch', { name: 'Final scores' }).click();
  for (const p of all) { await p.goto(`${BASE}/learn/${d.itemId}?task=fz`); await p.locator('.task-frame .mini').first().waitFor(); await finish(p); }
  await T.waitForTimeout(4500); await gone([T, ...all], 'turned off'); assert.equal(await showBtn(T).count(), 0);
}

export async function inGroups({ ctx, p: T, demo: d }, BASE) {
  await lesson(T, d, BASE, [{ id: 'fg', title: 'Animals', game: 'bridge', way: 'groups', words: WORDS }]);
  assert.equal(await T.getByRole('switch', { name: 'Class leaderboard' }).count(), 0); assert.equal(await T.getByRole('switch', { name: 'Final scores' }).count(), 1);
  const M = await open(ctx, BASE, d, 'Mia', 'fg'), L = await open(ctx, BASE, d, 'Leo', 'fg'), S = await open(ctx, BASE, d, 'Sara', 'fg'), all = [T, M, L, S];
  await finish(M, 1); await T.waitForTimeout(3500); await gone(all, 'with one group still to play');
  await finish(S); await up(all, 'when both groups have finished');
  const seen = await linesOf(L);
  assert.deepEqual(seen.map((l) => [l.place, l.name, l.score, l.me]), [[1, 'Group 2', 40, false], [2, 'Group 1', 30, true]]);
  assert.match(seen[1].who, /^(Mia, Leo|Leo, Mia)$/); assert.match(seen[0].who, /Sara/);
  await until(M, 'a group is not told its place', async () => /Your group came 2nd, with 30 points/.test(await screen(M).innerText()));
  await T.waitForTimeout(3600); await clean(L, 'a learner’s screen, in groups');
  // The whole class at one game has one score, so there is nothing to compare.
  await screen(T).getByRole('button', { name: 'Hide the final scores' }).click(); await gone(all, 'hidden from the screen itself');
}

export const finalJourneys = {
  'Final scores: on their own, shown and hidden by the teacher, on every screen': onTheirOwn,
  'Final scores: they come by themselves when everyone has finished, and not when turned off': comesByItself,
  'Final scores: every group with its learners': inGroups,
};
