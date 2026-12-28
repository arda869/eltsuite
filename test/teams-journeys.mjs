// Play in teams, for a class with no phones: the teacher turns it on in the right-hand pane, names the teams, and plays for
// each on the class board (by mouse and by keyboard, in each lesson style, on a phone too); then with a learner looking on.
import assert from 'node:assert/strict';
import { learner, press, stored, teach } from './go-fish-journeys.mjs';

/** The demo lesson with one activity. `names`: the learners who have joined the class (nobody else is left in it). */
export async function lesson(s, kind, names = [], style = 'adult') {
  s.ctx.setDefaultTimeout(60000);
  return s.p.evaluate(async ({ kind, names, style }) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts'), { communicativeFixture } = await import('/test/communicative-fixtures.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix) || k.startsWith(`classes/${d.classId}/activities/`)) await fs.deleteDoc(fs.doc({}, k));
    for (const [k, v] of Object.entries(store)) if (k.startsWith(`classes/${d.classId}/learners/`) && !names.some(n => String(v.displayName).startsWith(n))) await fs.deleteDoc(fs.doc({}, k));
    await fs.setDoc(fs.doc({}, `classes/${d.classId}`), { lessonStyle: style }, { merge: true });
    d.task = await addTask(d.classId, d.itemId, 0, 'task', { title: 'Around town', instructions: '', content: { type: 'doc', content: [communicativeFixture(kind)] } });
    return d;
  }, { kind, names, style });
}
/** Opens the lesson and teaches it: a second lesson in the same session is still being taught. */
export const teachIt = async (s, BASE, d) => {
  await s.p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`); const end = s.p.getByRole('button', { name: 'End the lesson' });
  await s.p.locator('.mode-btn').or(end).first().waitFor(); if (!await end.count()) await teach(s.p);
};
const run = async p => Object.entries(await stored(p)).find(([k]) => /\/activities\/[^/]+$/.test(k))?.[1];
export const room = async p => Object.entries(await stored(p)).find(([k]) => /\/activities\/[^/]+\/rooms\//.test(k))?.[1];
const until = async (p, what, get, test) => { let r; for (let n = 0; n < 160; n++) { r = await get(p); if (test(r)) return r; await p.waitForTimeout(250); } throw Error(`Still waiting: ${what}. ${JSON.stringify(r)?.slice(0, 500)}`); };
const teamsAre = (p, names) => until(p, names.join(), run, r => JSON.stringify(r?.teams?.map(t => t.name)) === JSON.stringify(names));
export const start = async p => { await press(p, 'button', 'Start the activity'); return (await until(p, 'the game', room, r => r?.state.phase === 'running')).state; };
const fits = async (p, name) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${name}: the page scrolls sideways`);
const pane = p => p.locator('.lr').filter({ visible: true });
const turnSwitch = p => p.getByRole('switch', { name: 'Play in teams' }).filter({ visible: true });
const tapSwitch = p => p.locator('.lr-switch').filter({ visible: true }).click(); // on a phone the switch is drawn over its box

async function noPhones(s, BASE, axe) {
  const { p } = s, d = await lesson(s, 'board'); await teachIt(s, BASE, d);
  // Before starting: the switch by keyboard, two teams, and what the start screen says.
  const on = turnSwitch(p); await on.waitFor(); assert.equal(await on.isChecked(), false);
  await on.focus(); await p.keyboard.press('Space'); await teamsAre(p, ['Team A', 'Team B']);
  await p.getByText('Team A and Team B take turns.').waitFor();
  assert.equal(await p.evaluate(() => document.activeElement?.getAttribute('role')), 'switch', 'the keyboard stays on the switch');
  assert.equal(await p.getByRole('button', { name: /^Take out/ }).count(), 0, 'two teams is the fewest');
  await p.keyboard.press('Tab'); const name = pane(p).getByLabel('Name of Team A'); assert.equal(await name.evaluate(x => x === document.activeElement), true);
  await name.fill('The Lions'); await p.keyboard.press('Enter'); await teamsAre(p, ['The Lions', 'Team B']); await p.getByText('The Lions and Team B take turns.').waitFor();
  for (let n = 0; n < 4; n++) await press(p, 'button', 'Add a team'); await teamsAre(p, ['The Lions', 'Team B', 'Team C', 'Team D', 'Team E', 'Team F']);
  assert.equal(await p.getByRole('button', { name: 'Add a team' }).count(), 0, 'six teams is the most');
  await axe(p, 'Teams: before starting');
  for (const x of ['F', 'E', 'D', 'C']) await press(p, 'button', `Take out Team ${x}`); await teamsAre(p, ['The Lions', 'Team B']);
  await name.fill(''); await p.keyboard.press('Enter'); await teamsAre(p, ['Team A', 'Team B']);
  await start(p);
  // The teacher rolls for each team; the pane says whose turn it is.
  const now = async () => (await pane(p).locator('.lr-row, li').filter({ has: p.locator('.lr-now') }).first().textContent()) ?? '';
  const says = team => p.getByText(new RegExp(`roll for ${team}`, 'i')).first().waitFor(), die = () => p.getByRole('button', { name: /^Roll the die/ }).first();
  const roll = async (team, square) => { await says(team); await die().click(); await until(p, `${team} moves`, room, r => r.state.positions[square] > 0); };
  await roll('Team A', 'team-a'); await says('Team B'); assert.match(await now(), /Team A/, 'Team A answers before Team B rolls');
  await die().focus(); await p.keyboard.press('Enter'); await until(p, 'Team B moves', room, r => r.state.positions['team-b'] > 0);
  await axe(p, 'Teams: playing the Board game'); await fits(p, 'a computer');
  // The order, one more team, and a new name while playing.
  await p.getByText('Change the turn order').click(); await press(p, 'button', 'Move Team B earlier'); await until(p, 'the order', room, r => r.state.people[0].id === 'team-b');
  await press(p, 'button', 'Add a team'); await until(p, 'Team C joins', room, r => r.state.people.length === 3);
  await pane(p).getByRole('button', { name: /Team C/ }).first().click(); await pane(p).getByLabel('Name of Team C').fill('The Bears'); await p.keyboard.press('Enter'); await until(p, 'the new name', room, r => r.state.people.some(x => x.name === 'The Bears'));
  // Off: asked first, because the teams have played.
  await turnSwitch(p).click(); const box = p.getByRole('dialog').or(p.getByRole('alertdialog')).filter({ hasText: 'Stop playing in teams?' }); await box.waitFor(); await box.getByRole('button', { name: 'Cancel' }).click(); assert.equal(await turnSwitch(p).isChecked(), true);
  await turnSwitch(p).click(); await box.waitFor(); await box.getByRole('button', { name: 'Stop playing in teams' }).click(); await until(p, 'no teams', run, r => !r?.teams); await turnSwitch(p).waitFor(); assert.equal(await turnSwitch(p).isChecked(), false);
  // A teacher's phone: the teams are under the box, and while playing in the pane that “Your class” opens.
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('mockdemo')), all = JSON.parse(localStorage.getItem('mockfs')); for (const k of Object.keys(all)) if (k.startsWith(`classes/${d.classId}/activities/`)) delete all[k]; localStorage.setItem('mockfs', JSON.stringify(all)); });
  await p.setViewportSize({ width: 390, height: 844 }); await p.reload(); const back = p.getByRole('button', { name: 'Back to teaching live' }); await back.or(p.getByRole('button', { name: 'Your class' })).first().waitFor(); if (await back.count()) await back.click();
  await turnSwitch(p).waitFor(); await tapSwitch(p); await teamsAre(p, ['Team A', 'Team B']); await fits(p, 'a phone, before starting'); await axe(p, 'Teams: before starting, on a phone');
  await start(p); await roll('Team A', 'team-a'); await fits(p, 'a phone, playing'); await axe(p, 'Teams: playing, on a phone');
  await press(p, 'button', 'Your class'); await turnSwitch(p).waitFor(); await p.getByText('Change the turn order').waitFor();
  return s;
}

async function others(s, BASE, axe) {
  const { p } = s, play = {
    counters: async () => { await pane(p).getByText('Team A').first().waitFor(); },
    memory: async () => { for (let n = 0; n < 2; n++) { await p.locator('.ca button[aria-label*="ard"]:not([disabled])').nth(n * 2).click(); await p.waitForTimeout(500); } await until(p, 'two cards', room, r => r.state.seq > 2); },
    snap: async () => { for (let n = 0; n < 2; n++) { const card = p.getByRole('button', { name: /^Turn/ }).and(p.locator(':enabled')).first(); await card.waitFor(); if (!n) await card.focus(); await p.keyboard.press('t'); await until(p, 'a card', room, r => r.state.snapPile.length === n + 1 || r.state.snapTurned > n); } await p.locator('.sn-teams button:enabled').nth(1).waitFor(); await p.keyboard.press('2'); await until(p, 'the call', room, r => r.state.snapLast?.by === 'team-b' || r.state.snapOut?.includes('team-b') || r.state.scores?.['team-b']); },
    taboo: async () => { await press(p, 'button', /Got it/); await until(p, 'a point', room, r => r.state.scores['team-a'] === 1); },
    dominoes: async () => { await p.getByText('Team A’s tiles').waitFor(); },
    backToBoard: async () => { await p.getByText('Team guessing').waitFor(); },
  };
  let n = 0; for (const [kind, moves] of Object.entries(play)) {
    const style = ['adult', 'young', 'exam'][n++ % 3], d = await lesson(s, kind, [], style); await teachIt(s, BASE, d);
    await turnSwitch(p).click(); await p.getByText('Team A and Team B take turns.').waitFor(); await teamsAre(p, ['Team A', 'Team B']);
    await start(p); await pane(p).getByText('Team A').first().waitFor(); await moves().catch(async e => { throw Error(`${kind}: ${e.message}`); });
    await fits(p, kind); await axe(p, `Teams: ${kind}`);
  }
  // Hidden hands: no teams.
  await teachIt(s, BASE, await lesson(s, 'goFish')); await p.getByRole('button', { name: 'Start the activity' }).waitFor(); assert.equal(await turnSwitch(p).count(), 0);
  return s;
}

async function lookingOn(s, BASE, axe) {
  const { p } = s, d = await lesson(s, 'board', ['Mia']); await teachIt(s, BASE, d);
  // With a learner in the class nothing changes: the activity starts for them.
  await until(p, 'the learner’s game', room, r => r?.state.people.length === 1 && !r.state.people[0].letter); assert.equal(await turnSwitch(p).isChecked(), false);
  const mia = await learner(s, BASE, d, 'Mia', []); await mia.getByRole('button', { name: /Roll/ }).first().waitFor();
  await p.bringToFront(); await turnSwitch(p).click(); await teamsAre(p, ['Team A', 'Team B']);
  await mia.bringToFront(); await mia.getByText('Your teacher will start the game.', { exact: false }).waitFor(); assert.equal(await mia.getByRole('switch', { name: 'Play in teams' }).count(), 0);
  await p.bringToFront(); await start(p); await p.getByText('Roll for Team A').first().waitFor(); await press(p, 'button', /^Roll the die/); await until(p, 'Team A moves', room, r => r.state.positions['team-a'] > 0);
  await mia.bringToFront(); await mia.locator('.mact-playing', { hasText: 'Team A is playing' }).waitFor();
  assert.equal(await mia.getByRole('button', { name: /^Roll/ }).and(mia.locator(':enabled')).count(), 0, 'a learner can’t roll for a team'); await axe(mia, 'Teams: a learner looking on');
  const all = await stored(p); assert.equal(Object.keys(all).some(k => /team-[a-f]/.test(k)), false, 'nothing is kept under a team');
  return s;
}

export const teamsJourneys = ({ session, BASE, axe, found }) => {
  const check = (p, name) => axe(p, name, found), go = play => async b => { const s = await session(b); await play(s, BASE, check); return s; };
  return {
    'Play in teams: no phones, the teacher plays a Board game for each team, by keyboard and on a phone': go(noPhones),
    'Play in teams: the other activities with teams, in each lesson style, and one with none': go(others),
    'Play in teams: a learner who opens the lesson looks on': go(lookingOn),
  };
};
