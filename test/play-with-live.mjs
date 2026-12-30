// “Play with …”: a teacher and the one learner of a class play a minigame or an activity together, on two screens. Journeys of test/smoke.mjs.
//   BASE_URL=http://localhost:5197 node test/play-with-live.mjs [part of a name…]
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { learner, lesson, pane, runJourneys, until } from './minigame-play.mjs';

const desk = { width: 1280, height: 860 };
/** The class has one learner, Mia, and a lesson with these games in it. */
export async function oneToOne(T, d, BASE, tasks) {
  await lesson(T, d, BASE, tasks, { teach: false });
  await T.evaluate((d) => {
    const fs = JSON.parse(localStorage.mockfs), C = `classes/${d.classId}`, mia = Object.entries(fs).find(([k, v]) => k.startsWith(`${C}/learners/`) && v.displayName.startsWith('Mia'))[0];
    for (const k of Object.keys(fs)) if (k.startsWith(`${C}/learners/`) && k !== mia) delete fs[k];
    fs[C].learnerCount = 1; localStorage.mockfs = JSON.stringify(fs);
  }, d);
  await T.addInitScript(() => { if (location.protocol === 'about:') return; window.__miniPlain = !sessionStorage.miniWorld; window.__miniQuality = 0; });
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${tasks[0].id}`);
  await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Teaching/ }).click(); await T.locator('.live-panel').waitFor();
}
export const playSwitch = (T) => T.locator('.live-panel').getByRole('switch', { name: 'Play with Mia', exact: true });
const plate = (p) => p.locator('.mini-plate').innerText();
const says = (p, words) => until(p, `“${words}” does not come`, async () => (await plate(p)).includes(words));
const grid = (p, sel) => p.locator('.mini-grid button' + sel);
const PAST = ['go', 'see', 'buy', 'take', 'make', 'write', 'come', 'eat', 'think'].map((w) => [w, `right ${w}`]);
const free = (p) => grid(p, ':not(.is-x):not(.is-o)');
async function go(p, n, right = true) {
  const b = grid(p, `[data-point="q${n}"]`); await b.click(); const ask = p.locator('.mini-ask'); await ask.waitFor();
  await ask.locator('input').fill(right ? `right ${(await plate(p)).trim()}` : 'wrong'); await ask.getByRole('button', { name: 'Check' }).click();
}
/** Noughts and crosses: the teacher is noughts instead of the computer, until they leave. */
export async function noughts({ ctx, p: T, demo: d }, BASE) {
  await oneToOne(T, d, BASE, [{ id: 'pw', title: 'Three in a row', game: 'noughts', way: 'own', words: PAST, settings: { level: 0 } }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'pw', desk);
  // On from the start, and the teacher is in Mia's copy without choosing it.
  await until(T, 'the switch is not on in a class with one learner', async () => playSwitch(T).isChecked());
  await M.getByText(/^You play against /).waitFor(); assert.doesNotMatch(await M.locator('.mini-tells').innerText(), /computer/);
  await M.locator('.mini-go').click(); await says(M, 'Your turn'); await says(T, 'Mia is choosing a square.');
  await go(M, 0); await says(T, 'Your turn'); assert.equal(await grid(M, '.is-x').count(), 1);
  assert.match(await T.locator('.mini-facts').innerText(), /Mia[\s\S]*You/); assert.match(await M.locator('.mini-facts').innerText(), /You/);
  await free(M).first().click({ force: true, timeout: 2000 }).catch(() => {}); assert.equal(await M.locator('.mini-ask').count(), 0, 'the learner plays in the teacher’s turn');
  await go(T, 4, false); await says(M, 'got that wrong. The square stays open.'); await says(M, 'Your turn');
  await go(M, 1); await says(T, 'Your turn'); await go(T, 8); await says(M, 'Your turn'); assert.equal(await grid(M, '.is-o').count(), 1);
  await until(T, 'the teacher’s goes are counted for the learner', async () => /2 of 2 right/.test(await pane(T)));
  // Turned off: the computer has the other side, and nothing on the board has gone.
  await playSwitch(T).click(); await go(M, 3); await says(M, 'The computer'); assert.ok(await grid(M, '.is-x').count() >= 3 && await grid(M, '.is-o').count() >= 1);
  await says(M, 'Your turn'); await playSwitch(T).click();
  await go(M, await grid(M, '[data-point="q2"].is-o').count() ? 6 : 2);
  await M.locator('.mini-card.is-end').waitFor(); assert.match(await M.locator('.mini-card.is-end').innerText(), /You win/); assert.match(await T.locator('.mini-card.is-end').innerText(), /Mia wins/);
  await until(T, 'the teacher’s goes are in the learner’s answers', async () => T.evaluate((d) => { const a = Object.entries(JSON.parse(localStorage.mockfs)).find(([k]) => k.startsWith(`classes/${d.classId}/answers/pw`))?.[1]; const m = a && Object.values(a.responses)[0].mini; return !!m?.d && Object.values(m.a).filter((x) => x.r && !x.c).length === 4; }, d));
}
/** Any other minigame: a question each in one game. Only the learner's own are theirs, and a page that closes leaves the game to them. */
export async function turns({ ctx, p: T, demo: d }, BASE) {
  const words = ['airport', 'ticket', 'suitcase', 'passport', 'window', 'garden'].map((w) => [w, `It is a ${w}.`]);
  await oneToOne(T, d, BASE, [{ id: 'pt', title: 'Find it', game: 'popup', way: 'own', words, settings: { lives: 1 } }]);
  const M = await learner(ctx, BASE, d, 'Mia', 'pt', desk);
  await until(T, 'the switch is not on', async () => playSwitch(T).isChecked());
  await M.locator('.mini-go').click(); await until(T, 'the game does not start for the teacher', async () => T.locator('.mini.is-on').count());
  const word = async (p) => words.find((w) => w[1] === null || (p.said ?? '').includes(w[1]))?.[0];
  const asked = async (p) => { p.said = await plate(p); return word(p); }, hit = (p, w) => p.locator('.mini').getByRole('button', { name: w, exact: true }).first();
  const can = (p) => p.locator('.mini-choices button:enabled, .mini-hits button:enabled, .mini-plainrow button:enabled').count();
  let last = null;
  for (const [n, p, other] of [[0, M, T], [1, T, M], [2, M, T]]) {
    let w; await until(p, `question ${n + 1} is not asked`, async () => (w = await asked(p)) && w !== last && (await hit(p, w).isEnabled()));
    assert.equal(await hit(other, w).isEnabled().catch(() => false), false, 'both can answer the same question');
    if (n === 1) { const no = words.find((x) => x[0] !== w && x[0] !== last)[0]; await hit(p, no).click({ timeout: 3000 }).catch(() => {}); await until(p, 'the question does not go on', async () => hit(p, w).isEnabled()); }
    await hit(p, w).click(); last = w;
  }
  await until(T, 'the teacher’s question counts for the learner', async () => /2 of \d right · 40 points/.test(await pane(T)));
  // The page closes, and the database takes the teacher out of the copy (the stand-in has to be told).
  await T.goto('about:blank'); await M.evaluate(async (d) => { const { ref, remove, getDatabase } = await import('/test/mock/database.ts'); await remove(ref(getDatabase(), `copies/${d.classId}/pt/c/l-${sessionStorage.mockuid}/p/teacher1`)); }, d);
  // The next one was the teacher's; now it is Mia's, and she plays to the end.
  for (let n = 3; n < 6; n++) { let w; await until(M, `question ${n + 1} stays with the teacher who has gone`, async () => (w = await asked(M)) && w !== last && (await hit(M, w).isEnabled())); await hit(M, w).click(); last = w; }
  await M.locator('.mini-stars').waitFor(); assert.doesNotMatch(await M.locator('.mini-card.is-end').innerText(), /6 of 6/);
}
export const playWithJourneys = {
  'Play with one learner: a question each in another game, and the learner goes on when the teacher’s page closes': turns,
  'Play with one learner: noughts and crosses, by name, with the computer when the teacher stops': noughts,
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(playWithJourneys);
