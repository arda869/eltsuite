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
  await ask.locator('input').fill(right ? `right ${(await plate(p)).trim()}` : 'wrong'); await ask.getByRole('button', { name: 'Check' }).click({ timeout: 15000 }).catch(async (e) => { throw new Error(`${e.message.split('\n')[0]} Square ${n}. ${await p.evaluate(() => JSON.stringify({ at: location.search, box: document.querySelector('.mini-ask input')?.value, off: document.querySelector('.mini-ask input')?.disabled, game: document.querySelector('.mini')?.className, on: document.querySelector('.mini')?.innerText.slice(0, 400) }))}`); });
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
  // The shared game drops out for a moment while the learner types: the words are still there.
  await grid(M, '[data-point="q1"]').click(); await M.locator('.mini-ask input').fill('right');
  await M.evaluate(async (d) => { const { ref, set, remove, getDatabase } = await import('/test/mock/database.ts'), at = `copies/${d.classId}/pw/c`, was = JSON.parse(localStorage.mockrtdb).copies[d.classId].pw.c; await remove(ref(getDatabase(), at)); await new Promise((r) => setTimeout(r, 300)); await set(ref(getDatabase(), at), was); }, d);
  await until(M, 'the words the learner was typing are gone', async () => (await M.locator('.mini-ask input').inputValue({ timeout: 2000 }).catch(() => '')) === 'right');
  await M.locator('.mini-ask input').fill(`right ${(await plate(M)).trim()}`); await M.locator('.mini-ask').getByRole('button', { name: 'Check' }).click(); await says(T, 'Your turn'); await go(T, 8); await says(M, 'Your turn'); assert.equal(await grid(M, '.is-o').count(), 1);
  await until(T, 'the teacher’s goes are counted for the learner', async () => /2 of 2 right/.test(await pane(T)));
  // Turned off: the computer has the other side, and nothing on the board has gone.
  await playSwitch(T).click();
  // The teacher only watches now: it says whose go it is, and a press on the board is nobody's answer.
  await says(M, 'Your turn'); await says(T, 'Mia is choosing a square.'); assert.match(await T.locator('.mini-facts').innerText(), /Mia[\s\S]*Computer/);
  await free(T).first().click({ force: true, timeout: 2000 }).catch(() => {}); await T.waitForTimeout(400);
  assert.equal(await T.locator('.mini-ask').count(), 0, 'the teacher who only watches plays the learner’s turn'); await says(M, 'Your turn');
  if (process.env.PICTURES) { await T.mouse.move(4, 700); await T.waitForTimeout(500); await T.screenshot({ path: process.env.PICTURES + 'watching.png' }); }
  await go(M, 3); await says(M, 'The computer'); assert.ok(await grid(M, '.is-x').count() >= 3 && await grid(M, '.is-o').count() >= 1);
  await says(M, 'Your turn'); await playSwitch(T).click();
  await go(M, await grid(M, '[data-point="q2"].is-o').count() ? 6 : 2);
  await M.locator('.mini-card.is-end').waitFor(); assert.match(await M.locator('.mini-card.is-end').innerText(), /You win/); assert.match(await T.locator('.mini-card.is-end').innerText(), /Mia wins/);
  // With one learner there are no final scores: nobody to compare with, and the teacher isn't in them.
  await T.waitForTimeout(4500); for (const p of [T, M]) assert.equal(await p.locator('.mf, .mf-line, .mf-place, .mf-name').count(), 0, 'one learner gets final scores');
  assert.doesNotMatch(await pane(T), /Final scores/);
  if (process.env.PICTURES) { await T.mouse.move(4, 700); await T.screenshot({ path: process.env.PICTURES + 'won-no-final-scores.png' }); }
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
/** A task with this activity in it, for the class of one. */
export async function activity(T, d, BASE, id, kind, title, way, { settings = {}, world = false } = {}) {
  await oneToOne(T, d, BASE, [{ id: 'pre', title: 'First', game: 'popup', way: 'own' }]);
  await T.evaluate(async ({ d, id, kind, title, way, settings }) => {
    const { addTask, setTaskFlags } = await import('/src/lib/tasks.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts');
    const node = communicativeFixture(kind); node.attrs.settings = { ...node.attrs.settings, ...settings };
    await addTask(d.classId, d.itemId, 1, 'task', { title, instructions: 'Do this with your partner.', content: { type: 'doc', content: [node, { type: 'paragraph' }] } }, { id });
    await setTaskFlags(d.classId, d.itemId, id, { interaction: way });
  }, { d, id, kind, title, way, settings });
  if (world) await T.evaluate(() => { sessionStorage.miniWorld = '1'; });
  await T.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${id}`); await T.locator('.live-panel').waitFor();
}
export async function mia(ctx, BASE, d, task, size = desk) {
  const p = await ctx.newPage(); await p.setViewportSize(size); await p.goto(`${BASE}/dev.html?as=Mia`);
  await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1'); await p.goto(`${BASE}/learn/${d.itemId}?task=${task}`);
  await p.locator('.task-frame .ca').first().waitFor(); return p;
}
/** What is kept: the room, what each of the two is sent, and everything the learner's own page was given. */
export const kept = (T, d, task) => T.evaluate(({ d, task }) => {
  const fs = Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(`classes/${d.classId}/activities/${task}_`)), of = (part) => Object.fromEntries(fs.filter(([k]) => k.includes(`/${part}/`)).map(([k, v]) => [k.split('/').pop(), v]));
  return { room: Object.values(of('rooms'))[0], views: of('views'), learner: Object.values(of('rooms'))[0]?.state.people.find((p) => !p.teacher)?.id };
}, { d, task });
const seated = (T, d, task) => until(T, 'the teacher has no place in the game', async () => (await kept(T, d, task)).room?.state.people.some((p) => p.teacher));
/** Go fish: the teacher sits in the place of a computer player, sees one hand, and leaves it to the computer. */
export async function fish({ ctx, p: T, demo: d }, BASE) {
  await activity(T, d, BASE, 'pf', 'goFish', 'Go fish', 'groups');
  const M = await mia(ctx, BASE, d, 'pf'); await seated(T, d, 'pf'); assert.ok(await playSwitch(T).isChecked());
  let k = await kept(T, d, 'pf'), f = k.room.state.fish; const uid = 'teacher1';
  assert.deepEqual(f.seats.filter((x) => !x.computer).map((x) => x.id), [k.learner, uid]); assert.deepEqual(Object.keys(k.views[uid].state.fish.hands), [uid]); assert.deepEqual(Object.keys(k.views[k.learner].state.fish.hands), [k.learner]);
  // The teacher's screen has their own cards and nobody else's, in the game and in the pane.
  await until(T, 'the teacher does not see a hand', async () => (await T.locator('.task-frame .ca-kind-goFish').count()) > 0); assert.equal(await T.locator('.live-panel').getByText(/’s cards|’s hand/).count(), 0, 'the pane shows the hands');
  await M.getByText('Arda').first().waitFor(); await T.getByText('Mia').first().waitFor();
  await playSwitch(T).click(); await until(T, 'the computer does not take the cards', async () => (await kept(T, d, 'pf')).room.state.people.length === 1);
  k = await kept(T, d, 'pf'); assert.deepEqual(k.room.state.fish.hands[k.learner].length, f.hands[k.learner].length); assert.equal(k.views[uid], undefined); assert.equal(k.room.state.fish.seats.length, f.seats.length);
  await playSwitch(T).click(); await seated(T, d, 'pf');
  // The page closes: a little later the game goes on without the teacher.
  await T.goto('about:blank'); await M.evaluate(async (d) => { const { ref, remove, getDatabase } = await import('/test/mock/database.ts'); for (const c of ['class', 'g-pair1', 'l-' + sessionStorage.mockuid]) await remove(ref(getDatabase(), `copies/${d.classId}/pf/c/${c}/p/teacher1`)); const t = JSON.parse(localStorage.mockrtdb).copies[d.classId].pf.c; for (const c of Object.keys(t)) await remove(ref(getDatabase(), `copies/${d.classId}/pf/c/${c}/p/teacher1`)); }, d);
  await until(M, 'the learner waits for a teacher who has gone', async () => (await kept(M, d, 'pf')).room.state.people.length === 1);
}
/** Battleships: both hide their ships, and take turns. Neither screen has the other's sea. */
export async function ships({ ctx, p: T, demo: d }, BASE, { shot } = {}) {
  await activity(T, d, BASE, 'pb', 'ships', 'Battleships', 'groups');
  const M = await mia(ctx, BASE, d, 'pb'); await seated(T, d, 'pb');
  let k = await kept(T, d, 'pb'); const uid = 'teacher1', side = Object.values(k.room.state.grid.sides).find((x) => x.who.includes(uid)).id, other = side === 'a' ? 'b' : 'a'; assert.equal(k.room.state.grid.step, 'place');
  for (const p of [T, M]) { const b = p.locator('.task-frame').getByRole('button', { name: /Ready|Start|I’m ready/ }).first(); await b.waitFor(); await b.click(); }
  await until(T, 'the ships are not on the sea', async () => (await kept(T, d, 'pb')).room.state.grid.step === 'fire');
  k = await kept(T, d, 'pb'); assert.deepEqual(k.views[uid].state.grid.ships.fleet[other], []); assert.ok(k.views[uid].state.grid.ships.fleet[side].length); assert.deepEqual(k.views[k.learner].state.grid.ships.fleet[side], []);
  assert.equal(await T.locator('.live-panel .gg-pane').count(), 0, 'the pane shows both seas');
  for (let n = 0; n < 2; n++) {
    k = await kept(T, d, 'pb'); const g = k.room.state.grid, before = JSON.stringify(g.ships.shots), p = g.sides[g.turn].who.includes(uid) ? T : M;
    await until(p, 'it is not their turn on the screen', async () => (await p.locator('.gg-grid [data-can], .gg-grid[data-can]').count()) > 0);
    await p.bringToFront(); const sq = p.locator('.gg-grid [role=gridcell]').nth(7 + n), cell = await sq.getAttribute('data-cell'), at = await sq.boundingBox(); await p.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    if (shot && n === 1) { await T.waitForTimeout(1500); await shot(T, M); }
    const right = await T.evaluate(async ({ config, cell }) => { const { gridWords } = await import('/src/communicative/gridgame/game.ts'), { sentenceAt, cellAt } = await import('/src/communicative/gridgame/sentences.ts'); return sentenceAt(gridWords(config), ...cellAt(cell)); }, { config: k.room.config, cell });
    const by = p.locator('.task-frame').getByRole('button', { name: 'Type instead' }); if (await by.isVisible().catch(() => false)) await by.click();
    await p.getByLabel('Type the sentence').fill(right); await p.locator('.gg-type').getByRole('button', { name: 'Send' }).click();
    await until(T, 'the shot is not told', async () => (await kept(T, d, 'pb')).room.state.grid.step === 'answer');
    const o = p === T ? M : T, missed = []; await o.bringToFront();
    // The game says when an answer is wrong, so the right one is found by trying.
    for (const name of ['Miss', 'Hit', 'You sank it', 'Miss', 'Hit', 'You sank it']) { /* twice: on a busy machine a press can come before the buttons are still */ if ((await kept(T, d, 'pb')).room.state.grid.step !== 'answer') break; await o.locator('.gg-answers').getByRole('button', { name }).click({ timeout: 15000 }).catch((e) => { missed.push(`${name}: ${String(e.message).split('\n').slice(0, 24).join(' | ')}`); }); await o.waitForTimeout(1200); }
    await until(T, 'the shot is not kept', async () => JSON.stringify((await kept(T, d, 'pb')).room.state.grid.ships.shots) !== before)
      .catch(async (e) => { const now = await kept(T, d, 'pb'); throw new Error(`${e.message}. Answering: ${o === T ? 'teacher' : 'learner'}. Kept: ${JSON.stringify({ step: now.room.state.grid.step, turn: now.room.state.grid.turn, pending: now.room.state.grid.ships.pending })}. On their screen: ${(await o.locator('.task-frame').innerText()).replace(/\s+/g, ' ').slice(0, 500)}. Presses that missed: ${missed.join(' ; ')}`); });
  }
  // Turned off, everything can be seen again, and the computer has the teacher's sea.
  const fleet = (await kept(T, d, 'pb')).room.state.grid.ships.fleet; await playSwitch(T).click(); await T.locator('.live-panel .gg-pane').waitFor();
  await until(T, 'the computer does not take the sea', async () => !!(await kept(T, d, 'pb')).room.state.grid.sides[side].computer); k = await kept(T, d, 'pb'); assert.deepEqual(k.room.state.grid.ships.fleet, fleet);
}
/** A crossword in two halves: the learner has one, the teacher the other. */
export async function crossword({ ctx, p: T, demo: d }, BASE, { shot } = {}) {
  await activity(T, d, BASE, 'pc', 'pairedCrossword', 'Paired crossword', 'groups');
  const M = await mia(ctx, BASE, d, 'pc'); await seated(T, d, 'pc'); await T.getByText('You’re learner B').waitFor(); await M.getByText('You’re learner A').waitFor(); await M.getByText('Ask Arda').first().waitFor(); await T.getByText(/Ask Mia/).first().waitFor();
  if (shot) await shot(T, M);
  // What each types is kept as their own, two words quickly one after the other too.
  for (const [p, id] of [[T, 'teacher1'], [M, (await kept(T, d, 'pc')).learner]]) {
    await p.bringToFront(); const free = p.locator('.ca-tg-cw input:not([readonly]):not(:disabled)'); await free.nth(0).click(); await p.keyboard.type('IR'); await p.waitForTimeout(900); await free.nth(5).click(); await p.keyboard.type('L');
    await until(T, 'the letters are not kept', async () => Object.keys((await kept(T, d, 'pc')).room.state.answers[id] ?? {}).length >= 1 && JSON.stringify((await kept(T, d, 'pc')).room.state.answers[id]).includes('L'));
  }
  assert.ok(!JSON.stringify((await kept(T, d, 'pc')).views[(await kept(T, d, 'pc')).learner].state.answers).includes('teacher1'), 'the learner is sent what the teacher wrote');
  await T.getByRole('button', { name: 'We’ve finished' }).click(); await T.getByRole('button', { name: 'Finished' }).waitFor();
  await until(T, 'the teacher’s finish is not kept', async () => (await kept(T, d, 'pc')).room.state.completed.includes('teacher1')); assert.equal(await T.locator('.live-panel .lr-line').count(), 0, 'the pane counts the teacher');
  await T.locator('.live-panel').getByRole('button', { name: 'Show both halves' }).click(); await M.getByText(/PORT/).waitFor(); await T.getByText(/AIRPORT/).waitFor();
}
export const playWithJourneys = {
  'Play with one learner: Battleships, with both seas hidden': ships,
  'Play with one learner: a paired crossword, a half each': crossword,
  'Play with one learner: Go fish, in the place of a computer player': fish,
  'Play with one learner: a question each in another game, and the learner goes on when the teacher’s page closes': turns,
  'Play with one learner: noughts and crosses, by name, with the computer when the teacher stops': noughts,
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(playWithJourneys);
