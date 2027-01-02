// Battleships and Secret picture in the browser: two learners play each other (one with the 3D picture on a computer, one
// with the plain one on a phone), the teacher's pane, a learner on their own against the computer by speaking and by
// typing, phones both ways, the teacher's own changes, and the games on paper. Speech is a stand-in (go-fish-journeys.mjs).
import assert from 'node:assert/strict';
import { FLAT, learner, openLesson, press, speech, stored, teach } from './go-fish-journeys.mjs';

/** The demo lesson with one task holding the game, played by two learners together, or by each on their own. */
export async function lesson(s, kind, way, settings = {}, names = ['Mia', 'Leo']) {
  s.ctx.setDefaultTimeout(60000);
  return s.p.evaluate(async ({ names, way, kind, settings }) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask, setTaskFlags } = await import('/src/lib/tasks.ts'), { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const roster = Object.entries(store).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`)), kept = names.map(n => roster.find(([, v]) => String(v.displayName).startsWith(n)));
    for (const [k] of roster) if (!kept.some(([x]) => x === k)) await fs.deleteDoc(fs.doc({}, k));
    d.uids = Object.fromEntries(kept.map(([, v], n) => [names[n], String(v.authUid)]));
    const node = newCommunicativeActivity(kind); node.attrs.id = 'grid'; node.attrs.settings = { ...node.attrs.settings, look: 'adult', ...settings };
    d.task = await addTask(d.classId, d.itemId, 0, 'task', { title: 'Play in pairs', instructions: '', content: { type: 'doc', content: [node] } });
    if (way === 'groups') await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/g1`), { name: 'Groups', groups: [{ id: 'g', name: 'Group 1', members: kept.map(([k]) => k.split('/').pop()) }] });
    if (way) await setTaskFlags(d.classId, d.itemId, d.task, way === 'groups' ? { interaction: 'groups', grouping: 'g1' } : { interaction: 'own' });
    return d;
  }, { names, way, kind, settings });
}
/** What the server holds: every ship and both pictures. A learner on their own has a room on their own device. */
const roomIn = (all, uid = '') => Object.entries(all).find(([k, v]) => /\/activities\/[^/]+\/rooms\//.test(k) && (!uid || (k.includes('/rooms/solo-') && v.state.people[0].id === uid)))?.[1];
const roomOf = async (p, uid = '') => roomIn(await stored(p), uid);
const until = async (p, what, test, uid) => { for (let n = 0; n < 240; n++) { const r = await roomOf(p, uid); if (r?.state?.grid && test(r.state.grid)) return r; await p.waitForTimeout(250); } const seen = await Promise.all(p.context().pages().map(x => x.locator('.gg-tell, .gg-acts button, [role="alert"]').allInnerTexts().catch(() => []))); throw Error(`Still waiting: ${what}. On the screens: ${JSON.stringify(seen)}. ${JSON.stringify((await roomOf(p, uid))?.state?.grid)?.slice(0, 700)}`); };
/** The sentence for a square, and what is on it. */
const words = (p, config, cell) => p.evaluate(async ({ config, cell }) => { const { gridWords } = await import('/src/communicative/gridgame/game.ts'), { sentenceAt, cellAt } = await import('/src/communicative/gridgame/sentences.ts'); return sentenceAt(gridWords(config), ...cellAt(cell)); }, { config, cell });
const cellsOf = (p, config, fleet) => p.evaluate(async ({ config, fleet }) => { const { fleetOf, shipCells } = await import('/src/communicative/gridgame/ships.ts'), all = fleetOf(config); return fleet.flatMap(x => shipCells(x, all.find(k => k.id === x.id).long)); }, { config, fleet });
const ready = p => p.locator('.gg[data-ready]').waitFor({ timeout: 120000 });
const square = async (p, cell) => { await p.bringToFront(); const b = p.locator(`.gg-grid [data-cell="${cell}"]`); await b.waitFor(); const r = await b.boundingBox(); await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
const type = async (p, label, text) => { await p.bringToFront(); await p.getByLabel(label).fill(text); await press(p, 'button', 'Send', p.locator('.gg-type')); };
/** Nothing in the game reaches past its frame or lies over something else that is pressed, and the page stays put. */
async function fits(p, name) {
  // The boards are laid out for the size the game has now: a slow machine takes a moment after the screen changes.
  await p.waitForFunction(() => { const e = document.querySelector('.gg'); return e.dataset.size === `${Math.max(e.clientWidth, 260)} ${Math.max(e.clientHeight, 250)}`; }, null, { timeout: 30000 });
  await p.waitForTimeout(300);
  const out = await p.evaluate(() => {
    const box = document.querySelector('.gg').getBoundingClientRect(), all = [...document.querySelectorAll('.gg-tools button, .gg-plate .mini-plate, .gg-grid, .gg-swap, .gg-acts > *, .gg-side span, .gg-top span')].map(x => [x.className + ' ' + (x.getAttribute('aria-label') || x.textContent).slice(0, 30), x.getBoundingClientRect(), x]).filter(([, r]) => r.width);
    const past = all.filter(([, r]) => r.left < box.left - 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.bottom > box.bottom + 2).map(([n, r]) => `${n} reaches past: ${[r.left, r.top, r.right, r.bottom].map(Math.round)} in ${[box.left, box.top, box.right, box.bottom].map(Math.round)}`);
    const tap = all.filter(([, , x]) => x.matches('.gg-tools button, .gg-grid, .gg-swap, .gg-acts > *')), over = tap.flatMap(([a, r], i) => tap.slice(i + 1).filter(([, q]) => Math.min(r.right, q.right) - Math.max(r.left, q.left) > 3 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 3).map(([b]) => `${a} lies over ${b}`));
    const long = [...document.querySelectorAll('.gg-acts, .mini-plate')].filter(x => x.scrollHeight > x.clientHeight + 2).map(x => `${x.className} is too full (${x.scrollHeight} in ${x.clientHeight})`);
    return [...past, ...over, ...long];
  });
  // A finger or a wheel can't push the page sideways. (Its bar is wider than the screen, and cut off there.)
  await p.bringToFront(); await p.mouse.move(5, 5); await p.mouse.wheel(300, 0); await p.waitForTimeout(150); const moved = await p.evaluate(() => scrollX); if (moved) out.push(`the page scrolls sideways by ${moved}`);
  if (out.length && process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name.replace(/\W+/g, '-')}.png` });
  assert.deepEqual(out, [], name);
}
/** A learner's device never holds what the other side has hidden. */
async function sealed(s, d) {
  // The game and what each device was sent, as they were at one moment: a ship can sink between two readings.
  const all = await stored(s.p), g = roomIn(all).state.grid;
  for (const [name, uid] of Object.entries(d.uids)) {
    const v = Object.entries(all).find(([k]) => k.endsWith(`/views/${uid}`))[1].state.grid, me = g.sides.a.who.includes(uid) ? 'a' : 'b', them = me === 'a' ? 'b' : 'a';
    if (g.ships) { assert.deepEqual(v.ships.fleet[me], g.ships.fleet[me], `${name} has their own ships`); assert.deepEqual(v.ships.fleet[them].map(x => x.id).sort(), [...(g.step === 'won' ? g.ships.fleet[them].map(x => x.id) : g.ships.sunk[them])].sort(), `${name} is only sent the other side’s sunk ships`); }
    else if (g.step !== 'won') { assert.equal(v.secret.pictures[me].name, g.secret.pictures[me].name); assert.ok(!v.secret.pictures[them], `${name} isn’t sent the other side’s picture`); }
  }
}

async function ships(s, BASE, axe) {
  const d = await lesson(s, 'ships', 'groups', { gridSquares: 5, gridShips: 2 }); await openLesson(s, BASE, d);
  const P = { Mia: await learner(s, BASE, d, 'Mia', [speech('no')]), Leo: await learner(s, BASE, d, 'Leo', [speech('no'), FLAT], { width: 390, height: 844 }) };
  await s.p.bringToFront(); await teach(s.p); await until(s.p, 'the game is on', g => g.step === 'place');
  await ready(P.Mia); await ready(P.Leo); assert.equal(await P.Leo.locator('.gg canvas').count(), 0, 'a device with no 3D has the plain boards'); assert.equal(await P.Mia.locator('.gg canvas').count(), 1);
  // The long headings are read down the side, on every screen. Only the picture has turned: both devices mean the same square.
  for (const p of [P.Mia, P.Leo]) { assert.equal(await p.locator('.gg-side span').first().innerText(), 'play tennis'); assert.equal(await p.locator('.gg-top span').first().innerText(), 'I'); }
  const said = p => p.locator('.gg-grid [data-cell="1:3"]').getAttribute('aria-label').then(x => x.split(', ').slice(0, 2).join(', ')); assert.equal(await said(P.Leo), await said(P.Mia));
  // Placing: a tap turns a ship, a drag moves it, and it can't lie on another.
  await fits(P.Mia, 'placing on a computer'); await fits(P.Leo, 'placing on a phone'); await axe(P.Mia, 'Battleships: placing the ships');
  const lying = p => p.locator('.gg-grid [data-cell]').evaluateAll(all => all.filter(x => x.getAttribute('aria-label').split(', ').length > 2).map(x => x.dataset.cell).join(' ')), was = await lying(P.Mia);
  await square(P.Mia, was.split(' ')[0]); await P.Mia.waitForFunction(w => [...document.querySelectorAll('.gg-grid [data-cell]')].filter(x => x.getAttribute('aria-label').split(', ').length > 2).map(x => x.dataset.cell).join(' ') !== w, was);
  await press(P.Leo, 'button', 'Place them for me'); for (const n of ['Mia', 'Leo']) await press(P[n], 'button', 'Start');
  await until(s.p, 'both are ready', g => g.step === 'fire'); await sealed(s, d);
  await s.p.bringToFront(); const pane = s.p.locator('.gg-pane'); await pane.waitFor(); assert.equal(await pane.locator('svg').count(), 2, 'the teacher sees both seas'); await axe(s.p, 'Battleships: teaching, both seas');

  let slips = 0, given = 0, misses = 0;
  for (let n = 0; n < 60; n++) {
    const { state: { grid: g }, config } = await roomOf(s.p); if (g.step === 'won') break;
    const nameOf = Object.fromEntries(Object.entries(d.uids).map(([x, uid]) => [uid, x])), side = g.step === 'answer' ? (g.turn === 'a' ? 'b' : 'a') : g.turn, name = nameOf[g.sides[side].who[0]], p = P[name], them = side === 'a' ? 'b' : 'a';
    if (g.step === 'fire') {
      const on = await cellsOf(s.p, config, g.ships.fleet[them]), all = Array.from({ length: 25 }, (_, i) => `${Math.floor(i / 5)}:${i % 5}`), open = all.filter(x => !g.ships.shots[them][x]), cell = (name === 'Mia' && misses ? open.find(x => on.includes(x)) : open.find(x => !on.includes(x))) ?? open[0]; if (!on.includes(cell)) misses++;
      await p.bringToFront(); await p.getByText('Your turn. Tap a square on their sea.').waitFor(); await square(p, cell); const right = await words(s.p, config, cell);
      if (!slips) { // Nothing is fired without the English: a hint, one more try, and then the sentence itself.
        slips++; await type(p, 'Type the sentence', 'the weather is lovely'); await p.locator('.gg-tell.is-slip').waitFor(); assert.deepEqual((await roomOf(s.p)).state.grid.ships.shots[them], {}); await fits(p, 'a hint'); await axe(p, 'Battleships: a hint');
      } else if (slips === 1 && name !== nameOf[g.sides.a.who[0]]) { // Something quite different is free once (it may be the microphone). Then twice not right: both see the sentence, and the turn passes.
        slips++; for (let k = 1; k < 4; k++) { await type(p, 'Type the sentence', 'I am a banana'); await until(s.p, `try ${k}`, x => x.n >= g.n + k); await p.locator('.gg-tell.is-slip').waitFor({ state: k < 3 ? 'visible' : 'hidden' }); }
        const next = await until(s.p, 'the turn passes', x => x.turn !== g.turn); assert.equal(next.state.grid.shown.cell, cell); assert.deepEqual(next.state.grid.ships.shots[them], {}); for (const q of [P.Mia, P.Leo]) { await q.bringToFront(); await q.getByText(right).first().waitFor(); } given++; continue;
      }
      await type(p, 'Type the sentence', right.toLowerCase().replace(/[.?]/g, '')); await until(s.p, 'the shot flies', x => x.step === 'answer');
    } else {
      const { cell } = g.ships.pending, mine = await cellsOf(s.p, config, g.ships.fleet[side]), hit = mine.includes(cell); if (n < 4) await fits(p, 'answering');
      if (n < 4) { await press(p, 'button', hit ? 'Miss' : 'Hit', p.locator('.gg-answers')); await p.getByText('Look at your sea again.', { exact: false }).first().waitFor(); assert.equal((await roomOf(s.p)).state.grid.n, g.n); }
      const last = hit && await s.p.evaluate(async ({ config, ships, me, cell }) => { const { shotAt } = await import('/src/communicative/gridgame/ships.ts'); return shotAt(config, ships, me, cell).is; }, { config, ships: g.ships, me: side, cell });
      await press(p, 'button', !hit ? 'Miss' : last === 'sunk' ? 'You sank it' : 'Hit', p.locator('.gg-answers')); await until(s.p, 'the answer is given', x => x.n > g.n); await sealed(s, d);
    }
  }
  const g = (await roomOf(s.p)).state.grid; assert.equal(g.step, 'won'); assert.ok(slips === 2 && given === 1 && misses, `slips ${slips}, given ${given}, misses ${misses}`);
  await P.Mia.bringToFront(); await P.Mia.getByRole('dialog', { name: 'The end of the game' }).waitFor(); await axe(P.Mia, 'Battleships: the end'); await P.Leo.bringToFront(); await P.Leo.getByRole('dialog', { name: 'The end of the game' }).waitFor();
  await s.p.bringToFront(); await pane.getByText('To practise again').waitFor(); await pane.getByText('I am a banana', { exact: false }).first().waitFor();
  await press(P.Mia, 'button', 'Play again'); await until(s.p, 'a new round', x => x.round === 2 && x.step === 'place');
  return s;
}

async function shipsAlone(s, BASE, axe) {
  const d = await lesson(s, 'ships', 'own', { gridSquares: 5, gridShips: 2, gridForm: 'ask' }), p = await learner(s, BASE, d, 'Mia', [speech('yes')], { width: 844, height: 390 }), uid = d.uids.Mia, view = () => roomOf(p, uid), say = words => p.evaluate(w => { window.__say = w; }, words);
  await ready(p); await fits(p, 'a phone on its side'); await press(p, 'button', 'Start'); await until(p, 'the ships are out', g => g.step === 'fire', uid);
  let turns = 0, answers = 0;
  for (let n = 0; n < 40 && (turns < 3 || answers < 2); n++) {
    const { state: { grid: g }, config } = await view(); if (g.step === 'won') break;
    if (g.step === 'fire' && g.turn === 'a') {
      const cell = ['0:0', '1:1', '2:2', '3:3', '4:4', '0:4', '4:0'].find(x => !g.ships.shots.b[x]); await square(p, cell); const right = await words(p, config, cell); await p.locator('.gg-say .talk-btn').waitFor(); if (!turns) await fits(p, 'speaking on a phone on its side');
      await say([right.toLowerCase().replace(/[?]/g, '')]); await p.locator('.gg-say .talk-btn').click(); await until(p, 'the question is heard', x => x.n > g.n, uid); turns++;
      if (turns === 1) { // Turning the phone keeps the game going.
        await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(600); assert.ok((await view()).state.grid.n > g.n); await fits(p, 'the phone turned upright');
      }
    } else if (g.step === 'answer' && g.turn === 'b') {
      const on = (await cellsOf(p, config, g.ships.fleet.a)).includes(g.ships.pending.cell), box = p.locator('.gg-answers button'); await box.first().waitFor(); if (!answers) { await fits(p, 'answering a question'); await axe(p, 'Battleships: a short answer'); }
      const texts = await box.allTextContents(); assert.match(texts[0], /^Yes, /); assert.match(texts[1], /^No, /); await box.nth(on ? 0 : 1).click(); await until(p, 'the answer is given', x => x.n > g.n, uid); answers++;
    } else await until(p, 'the computer moves by itself', x => x.n > g.n, uid);
  }
  assert.ok(turns >= 3 && answers >= 2, `turns ${turns}, answers ${answers}`);
  const heard = await p.evaluate(() => window.__spoken.map(x => x[0])); assert.ok(heard.some(x => /\?$/.test(x)) && heard.some(x => /^(Yes|No), /.test(x)), JSON.stringify(heard));
  for (const [w, h] of [[320, 568], [667, 375], [768, 1024], [1280, 800]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await fits(p, `${w} by ${h}`); }
  assert.ok(await p.evaluate(() => performance.getEntriesByType('resource').every(x => !/recordingSpeech/.test(x.name))), 'a learner’s game makes no recordings');
  return s;
}

/** A partner closes the page: one wait, then the computer plays for them at every step, and they play again when they are back. */
async function shipsLeft(s, BASE, axe) {
  const d = await lesson(s, 'ships', 'groups', { gridSquares: 5, gridShips: 2 }); await openLesson(s, BASE, d);
  const P = { Mia: await learner(s, BASE, d, 'Mia', [speech('yes'), FLAT]), Leo: await learner(s, BASE, d, 'Leo', [speech('yes'), FLAT], { width: 390, height: 844 }) };
  await s.p.bringToFront(); await teach(s.p); await until(s.p, 'the game is on', g => g.step === 'place'); await ready(P.Mia); await ready(P.Leo); for (const n of ['Mia', 'Leo']) await press(P[n], 'button', 'Start');
  const first = (await until(s.p, 'both are ready', g => g.step === 'fire')).state.grid, goes = first.sides[first.turn].who[0] === d.uids.Mia ? 'Mia' : 'Leo', stays = goes === 'Mia' ? 'Leo' : 'Mia', p = P[stays], side = first.turn, me = side === 'a' ? 'b' : 'a';
  const address = P[goes].url(); await P[goes].goto('about:blank'); await p.bringToFront();
  const on = p.getByRole('button', { name: `Carry on without ${goes}`, exact: true }); await on.waitFor({ timeout: 60000 }); await fits(p, 'carrying on without a partner');
  assert.ok(await on.evaluate(b => b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight), 'the whole name is on the button'); await axe(p, 'Battleships: a partner has gone'); const pic = async n => { if (process.env.SET_GAME_SHOTS) await p.screenshot({ path: `${process.env.SET_GAME_SHOTS}/${n}.png` }); }; await pic('partner-left'); await on.click();
  // The press goes to the server and back: then the computer plays for them, the button goes, and it never comes again.
  await until(s.p, `the computer plays for ${goes}`, g => g.sides[side].computer && g.sides[side].gone?.length === 1); await on.waitFor({ state: 'detached', timeout: 10000 });
  let shots = 0, answers = 0;
  for (let n = 0; n < 24 && (shots < 2 || answers < 2); n++) {
    const { state: { grid: g }, config } = await roomOf(s.p); if (g.step === 'won') break; assert.equal(await on.count(), 0, 'nobody waits a second time');
    if (g.step === 'fire' && g.turn === me) { const cell = Array.from({ length: 25 }, (_, i) => `${Math.floor(i / 5)}:${i % 5}`).find(x => !g.ships.shots[side][x]); await square(p, cell); if (!shots) { await p.locator('.gg-say .talk-btn').waitFor(); await p.evaluate(w => { window.__say = w; }, [await words(s.p, config, cell)]); await p.locator('.gg-say .talk-btn').click(); } else { const box = p.getByLabel('Type the sentence'); if (!await box.count()) await p.getByRole('button', { name: 'Type instead' }).click(); await type(p, 'Type the sentence', await words(s.p, config, cell)); } shots++; }
    else if (g.step === 'answer' && g.turn === side) { const is = await p.evaluate(async ({ config, ships, me, cell }) => (await import('/src/communicative/gridgame/ships.ts')).shotAt(config, ships, me, cell).is, { config, ships: g.ships, me, cell: g.ships.pending.cell }); await press(p, 'button', is === 'miss' ? 'Miss' : is === 'sunk' ? 'You sank it' : 'Hit', p.locator('.gg-answers')); answers++; }
    await until(s.p, 'the game goes on', x => x.n > g.n);
  }
  await pic('partner-left-computer-plays'); assert.ok(shots >= 2 && answers >= 2, `shots ${shots}, answers ${answers}`);
  // Back in the lesson: the same game, and it is a game for two again.
  await P[goes].goto(address); await ready(P[goes]); const again = await until(s.p, `${goes} is back`, g => !g.sides[side].computer && !g.sides[side].gone); assert.equal(again.state.grid.round, 1); await sealed(s, d);
  return s;
}

async function secret(s, BASE, axe) {
  const d = await lesson(s, 'secretPicture', 'groups', { gridLevel: 1 }); await openLesson(s, BASE, d);
  const P = { Mia: await learner(s, BASE, d, 'Mia', [speech('no')]), Leo: await learner(s, BASE, d, 'Leo', [speech('no'), FLAT], { width: 390, height: 844 }) };
  await s.p.bringToFront(); await teach(s.p); await until(s.p, 'the pictures are given out', g => g.step === 'tell'); await ready(P.Mia); await ready(P.Leo); await sealed(s, d);
  await fits(P.Mia, 'saying or marking on a computer'); await fits(P.Leo, 'saying or marking on a phone'); await axe(P.Mia, 'Secret picture: a computer'); await axe(P.Leo, 'Secret picture: the plain boards');
  await s.p.bringToFront(); const pane = s.p.locator('.gg-pane'); await pane.waitFor(); assert.equal(await pane.locator('svg').count(), 2);
  const nameOf = Object.fromEntries(Object.entries(d.uids).map(([x, uid]) => [uid, x]));
  for (let n = 0; n < 6; n++) { // People speak to each other: the listener marks. A wrong mark is quietly told to the speaker.
    const { state: { grid: g }, config } = await roomOf(s.p), other = g.turn === 'a' ? 'b' : 'a', ear = P[nameOf[g.sides[other].who[0]]], mouth = P[nameOf[g.sides[g.turn].who[0]]], next = g.secret.pictures[g.turn].cells[g.secret.marks[g.turn].length], near = next === '0:0' ? '1:1' : '0:0';
    if (!n) { await square(ear, near); await ear.locator('.gg-tell.is-slip').waitFor(); await mouth.bringToFront(); await mouth.getByText(`They marked “${await words(s.p, config, near)}”.`, { exact: false }).first().waitFor(); assert.equal((await roomOf(s.p)).state.grid.secret.marks[g.turn].length, 0); }
    await square(ear, next); await until(s.p, 'the point is marked', x => x.secret.marks[g.turn].length > g.secret.marks[g.turn].length); await sealed(s, d);
  }
  // A wrong guess costs a turn.
  const { state: { grid: g } } = await roomOf(s.p), me = P.Leo, side = g.sides.a.who.includes(d.uids.Leo) ? 'a' : 'b', them = side === 'a' ? 'b' : 'a';
  await press(me, 'button', 'Name the picture'); await fits(me, 'guessing'); await type(me, 'Is it a…?', 'Is it a dinosaur?'); await until(s.p, 'the wrong guess', x => x.secret.guess && !x.secret.guess.right);
  return { d, P, me, them, pane };
}
/** The same game to its end: a right guess wins, and then both pictures are there to look at. */
async function secretWhole(s, BASE, axe) {
  const { d, P, me, them, pane } = await secret(s, BASE, axe), nameOf = Object.fromEntries(Object.entries(d.uids).map(([x, uid]) => [uid, x]));
  for (let n = 0; n < 6; n++) {
    const { state: { grid: g } } = await roomOf(s.p); if (await me.getByRole('button', { name: 'Name the picture' }).count()) break;
    const other = g.turn === 'a' ? 'b' : 'a', ear = P[nameOf[g.sides[other].who[0]]]; await square(ear, g.secret.pictures[g.turn].cells[g.secret.marks[g.turn].length]); await until(s.p, 'the next point', x => x.n > g.n);
  }
  const { state: { grid: g } } = await roomOf(s.p); await press(me, 'button', 'Name the picture'); await type(me, 'Is it a…?', `Is it ${g.secret.pictures[them].name}?`);
  const end = (await until(s.p, 'the guess wins', x => x.step === 'won')).state.grid; assert.ok(end.secret.guess.right); for (const q of [P.Mia, P.Leo]) { await q.bringToFront(); await q.getByRole('dialog', { name: 'The end of the game' }).waitFor(); }
  await press(P.Mia, 'button', 'Look at the pictures'); await axe(P.Mia, 'Secret picture: both pictures'); await fits(P.Mia, 'both pictures'); await s.p.bringToFront(); await pane.waitFor();
  return s;
}

async function secretAlone(s, BASE, axe) {
  const d = await lesson(s, 'secretPicture', 'own', { gridLevel: 1 }), p = await learner(s, BASE, d, 'Mia', [speech('yes')], { width: 390, height: 844 }), uid = d.uids.Mia, say = words => p.evaluate(w => { window.__say = w; }, words);
  await ready(p); let said = 0, marked = 0, wrong = false; await fits(p, 'a phone held upright');
  for (let n = 0; n < 40 && (said < 3 || marked < 3); n++) {
    const { state: { grid: g }, config } = await until(p, 'the game', x => x.step === 'tell', uid);
    if (g.turn === 'a') {
      const talk = p.locator('.gg-say .talk-btn'); await talk.waitFor(); const next = g.secret.pictures.a.cells[g.secret.marks.a.length]; const right = await words(p, config, next);
      if (!wrong) { // It marks what it hears: a wrong point goes on the picture, and can be said again.
        wrong = true; const other = next === '2:2' ? '3:3' : '2:2', off = await words(p, config, other); await say([off]); await talk.click(); await p.locator('.gg-tell.is-slip').waitFor(); assert.equal((await roomOf(p, uid)).state.grid.secret.wrong, other); await fits(p, 'a wrong point'); await axe(p, 'Secret picture: a wrong point');
      }
      await say([right]); await p.locator('.gg-say .talk-btn:not([disabled])[aria-pressed="false"]').click(); await until(p, 'the point is heard', x => x.secret.marks.a.length > g.secret.marks.a.length, uid); said++;
    } else if (g.secret.told) { const next = g.secret.pictures.b?.cells[g.secret.marks.b.length] ?? g.secret.told.cell; await p.locator('.gg-tell', { hasText: 'Tap the point on their picture.' }).waitFor(); /* as a learner does: once their own screen asks */ if (marked === 1) await p.evaluate(() => { window.__slowAnswer = 0; }); await square(p, next); await until(p, 'the point is marked', x => x.secret.marks.b.length > g.secret.marks.b.length || x.step === 'won', uid); marked++; }
    else { /* once on a slow connection: the computer's move is on the screen before its answer is back, and a tap then still counts */ if (marked === 0) await p.evaluate(() => { window.__slowAnswer = 4000; }); await until(p, 'the computer speaks', x => x.n > g.n, uid); }
  }
  assert.ok(wrong && said >= 3 && marked >= 3, `said ${said}, marked ${marked}`); assert.ok((await p.evaluate(() => window.__spoken.length)) >= 3, 'the computer’s points are heard');
  for (const [w, h] of [[320, 568], [667, 375], [844, 390], [1280, 800]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await fits(p, `${w} by ${h}`); }
  return s;
}

async function editing(s, BASE, axe) {
  const d = await lesson(s, 'ships', ''), t = s.p; await openLesson(s, BASE, d); const sheet = t.locator('.gg-sheet-t').first(); await sheet.waitFor();
  assert.equal(await sheet.locator('tbody tr').count(), 6); await t.locator('[data-part="0:title"]').first().click(); await t.getByLabel('What learners say', { exact: true }).waitFor(); await axe(t, 'Battleships: editing');
  const pick = async (label, choice) => { await t.getByLabel(label, { exact: true }).first().click(); const all = t.getByRole('option'); await (typeof choice === 'number' ? all.nth(choice) : all.filter({ hasText: choice }).first()).click(); };
  await pick('Tense', 'Past simple'); await pick('Kind of sentence', 'Question'); await sheet.getByText(/^Did /).first().waitFor();
  await press(t, 'button', 'See every sentence'); const all = t.getByRole('dialog', { name: 'Every sentence' }); await all.waitFor(); await axe(t, 'Battleships: every sentence');
  const one = all.getByLabel('The sentence for', { exact: false }).first(); await one.fill('Did I do that?'); await all.getByRole('checkbox').nth(1).uncheck(); await all.getByText('We don’t say that.').first().waitFor(); await press(t, 'button', 'Done', all); await sheet.getByText('Did I do that?').waitFor();
  await pick('Use a ready set', 2); await t.waitForFunction(() => !document.querySelector('.gg-sheet-t').textContent.includes('Did I do that?'));
  await pick('Size of the sea', '5'); await t.waitForFunction(() => document.querySelectorAll('.gg-sheet-t tbody tr').length >= 5);
  // On paper: two empty grids and the ships for each learner; a different picture on each half for a pair.
  const paper = await t.evaluate(async () => {
    const { printActivity } = await import('/src/communicative/print.ts'), { configFromNode } = await import('/src/communicative/model.ts'), { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts'), make = kind => printActivity({ ...configFromNode(newCommunicativeActivity(kind)), id: 'x' }), doc = x => new DOMParser().parseFromString(x, 'text/html');
    const a = make('ships'), b = make('secretPicture').filter(x => !x.teacher), first = doc(a[0].html); return { grids: first.querySelectorAll('svg.pa-gg').length, ships: first.querySelectorAll('.pa-gg-list li').length, talk: first.querySelectorAll('.pa-gg-talk dd').length, cut: a.some(x => x.cutout), letters: b.map(x => x.letter), lines: b.map(x => doc(x.html).querySelector('polyline')?.getAttribute('points')) };
  });
  assert.equal(paper.grids, 2); assert.ok(paper.ships >= 3 && paper.talk === 4 && !paper.cut); assert.deepEqual(paper.letters, ['A', 'B']); assert.ok(paper.lines[0] && paper.lines[1] && paper.lines[0] !== paper.lines[1]);
  return s;
}

/** Somebody who comes when the game is on has the same screen as those who play: on a phone, all of it. */
async function late(s, BASE) {
  const d = await lesson(s, 'ships', 'groups', {}, ['Mia', 'Leo', 'Sara']); await openLesson(s, BASE, d);
  // The teacher puts Sara in the group when its game has begun.
  const group = sara => s.p.evaluate(async sara => { const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), all = Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`)); await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/g1`), { name: 'Groups', groups: [{ id: 'g', name: 'Group 1', members: all.filter(([, v]) => sara || !v.displayName.startsWith('Sara')).map(([k]) => k.split('/').pop()) }] }); }, sara);
  await group(false);
  const phone = { width: 390, height: 844 }, whole = async (p, who) => { await p.bringToFront(); await p.locator('.gg').waitFor(); await p.waitForTimeout(1200); const b = await p.locator('.gg').boundingBox(); assert.ok(b.x <= 0 && b.y <= 0 && b.width >= phone.width && b.height >= phone.height, `${who}’s game has ${Math.round(b.width)} × ${Math.round(b.height)} of the phone`); };
  const Leo = await learner(s, BASE, d, 'Leo', [speech('no'), FLAT], phone), Mia = await learner(s, BASE, d, 'Mia', [speech('no'), FLAT]);
  await s.p.bringToFront(); await teach(s.p); await until(s.p, 'the game is on', g => g.step === 'place'); await whole(Leo, 'Leo');
  await press(Leo, 'button', 'Start'); await until(s.p, 'Leo is ready', g => g.ships.ready.b || g.ships.ready.a); await ready(Mia); await Mia.waitForTimeout(1000); await press(Mia, 'button', 'Start'); await until(s.p, 'both are ready', g => g.step === 'fire');
  await group(true);
  const Sara = await learner(s, BASE, d, 'Sara', [speech('no'), FLAT], phone), g = (await roomOf(s.p)).state; assert.ok(!g.people.some(p => p.id === d.uids.Sara), 'Sara came after the start');
  await whole(Sara, 'Sara'); await fits(Sara, 'watching on a phone');
  await press(Sara, 'button', 'Leave full screen'); await Sara.waitForTimeout(400); assert.ok((await Sara.locator('.gg').boundingBox()).height < phone.height, 'and she can leave it');
  await until(s.p, 'Sara plays for a side', g => [...g.sides.a.who, ...g.sides.b.who].includes(d.uids.Sara)); assert.equal(await Sara.getByRole('button', { name: 'Move on' }).count(), 0, 'she plays, and doesn’t watch');
}

export const gridJourneys = ({ session, BASE, axe, found }) => {
  const check = (p, name) => axe(p, name, found), run = play => async b => { const s = await session(b); await play(s, BASE, check); return s; };
  return {
    'Battleships: two learners hide ships, say sentences to fire, and the teacher sees both seas': run(ships),
    'Battleships: on your own against the computer, with questions, on a phone turned both ways': run(shipsAlone),
    'Battleships: a partner leaves, the other waits once, and the computer plays for them until they are back': run(shipsLeft),
    'Secret picture: two learners say, mark and guess, and neither is sent the other’s picture': run(secretWhole),
    'Secret picture: on your own against the computer, which marks what it hears': run(secretAlone),
    'Battleships: a learner who comes late has the whole phone too': run(late),
    'Battleships and Secret picture: made and changed in the right-hand pane, and printed': run(editing),
  };
};
