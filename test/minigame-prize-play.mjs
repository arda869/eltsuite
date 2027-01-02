// Top prize and Double up in a lesson: a whole go of each with the keyboard only, two people on one game, and the
// teacher’s pane.
//   BASE_URL=http://localhost:5197 node test/minigame-prize-play.mjs [part of a name…]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { fits, learner, lesson, pane, runJourneys, until } from './minigame-play.mjs';

const desk = { width: 1180, height: 820 }, phone = { width: 390, height: 844 };
const ASK = [['went | goes | gone | going', 'We ___ to the beach yesterday.'], ['much | many | few | lots', 'How ___ milk is there?'], ['than | that | then | as', 'My bag is heavier ___ yours.'], ['at | in | on | to', 'The film starts ___ eight.'], ['were | was | is | be', 'They ___ late for class.']];
const card = (p) => p.locator('.mini-quiz'), money = (p) => p.locator('.mini-facts').innerText(), note = (p) => p.locator('.mini-quiz-note').innerText();
const heard = (p) => p.evaluate(() => window.__heard), focused = (p) => p.evaluate(() => { const e = document.activeElement; return { point: e?.dataset?.point ?? '', words: e?.textContent ?? '', ring: getComputedStyle(e).outlineStyle !== 'none' && parseFloat(getComputedStyle(e).outlineWidth) >= 3 }; });
/** Everything a screen reader is told, in order. */
const listen = (p) => p.evaluate(() => { window.__heard = []; const e = document.querySelector('.mini > [role=status]'); let was = ''; new MutationObserver(() => { const t = e.textContent; if (t && t !== was) window.__heard.push(t); was = t; }).observe(e, { childList: true, characterData: true, subtree: true }); });
const answered = (p) => p.locator('.mini-quiz.is-got, .mini-quiz.is-missed').waitFor();
/** The question of this moment, once it can be answered: its answers, and the letter of the right one and of a wrong one. */
async function question(p) {
  await p.locator('.mini-quiz:not(.is-got):not(.is-missed) .mini-quiz-answers button:not([aria-disabled])').first().waitFor(); await p.waitForTimeout(450);
  const ask = (await p.locator('.mini-quiz-ask').innerText()).replace(/\s+/g, ' '), line = ASK.find(([, c]) => ask.includes(c.split('___ ')[1])), right = line[0].split(' | ')[0];
  const all = await p.locator('.mini-quiz-answers button').evaluateAll((l) => l.map((b) => ({ w: b.querySelector('.mini-quiz-word').textContent, gone: b.classList.contains('is-gone') })));
  const at = all.findIndex((x) => x.w === right), not = all.findIndex((x, i) => i !== at && !x.gone);
  return { ask, right, at, not, wrong: all[not].w, right1: all };
}
const axe = async (p, what) => {
  await p.addScriptTag({ content: readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') });
  const bad = await p.evaluate(async () => (await window.axe.run(document.querySelector('.mini'), { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`));
  assert.deepEqual(bad, [], what);
};
const tabTo = async (p, point) => { for (let i = 0; i < 25; i++) { if ((await focused(p)).point === point) return; await p.keyboard.press('Tab'); } assert.fail(`Tab does not reach ${point}`); };

/** A whole go of Top prize without a mouse: letters, numbers, arrows, the helps, the end and another go. */
export async function topPrize({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'lp', title: 'Top prize', game: 'ladder', way: 'own', words: ASK }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'lp', desk); await listen(M);
  assert.match(await M.locator('.gd-alt').textContent(), /press A, B, C, D or 1, 2, 3, 4/i, 'the way to play is told to a screen reader'); assert.ok(await M.locator('.gd-step').count() > 1 && await M.locator('.gd-step').first().isVisible(), 'and shown in pictures');
  await M.locator('.mini-go').focus(); await M.keyboard.press('Enter');
  let q = await question(M); await fits(M, 'the question'); await axe(M, 'Top prize while playing');
  const before = await card(M).getAttribute('class'); await M.keyboard.press('Control+' + 'abcd'[q.at]); await M.waitForTimeout(200); assert.equal(await card(M).getAttribute('class'), before, 'a key with Ctrl answers');
  await M.keyboard.press('abcd'[q.at]); await answered(M); assert.match(await note(M), /Right\. You have 200 coins/); assert.equal(await M.locator('.mini-quiz-answers .is-right').getAttribute('aria-label'), `${'ABCD'[q.at]}. ${q.right}. This is the right answer`);
  await until(T, 'the money does not reach the teacher', async () => /1 of 5 right · 200 coins/.test(await pane(T)));
  // The 50:50 with Tab and Enter: two answers go, and are said.
  q = await question(M); await tabTo(M, 'help-half'); assert.ok((await focused(M)).ring, 'no ring round what has the focus'); await M.keyboard.press('Enter');
  await until(M, 'the 50:50', async () => (await M.locator('.mini-quiz-answers .is-gone').count()) === 2); assert.match(await note(M), /^Not “\w+” or “\w+”\.$/); assert.ok(await M.locator('[data-point=help-half]').getAttribute('aria-disabled'));
  q = await question(M); await M.keyboard.press(String(q.at + 1)); await answered(M);
  // Nobody is with her in this copy, so there is no class to ask.
  q = await question(M); assert.equal(await M.locator('[data-point=help-ask]').count(), 0); await M.locator('[data-point=a0]').focus();
  // An answer with the arrows and Space. What has the focus stays there for the next question.
  if (q.at > 1) await M.keyboard.press('ArrowDown'); if (q.at % 2) await M.keyboard.press('ArrowRight'); assert.ok((await focused(M)).words.includes(q.right)); await M.keyboard.press(' '); await answered(M);
  q = await question(M); assert.equal((await focused(M)).point, 'a0', 'the next question does not start at its first answer');
  await tabTo(M, 'help-clue'); await M.keyboard.press('Enter'); await until(M, 'the clue', async () => /It (starts|has)/.test(await note(M)));
  if (shots) await M.screenshot({ path: `${shots}/top-prize-helps.png` });
  await M.keyboard.press('abcd'[q.not]); await answered(M); assert.match(await note(M), new RegExp(`The answer is “${q.right}”`)); assert.match(await M.locator('.mini-quiz-answers .is-wrong').getAttribute('aria-label'), /Not right/);
  const end = M.getByRole('dialog', { name: 'Your result' }); await end.waitFor(); assert.match(await end.innerText(), /You won \S+ coins/); assert.match(await end.innerText(), /3 of 5 right/); await axe(M, 'the end of Top prize');
  // She is the only one who played, so there is nobody to compare with and no final scores come by themselves. The teacher can still show them: they lie over the game until the teacher takes them away.
  const show = T.getByRole('button', { name: 'Show the final scores' }).first(); await until(T, 'the scores can’t be shown', async () => show.isEnabled()); assert.equal(await M.locator('.mini-final').count(), 0, 'final scores with one player');
  await show.click(); await M.locator('.mini-final').waitFor();
  await T.getByRole('button', { name: 'Hide the final scores' }).first().click(); await M.locator('.mini-final').waitFor({ state: 'detached' });
  await until(M, 'Play again has no focus', async () => (await focused(M)).words.includes('Play again'));
  const said = await heard(M); for (const w of [/We gap to the beach|We … to the beach|We ___ to the beach/, /Right\. You have 200 coins/, /Not “/, /It (starts|has)/, /The answer is/, /You won/]) assert.equal(said.filter((x) => w.test(x)).length, 1, `${w} is not said once: ${said.join(' | ')}`);
  await until(T, 'the end does not reach the teacher', async () => /Finished: 3 of 5 right/.test(await pane(T)));
  await M.keyboard.press('Enter'); q = await question(M); assert.match(await money(M), /Question 1 of 5/); assert.equal(await M.locator('.mini-quiz-helps .is-used').count(), 0, 'the helps are not back');
}
/** A whole go of Double up without a mouse: coins double, a wrong answer takes none away, and what went wrong comes back. */
export async function doubleUp({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  const coins = (M) => M.locator('.tp-first').innerText();
  await lesson(T, d, BASE, [{ id: 'dp', title: 'Double up', game: 'double', way: 'own', words: ASK.slice(0, 4) }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'dp', desk); await listen(M); await M.locator('.mini-go').focus(); await M.keyboard.press(' ');
  let q = await question(M); assert.match(await coins(M), /Your coins: 100/); await axe(M, 'Double up while playing');
  await M.keyboard.press('abcd'[q.at].toUpperCase()); await answered(M); q = await question(M); await M.keyboard.press(String(q.at + 1)); await answered(M); assert.match(await note(M), /You now have 400 coins/);
  q = await question(M); const missed = q.ask; await M.keyboard.press('abcd'[q.not]); await answered(M); assert.match(await note(M), new RegExp(`The answer is “${q.right}”\\. You still have 400 coins`)); assert.match(await coins(M), /Your coins: 400/);
  if (shots) await M.screenshot({ path: `${shots}/double-missed.png` });
  q = await question(M); await M.keyboard.press('abcd'[q.at]); await answered(M); q = await question(M); assert.equal(q.ask, missed, 'the wrong one does not come back'); assert.match(await note(M), /This question is back, now for 100 coins/); await M.keyboard.press('abcd'[q.at]); await answered(M);
  const end = M.getByRole('dialog', { name: 'Your result' }); await end.waitFor(); assert.match(await end.innerText(), /You have 900 coins/); await axe(M, 'the end of Double up');
  await until(M, 'Play again has no focus', async () => (await focused(M)).words.includes('Play again')); assert.equal((await heard(M)).filter((x) => /You have 900/.test(x)).length, 1);
  await until(T, 'the end does not reach the teacher', async () => /Finished: 4 of 4 right/.test(await pane(T)));
}
/** One game for a group: an answer from the keyboard is seen with its name on the other screen, and most have to agree. */
export async function oneGame({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'lg', title: 'Climb together', game: 'ladder', way: 'groups', words: ASK }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'lg', desk), L = await learner(ctx, BASE, d, 'Leo', 'lg', phone);
  await L.locator('.mini-go').waitFor(); await M.locator('.mini-go').click(); const q = await question(M), o = await question(L); assert.equal(q.at, o.at, 'the answers are in other places'); await fits(L, 'the question on a phone');
  await until(M, 'nobody else is here', async () => /Choose together/.test(await note(M)));
  await M.keyboard.press('abcd'[q.at]);
  const tag = L.locator('.pt-mark', { hasText: 'Mia' }); await tag.waitFor({ timeout: 8000 });
  await until(L, 'Mia’s name is not on the answer she chose', async () => { const a = await tag.locator('.pt-one').first().boundingBox().catch(() => null) ?? await tag.boundingBox(), b = await L.locator(`[data-point=a${q.at}]`).boundingBox(), k = await tag.getAttribute('data-k'); return !!a && k.includes(`a${q.at}`) && a.y + a.height / 2 > b.y && a.y + a.height / 2 < b.y + b.height; }, 6000);
  await until(L, 'her choice is not on the other screen', async () => (await L.locator(`[data-point=a${q.at}] .mini-votes`).innerText()).includes('Mia')); assert.match(await note(L), /1 of 2 have chosen/);
  if (shots) await L.screenshot({ path: `${shots}/top-prize-group-phone.png` });
  await L.locator(`[data-point=a${q.at}]`).click(); for (const p of [M, L]) await until(p, 'the answer is on one screen only', async () => /You have 200 coins/.test(await note(p)));
}

export const prizeJourneys = {
  'Minigames: a whole go of Top prize with the keyboard only, and the teacher’s pane': topPrize,
  'Minigames: a whole go of Double up with the keyboard only, and the teacher’s pane': doubleUp,
  'Minigames: Top prize for a group shows who chose what from the keyboard': oneGame,
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(prizeJourneys);
