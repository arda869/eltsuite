// Noughts and crosses, Odd one out, What’s missing and Track dash in a lesson: played by learners, seen live in the teacher’s pane.
//   BASE_URL=http://localhost:5197 node test/minigame-classic-play.mjs [part of a name…]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fits, learner, lesson, pane, runJourneys, until } from './minigame-play.mjs';

const desk = { width: 1180, height: 820 }, phone = { width: 390, height: 844 };
const plate = (p) => p.locator('.mini-plate').innerText();
const ask = (p) => p.locator('.mini-ask');
const openPane = async (T) => { await T.locator('button.lg-cell.is-mini').first().click(); const l = T.locator('.lp-response .mini-answers'); await l.waitFor(); return l; };
const PAST = [['go', 'went'], ['see', 'saw'], ['buy', 'bought'], ['take', 'took|taked|taken'], ['make', 'made'], ['write', 'wrote'], ['come', 'came'], ['eat', 'ate'], ['think', 'thought']];
/** Types or chooses an answer to what the chosen square asks. */
async function answer(p, right = true) {
  await ask(p).waitFor();
  const word = (await plate(p)).trim(), said = right ? PAST.find((x) => x[0] === word)[1].split('|')[0] : 'taked';
  if (await ask(p).locator('input').count()) { await ask(p).locator('input').fill(said); await ask(p).getByRole('button', { name: 'Check' }).click(); } else await ask(p).getByRole('button', { name: said, exact: true }).click();
  return word;
}
const open = (p) => p.locator('.mini-grid button:not(.is-x):not(.is-o)');
/** What the plate said along the way is told when the words never come. */
const mine = async (p, words) => {
  const seen = [];
  await until(p, `“${words}” does not come`, async () => { const t = (await plate(p)).replace(/\s+/g, ' ').trim(); if (seen.at(-1) !== t) seen.push(t); return t.includes(words); }).catch((e) => { throw Error(`${e.message}. It said: ${seen.slice(0, 6).join(' / ')}`); });
};

/** One learner against the computer: turns, a wrong answer, a line, and all of it in the teacher’s pane. */
export async function board({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'nx', title: 'Three in a row', game: 'noughts', way: 'own', words: PAST, settings: { level: 0 } }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'nx', desk);
  await M.locator('.mini-go').click(); await mine(M, 'Your turn'); await fits(M, 'the board');
  await open(M).nth(4).click(); const first = await answer(M);
  await until(T, 'the first square does not reach the teacher', async () => /1 of 1 right/.test(await pane(T)));
  const list = await openPane(T); assert.match(await list.innerText(), new RegExp(first));
  assert.equal(await M.locator('.mini-grid .is-x').count(), 1);
  await mine(M, 'The computer'); await mine(M, 'Your turn');
  await until(T, 'the computer’s answer is not told apart from the learner’s', async () => /by the computer/.test(await list.innerText()));
  const before = await open(M).count(), square = open(M).first(), n = await square.getAttribute('aria-label');
  await square.click(); await answer(M, false); await mine(M, 'stays open');
  assert.equal(await open(M).count(), before, 'a wrong answer takes the square'); assert.ok(await M.getByRole('button', { name: n, exact: true }).count());
  await until(T, 'a wrong answer does not reach the teacher', async () => /taked/.test(await list.innerText()));
  if (shots) await T.screenshot({ path: `${shots}/noughts-pane.png` });
  // Alone it is the best of three games.
  for (let i = 0; i < 30 && !(await M.locator('.mini-stars').count()); i++) {
    await until(M, 'the learner’s turn does not come', async () => (await M.locator('.mini-stars').count()) > 0 || /Your turn/.test(await plate(M))).catch(async (e) => { throw Error(`${e.message}, turn ${i}: “${await plate(M).catch(String)}”, ${await open(M).count()} squares open, ${await ask(M).count()} asked`); });
    if (await M.locator('.mini-stars').count()) break;
    await open(M).first().click(); await answer(M);
    await M.waitForTimeout(500);
  }
  await M.locator('.mini-stars').waitFor();
  await until(T, 'the end does not reach the teacher', async () => /Finished: Crosses \d, noughts \d/.test(await pane(T)));
  // Nothing is handed in when a game ends: the learner has finished.
  await until(T, 'the learner isn’t counted as finished', async () => /^1\s*Finished$/.test((await T.locator('.lp-stat.s-answered').innerText()).trim()) && /^0\s*Playing$/.test((await T.locator('.lp-stat.s-working').innerText()).trim()));
}
/** Two learners, a side each, on one board. */
export async function twoSides({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'ng', title: 'Two teams', game: 'noughts', way: 'groups', words: PAST }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'ng', desk), L = await learner(ctx, BASE, d, 'Leo', 'ng', phone);
  await L.locator('.mini-go').waitFor(); await M.locator('.mini-go').click();
  for (const p of [M, L]) { await until(p, 'whose turn it is isn’t said', async () => /it’s your turn|are choosing/.test(await plate(p))); await fits(p, 'a shared board'); }
  // (A device is told who else is playing a moment after it opens the game. Then one side has the turn, and never both.)
  await until(M, 'both sides have the turn, or neither has', async () => /your turn/.test(await plate(M)) !== /your turn/.test(await plate(L)));
  const mia = /your turn/.test(await plate(M)), [A, B] = mia ? [M, L] : [L, M];
  assert.match(await plate(B), /Crosses are choosing/, 'both sides have the turn');
  await open(B).first().click({ force: true }).catch(() => {}); await B.waitForTimeout(400);
  assert.equal(await ask(A).count(), 0, 'a side plays when it is not its turn');
  await open(A).first().click(); await ask(B).waitFor(); assert.equal(await ask(B).locator('button, input').and(B.locator(':enabled')).count(), 0, 'the other side can answer');
  await answer(A);
  for (const p of [A, B]) await until(p, 'the mark is on one screen only', async () => (await p.locator('.mini-grid .is-x').count()) === 1);
  await until(B, 'the turn does not pass', async () => /your turn/.test(await plate(B)));
  await open(B).first().click(); await answer(B);
  for (const p of [A, B]) await until(p, 'the second mark is on one screen only', async () => (await p.locator('.mini-grid .is-o').count()) === 1);
  const list = await openPane(T);
  await until(T, 'the pane does not say who answered', async () => { const t = await list.innerText(); return /by Mia/.test(t) && /by Leo/.test(t); });
  if (shots) { await T.screenshot({ path: `${shots}/noughts-group-pane.png` }); await L.screenshot({ path: `${shots}/noughts-group-phone.png` }); }
}
const SETS = [['*carrot, apple, banana, pear', 'It’s a vegetable.'], ['*sofa, plate, cup, bowl', 'It’s furniture.'], ['*run, slow, quick, tall', 'It’s a verb.']];
/** Finds the odd one, and why. */
export async function oddOne({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'od', title: 'Odd one out', game: 'odd', way: 'own', words: SETS, settings: { each: 0, why: 1 } }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'od', desk);
  const one = (w) => M.locator('.mini-choices button').filter({ hasText: w }).first(), odd = async (w) => { await one(w).click(); await mine(M, `Why is “${w}”`); };
  await M.locator('.mini-go').click(); await one('carrot').waitFor(); await fits(M, 'the set');
  await one('apple').click();
  const list = await openPane(T);
  await until(T, 'a wrong choice does not reach the teacher', async () => /apple/.test(await list.locator('.mini-tried').first().innerText()));
  await odd('carrot'); assert.equal(await ask(M).getByRole('button').count(), 3, 'there are not three reasons');
  await ask(M).getByRole('button', { name: 'It’s a vegetable.' }).click();
  await until(T, 'the first set does not reach the teacher', async () => /1 of 3 right/.test(await pane(T)));
  for (const [w, why] of [['sofa', 'It’s furniture.'], ['run', 'It’s a verb.']]) { await one(w).waitFor(); await odd(w); await ask(M).getByRole('button', { name: why }).click(); }
  // The set that went wrong comes back at the end, with its sign.
  await M.locator('.mini-return').waitFor(); await one('carrot').waitFor(); await odd('carrot'); await ask(M).getByRole('button', { name: 'It’s a vegetable.' }).click();
  await M.locator('.mini-stars').waitFor();
  await until(T, 'the end does not reach the teacher', async () => /Finished: 3 of 3 right/.test(await pane(T)));
  assert.equal(await M.getByRole('button', { name: 'Play the ones you missed' }).count(), 0, 'in a live lesson that is the teacher’s to choose');
  assert.equal(await list.locator('li.is-later').count(), 1); if (shots) await T.screenshot({ path: `${shots}/odd-pane.png` });
}
const THINGS = ['a cup', 'a plate', 'an egg', 'some bread', 'a knife', 'some milk', 'a spoon'];
/** Looks, and names what has gone. */
export async function tray({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'mg', title: 'What’s missing', game: 'missing', way: 'own', words: THINGS.map((w) => [w, '']), settings: { rounds: 2, see: 3, by: 1, frame: 'There was … on the table.' } }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'mg', desk);
  const seen = () => M.locator('.mini-tray li').allInnerTexts(), list = { l: null };
  await M.locator('.mini-go').click();
  // Two rounds, and the one that went wrong comes back.
  let first = ''; for (let r = 0; r < 3; r++) {
    if (r === 2) await M.locator('.mini-return').waitFor();
    await until(M, 'nothing is on the table', async () => /Look carefully/.test(await plate(M)) && (await seen()).filter(Boolean).length > 3);
    const was = (await seen()).map((x) => x.trim()).filter(Boolean); await fits(M, 'the table');
    await ask(M).waitFor(); const now = (await seen()).map((x) => x.trim()), gone = was.filter((x) => !now.includes(x));
    assert.equal(gone.length, 1, 'one thing goes: ' + JSON.stringify([was, now]));
    assert.match(await ask(M).innerText(), /There was[\s\S]*on the table/);
    if (r === 2) assert.equal(gone[0], first, 'the thing that was missed is missing again');
    if (!r) {
      first = gone[0]; await ask(M).locator('input').fill(now.find(Boolean)); await ask(M).getByRole('button', { name: 'Check' }).click();
      list.l = await openPane(T); await until(T, 'a wrong answer does not reach the teacher', async () => (await list.l.locator('.mini-tried').count()) > 0);
    }
    await ask(M).locator('input').fill(gone[0]); await ask(M).getByRole('button', { name: 'Check' }).click();
    await until(M, 'the whole sentence is not shown', async () => (await plate(M)).includes(`There was ${gone[0]} on the table.`));
    await until(T, 'a round does not reach the teacher', async () => new RegExp(`${Math.min(2, r + 1)} of 2 right`).test(await pane(T)));
  }
  await M.locator('.mini-stars').waitFor(); if (shots) await T.screenshot({ path: `${shots}/missing-pane.png` });
  await until(T, 'the end does not reach the teacher', async () => /Finished: 2 of 2 right/.test(await pane(T)));
}
/** The question with its answer in the gap: “She is ill.” */
const filled = (l) => l[1].replace('…', () => l[0].split(' | ')[0]);
const RUN = [['is | are | am', 'She … ill.'], ['are | is | am', 'We … late.'], ['am | is | are', 'I … here.']];
const LONG = { timeout: 60_000 };
/** The question on the board, once it is asked: its line. The gap in it is drawn as a line to fill. What is said about the
 * question before (“The answer is “She is ill.””) has its words too, with the gap filled: that is no question. */
async function asked(p) {
  let line = null;
  await until(p, 'the question does not come', async () => { const t = await plate(p); line = /\bgap\b/.test(t) ? RUN.find((x) => t.includes(x[1].split('… ')[1])) ?? null : null; return !!line && (await gates(p).count()) === 3; }, 60_000);
  return line;
}
const gates = (p) => p.locator('.mini-choices.is-tracks button:enabled, .mini-hits button');
const track = (p, word) => gates(p).filter({ hasText: new RegExp(`^${word}$`) }).first();
/** Runs through a wrong gate, then the right ones: the wrong one comes back, and all of it is in the teacher’s pane. */
export async function dash({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'td', title: 'Track dash', game: 'track', way: 'own', words: RUN, settings: { blocks: 0, pace: 0 } }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'td', desk);
  await M.locator('.mini-go').click(); const first = await asked(M); await fits(M, 'the tracks');
  const [right, wrong] = first[0].split(' | '); await track(M, wrong).click();
  await mine(M, `The answer is “${filled(first)}”`);
  const list = await openPane(T); await until(T, 'a wrong answer does not reach the teacher', async () => (await list.locator('.mini-tried').allInnerTexts()).some((t) => t.includes(wrong)));
  const seen = [];
  for (let k = 0; k < 3; k++) { const l = await asked(M); seen.push(l[1]); await track(M, l[0].split(' | ')[0]).click(); await mine(M, `“${filled(l)}” is right`); }
  assert.equal(seen.at(-1), first[1], 'the wrong one does not come back last: ' + seen); assert.equal(new Set(seen).size, 3);
  await M.locator('.mini-stars').waitFor(LONG); if (shots) await T.screenshot({ path: `${shots}/track-pane.png` });
  await until(T, 'the end does not reach the teacher', async () => /Finished: 3 of 3 right/.test(await pane(T)));
}
/** One runner for a group: anyone may steer it, and an answer counts once. */
export async function dashTogether({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  await lesson(T, d, BASE, [{ id: 'tg', title: 'Run together', game: 'track', way: 'groups', words: RUN, settings: { blocks: 0, pace: 0 } }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'tg', desk), L = await learner(ctx, BASE, d, 'Leo', 'tg', phone);
  await L.locator('.mini-go').waitFor(); await M.locator('.mini-go').click();
  for (const [k, p] of [M, L, M].entries()) {
    // Read again until they agree: one screen can go on to the next question a moment before the other.
    let a; await until(M, 'the two screens ask different questions', async () => { a = await asked(M); const b = await asked(L); return a[1] === b[1]; }); if (!k) await fits(L, 'the tracks on a phone');
    const word = a[0].split(' | ')[0]; await track(p, word).click();
    for (const q of [M, L]) await until(q, 'the answer is on one screen only', async () => (await plate(q)).includes(`“${filled(a)}” is right`) || (await q.locator('.mini-stars').count()) > 0);
  }
  for (const p of [M, L]) await p.locator('.mini-stars').waitFor(LONG);
  const list = await openPane(T); await until(T, 'the pane does not say who answered', async () => { const t = await list.innerText(); return /by Mia/.test(t) && /by Leo/.test(t) && /3 of 3 right/.test(await pane(T)); });
  if (shots) await L.screenshot({ path: `${shots}/track-group-phone.png` });
}

export const classicJourneys = {
  'Minigames: Noughts and crosses against the computer reaches the teacher’s pane': board,
  'Minigames: Noughts and crosses between two learners keeps the turns': twoSides,
  'Minigames: Odd one out, with the reason, reaches the teacher’s pane': oddOne,
  'Minigames: What’s missing, typed in a sentence, reaches the teacher’s pane': tray,
  'Minigames: Track dash asks again what went wrong, and reaches the teacher’s pane': dash,
  'Minigames: Track dash with one runner for a group': dashTogether,
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(classicJourneys);
