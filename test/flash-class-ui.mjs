// Flashcards in a class, in the running app (the mock in test/mock): each “Done when” line of
// SOW-003, part 3, as a journey a teacher or a learner takes.
//   1 the teacher chooses what counts as done and writes a one-sentence goal when giving a set to a class
//   2 a learner sees the goal and what is left, opens the cards behind a count and practises just those
//   3 practice time and Test scores are saved, and a break isn't counted
//   4 the teacher sees each learner's status and practice time, and the class average for each word
//   5 one action reminds only the learners who haven't started
//   6 the hardest phrases count learners, and chosen phrases become a quiz or a pair task saved as a
//     new lesson draft with exactly those phrases, no names or scores; Cancel changes nothing
//   7 Add to the task has a Flashcards group: each way to use the cards is its own element, and a
//     learner's Match pairs go to their record as game answers, apart from recall
//   8 Flashcards race in Teach live: teams on the classroom screen, questions on learners' phones,
//     each learner's answers saved as race answers and shown in the teacher's progress view
//   9 Race turns on one device for each team are not added to the learner signed in
//   10 Only learners who are in the lesson are put in teams, and one who joins later goes into a team
//   11 A set shared with a class says so, with its results, and shows the learners who study it and where it is used
//   12 Race in class, from the set, leads to the race's window in a lesson taught live, or says what to do first
//   13 Turning a card with Space leaves the cursor on neither answer, and every key still works
//   14 The play button for the teacher's own recording can be seen, in light and dark
// Run: node test/flash-class-ui.mjs               (starts Vite on FLASH_PORT, 5303 by default)
//      node test/flash-class-ui.mjs --only=remind (cases whose name includes the words)
//      node test/flash-class-ui.mjs --shots=DIR   (also saves screenshots of each finished state in DIR)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { learnerTab } from './learner-tab.mjs';

const port = Number(process.env.FLASH_PORT || 5303), base = `http://127.0.0.1:${port}`;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).toLowerCase();
const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
if (shots) await mkdir(shots, { recursive: true });

// An element's settings: in the tab on the right, or opened with Settings on its small bar when the pane is closed.
async function elementSettings(p) {
  const win = p.locator('.el-win');
  const button = p.locator('.el-quick').getByRole('button', { name: 'Settings', exact: true });
  for (let i = 0; i < 40; i++) {
    if (await win.count() && await win.first().isVisible()) return;
    if (await button.count()) { await button.click(); await win.first().waitFor(); return; }
    await p.waitForTimeout(250);
  }
}
async function up() {
  if (await fetch(base).then((r) => r.ok, () => false)) return null;
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe', detached: true });
  for (let i = 0; i < 240; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) return vite;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw Error('The test server did not start');
}

// A signed-in teacher in a fresh mock, as in test/smoke.mjs.
async function teacher(browser, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: shots ? 2 : 1, acceptDownloads: true });
  const errors = [];
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errors.push('Crash: ' + e.message)));
  const p = await ctx.newPage();
  // The first pages after the server starts can reload while Vite prepares its modules.
  let demo;
  for (let i = 0; ; i++) {
    try {
      await p.goto(`${base}/dev.html?seed&as=teacher`);
      await p.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 180000 });
      await p.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
      demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
      break;
    } catch (e) {
      if (i >= 5) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  // Leave the seeding page, so a reload while Vite prepares more modules can't seed again, and open
  // the class once so those modules are ready before the first case. A reload that came first seeded a
  // new class, so the class is read again once the seeding page is left.
  await p.waitForTimeout(3000);
  for (let i = 0; ; i++) {
    try {
      await p.goto(`${base}/dev.html?as=teacher`);
      await p.waitForFunction(() => !!window.__mockDone && true);
      demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
      await p.goto(`${base}/class/${demo.classId}`);
      await p.getByRole('button', { name: 'Add', exact: true }).waitFor({ timeout: 60000 });
      break;
    } catch (e) {
      if (i >= 5) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return { ctx, p, errors, demo };
}
// No accessibility problems (axe-core, WCAG 2 A and AA) in the part of the page named, once it has faded in.
const AXE = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
async function accessible(p, name, within = 'main') {
  await p.addScriptTag({ content: AXE });
  const found = await p.evaluate(async (within) => {
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.race([Promise.allSettled(finite.map((a) => a.finished)), new Promise((r) => setTimeout(r, 2000))]);
    const res = await window.axe.run({ include: [[within]] }, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] });
    return res.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help} at ${v.nodes.slice(0, 3).map((x) => x.target.join(' ')).join('; ')}`);
  }, within);
  assert.deepEqual(found, [], `${name} has accessibility problems`);
}
const shot = async (p, name, full = false) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: full }); };
const PHONE = { width: 390, height: 844 };
const phoneShot = async (p, name, full = false) => {
  if (!shots) return;
  const was = p.viewportSize();
  await p.setViewportSize(PHONE);
  await p.waitForTimeout(400);
  await shot(p, name, full);
  await p.setViewportSize(was);
};
// Nothing is wider than a phone screen: no sideways scrolling of the page.
async function fitsPhone(p, name) {
  const was = p.viewportSize();
  await p.setViewportSize(PHONE);
  await p.waitForTimeout(300);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await p.setViewportSize(was);
  assert.ok(over <= 1, `${name} is ${over}px wider than a phone screen`);
}

// A flashcard set owned by the teacher: cards are [front, back].
async function seedSet(p, title, cards) {
  return p.evaluate(async ({ title, cards }) => {
    const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    const id = 'set' + Math.random().toString(36).slice(2, 9);
    const flash = { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' };
    await setDoc(doc({}, 'sharedDocs/' + id), { kind: 'flash', owner: 'teacher1', ownerName: 'Arda', title, path: '', docKey: 'k' + id, members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), flash });
    for (const [i, c] of cards.entries()) await setDoc(doc({}, `sharedDocs/${id}/cards/c${i}`), { order: i, f: { word: c[0], meaning: c[1] } });
    return id;
  }, { title, cards });
}
// The set as a flashcards item in the demo class, with the teacher's choices.
const giveSet = (s, set, title, deckUse, extra = {}) => s.p.evaluate(async ({ set, classId, title, deckUse, extra }) => {
  const { takeDeck } = await import('/src/flash/deck.ts');
  const { addItem, updateItem } = await import('/src/lib/classes.ts');
  const id = await addItem(classId, null, title, 0, 'flashcards', null, { deck: await takeDeck(set), deckUse });
  if (Object.keys(extra).length) await updateItem(classId, id, extra);
  return id;
}, { set, classId: s.demo.classId, title, deckUse, extra });
// A learner's saved record on a deck, built from answers the way the app builds it:
// [card, kind, help, outcome, src?] in order.
const saveRecord = (p, classId, deckKey, learner, attempts, extra = {}) => p.evaluate(async ({ classId, deckKey, learner, attempts, extra }) => {
  const { doc, setDoc } = await import('/test/mock/firestore.ts');
  const { applyAttempt } = await import('/src/flash/evidence.ts');
  const fs = JSON.parse(localStorage.getItem('mockfs'));
  const uid = Object.entries(fs).find(([k, v]) => k.startsWith('users/') && v.role === 'learner' && String(v.displayName).startsWith(learner))[0].split('/')[1];
  const cards = {};
  attempts.forEach(([card, kind, help, out, src, daysAgo = 0], n) => { cards[card] = applyAttempt(cards[card], { id: 'seed' + n, card, mode: src === 'race' ? 'race' : kind === 'self' ? 'flashcards' : kind === 'match' ? 'match' : 'write', kind, dir: 'back', help, out, ...(src ? { src } : {}) }, Date.now() - daysAgo * 864e5); });
  const now = Date.now();
  await setDoc(doc({}, `classes/${classId}/deckProgress/${deckKey}_${uid}`), { uid, learnerId: fs['users/' + uid].learnerId ?? '', deckKey, name: '', cards: JSON.parse(JSON.stringify(cards)), updatedAt: now, firstAt: now, lastAt: now, modes: { write: now }, ...extra });
  return uid;
}, { classId, deckKey, learner, attempts, extra });
// Known: right yesterday, and right again today.
const right2 = (card) => [[card, 'written', 'none', 'right', undefined, 1], [card, 'written', 'none', 'right']];
const fsOf = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs') || '{}'));
const recordOf = async (p, classId, deckKey, learner) => {
  const fs = await fsOf(p);
  const uid = Object.entries(fs).find(([k, v]) => k.startsWith('users/') && v.role === 'learner' && String(v.displayName).startsWith(learner))[0].split('/')[1];
  return fs[`classes/${classId}/deckProgress/${deckKey}_${uid}`];
};
// A learner's own tab in the same browser (the mock keeps who is signed in for each tab).
async function as(s, name, path, viewport) {
  const page = await s.ctx.newPage();
  if (viewport) await page.setViewportSize(viewport);
  await learnerTab(page, base, name, path);
  return page;
}
const teacherPage = async (s, itemId) => {
  await s.p.goto(`${base}/class/${s.demo.classId}/lesson/${itemId}`);
  await s.p.locator('.deck-page').waitFor();
};
// One of the lists in “How it's used” (DeckUseSettings): what it says now, and choosing from it.
const setting = (p, name) => p.getByRole('button', { name, exact: true });
const choose = async (p, name, option) => { await setting(p, name).click(); await p.getByRole('option', { name: option, exact: true }).click(); };
const WHEN = 'A learner has finished when';
// A button that is on or off (the ways to practise).
const pressed = (button) => button.getAttribute('aria-pressed').then((x) => x === 'true');
const clean = (t) => t.replace(/\s+/g, ' ').trim();
// A learner's row in the teacher's table, by the start of their name.
const rowOf = (p, name) => p.locator('.deck-table tbody tr', { has: p.locator('.deck-name-n', { hasText: new RegExp('^' + name) }) });
// What a press on a learner's row shows under it, by name.
const factsOf = async (p, name) => {
  const more = rowOf(p, name).getByRole('button', { name: /^More about / });
  await more.click();
  const all = Object.fromEntries((await p.locator('.deck-facts > div').evaluateAll((l) => l.map((x) => [x.querySelector('dt').textContent.trim(), x.querySelector('dd').textContent.trim()]))));
  await more.click();
  return all;
};

const TRAVEL = [['itinerary', 'a plan of a journey'], ['boarding pass', 'the card you show to get on a plane'], ['customs', 'where bags are checked at a border'], ['delay', 'when something is late'], ['aisle seat', 'a seat next to the walkway'], ['luggage', 'the bags you travel with']];


// A lesson in the demo class with one task holding a flashcard set as a lesson element.
const lessonWith = (s, set, title, use) => s.p.evaluate(async ({ set, classId, title, use }) => {
  const { takeDeck } = await import('/src/flash/deck.ts');
  const { addItem, updateItem } = await import('/src/lib/classes.ts');
  const { addTask } = await import('/src/lib/tasks.ts');
  const item = await addItem(classId, null, title, 0, 'lesson');
  await updateItem(classId, item, { hidden: false }); // a new lesson is hidden until its teacher shows it
  const el = 'd' + Math.random().toString(36).slice(2, 9);
  await addTask(classId, item, 0, 'task', { title: 'Words for the trip', instructions: '', content: { type: 'doc', content: [{ type: 'flashDeck', attrs: { id: el, deck: await takeDeck(set), use } }, { type: 'paragraph' }] } });
  return { item, key: 'n_' + el };
}, { set, classId: s.demo.classId, title, use });
const teach = async (s, item) => {
  await s.p.goto(`${base}/class/${s.demo.classId}/lesson/${item}`);
  await s.p.locator('.mode-btn').click();
  await s.p.getByRole('menuitemradio', { name: /Teaching/ }).click();
  await s.p.waitForFunction((k) => JSON.parse(localStorage.getItem('mockfs'))[k]?.teaching === true, `classes/${s.demo.classId}/live/state`);
};
const raceNow = (p, c) => p.evaluate((c) => JSON.parse(localStorage.getItem('mockrtdb') || '{}').sessions?.[c]?.race ?? null, c);
const startRaceUi = async (s, who) => {
  await s.p.locator('.live-panel').getByRole('tab', { name: 'Tools', exact: true }).click();
  await s.p.getByRole('button', { name: 'Flashcards race', exact: true }).click();
  const dlg = s.p.getByRole('dialog', { name: 'Flashcards race' });
  await dlg.waitFor();
  await dlg.getByRole('radio', { name: who, exact: true }).click();
  await dlg.getByRole('button', { name: 'Teams', exact: true }).click();
  await s.p.getByRole('option', { name: '2', exact: true }).click();
  return dlg;
};

const cases = {
  async '1 Giving a set to a class: the teacher chooses what counts as done and writes a one-sentence goal'(s) {
    await seedSet(s.p, 'Travel words', TRAVEL);
    await s.p.goto(`${base}/class/${s.demo.classId}`);
    await s.p.getByRole('button', { name: 'Add', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Flashcards', exact: true }).click();
    await s.p.locator('.deck-pick-b', { hasText: 'Travel words' }).click();
    await s.p.locator('.deck-head', { hasText: '6 cards' }).waitFor();
    const form = s.p.locator('.add-to-class');
    // As sets were before the teacher could choose: every card right twice.
    assert.equal(clean(await setting(form, WHEN).innerText()), 'Every card is right twice');
    // A new set starts with Learn on, so it can be finished. The other two ways only turn cards over and match
    // them: without Learn no one could finish, and the teacher is told.
    const learn = form.getByRole('button', { name: 'Learn', exact: true });
    assert.ok(await pressed(learn), 'Learn is on for a new set');
    assert.equal(await form.getByText('Learners can’t finish').count(), 0);
    await learn.click();
    await form.getByText('Learners can’t finish').waitFor();
    await learn.click();
    assert.equal(await form.getByText('Learners can’t finish').count(), 0, 'the warning goes once a way with answers is on');
    // A Test score: choosing it turns Test on, and the teacher sets the score.
    assert.equal(await pressed(form.getByRole('button', { name: 'Test', exact: true })), false);
    await choose(s.p, WHEN, 'A score in Test');
    assert.ok(await pressed(form.getByRole('button', { name: 'Test', exact: true })), 'choosing a Test score turns on the test');
    await choose(s.p, 'Score to reach', '80%');
    assert.equal(clean(await setting(form, 'Score to reach').innerText()), '80%');
    // One sentence, and no more: the box stops at 140 characters.
    const goal = form.getByLabel(/^Goal for learners/);
    assert.equal(await goal.getAttribute('maxlength'), '140');
    await goal.fill('Learn these six travel words before Friday’s speaking lesson.');
    await accessible(s.p, 'Giving a set to a class', '.add-to-class');
    await shot(s.p, '3.05-done-means-and-goal-when-giving-a-set', true);
    await phoneShot(s.p, '3.05-done-means-and-goal-phone', true);
    await fitsPhone(s.p, 'Giving a set to a class');
    await form.getByRole('button', { name: 'Add flashcards', exact: true }).click();
    await s.p.locator('.cw-row .title', { hasText: 'Travel words' }).first().waitFor();
    const fs = await fsOf(s.p);
    const [key, item] = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${s.demo.classId}/items/`) && v.type === 'flashcards' && v.title === 'Travel words');
    assert.deepEqual(item.deckUse.done, { k: 'test', pct: 80 });
    assert.equal(item.deckUse.goal, 'Learn these six travel words before Friday’s speaking lesson.');
    assert.deepEqual(item.deckUse.ways, ['flashcards', 'learn', 'match', 'test']);
    // On the item's page the teacher sees the rule, and can change it; turning Test off takes the rule back.
    await s.p.locator('.cw-row .title', { hasText: 'Travel words' }).first().click();
    const useNow = async () => (await fsOf(s.p))[key].deckUse;
    await s.p.locator('.deck-page').waitFor();
    assert.deepEqual([clean(await setting(s.p, WHEN).innerText()), clean(await setting(s.p, 'Score to reach').innerText())], ['A score in Test', '80%']);
    await s.p.getByRole('button', { name: 'Test', exact: true }).click();
    await setting(s.p, WHEN).filter({ hasText: 'Every card is right twice' }).waitFor();
    assert.deepEqual((await useNow()).done, { k: 'known' });
    await choose(s.p, WHEN, 'They open the set');
    await setting(s.p, WHEN).filter({ hasText: 'They open the set' }).waitFor();
    assert.deepEqual((await useNow()).done, { k: 'opened' });
  },

  async '2 A learner sees the goal and what is left, opens the cards behind a count and practises just those'(s) {
    const set = await seedSet(s.p, 'Airport phrases', TRAVEL);
    const goal = 'Know all six before Friday’s role play at the airport.';
    const item = await giveSet(s, set, 'Airport phrases', { ways: ['flashcards', 'learn', 'write'], who: 'individual', ask: 'back', done: { k: 'known' }, goal });
    // Mia knows two cards, is still learning three and hasn't started one.
    await saveRecord(s.p, s.demo.classId, 'i_' + item, 'Mia', [...right2('c0'), ...right2('c1'), ['c2', 'written', 'none', 'wrong'], ['c3', 'written', 'none', 'right'], ['c4', 'choice', 'choices', 'wrong']]);
    const mia = await as(s, 'Mia', `/learn/${item}`);
    try {
      await mia.locator('.deck-goal').waitFor();
      assert.equal(clean(await mia.locator('.deck-goal').innerText()), goal);
      assert.equal(clean(await mia.locator('.st-left').innerText()), 'To finish, answer each card right twice. 4 cards to go.');
      assert.deepEqual((await mia.locator('.st-count').allInnerTexts()).map(clean), ['2 known', '3 still learning', '1 not started']);
      // The count opens the cards behind it.
      await mia.getByRole('button', { name: '3 still learning', exact: true }).click();
      const open = mia.locator('.st-bucket');
      await open.waitFor();
      assert.deepEqual((await open.locator('.st-bucket-f').allInnerTexts()).map(clean), ['customs', 'delay', 'aisle seat']);
      assert.deepEqual((await open.locator('.st-bucket-b').allInnerTexts()).map(clean), ['where bags are checked at a border', 'when something is late', 'a seat next to the walkway']);
      await accessible(mia, 'A learner’s cards behind a count');
      await shot(mia, '3.05-learner-still-learning-cards');
      await phoneShot(mia, '3.05-learner-still-learning-cards-phone', true);
      await fitsPhone(mia, 'A learner’s cards behind a count');
      // “Practise these 3” asks about those three and no others.
      await open.getByRole('button', { name: 'Practise these 3', exact: true }).click();
      const asked = new Set();
      for (let n = 0; n < 12; n++) {
        if (await mia.locator('.fl-sum').count()) break;
        const prompt = clean(await mia.locator('.fl-ask, .fl-hint-m').first().innerText());
        asked.add(prompt);
        const answer = TRAVEL.find((c) => c[0] === prompt)[1];
        if (await mia.locator('.st-options').count()) await mia.locator('.st-opt', { hasText: answer }).click();
        else { await mia.getByLabel('Your answer').fill(answer); await mia.getByRole('button', { name: 'Check', exact: true }).click(); }
        await mia.locator('.fl-said').waitFor();
        await mia.getByRole('button', { name: 'Continue', exact: true }).click();
        await mia.waitForTimeout(150);
      }
      assert.deepEqual([...asked].sort(), ['aisle seat', 'customs', 'delay'], 'only the cards behind the count were asked');
      await shot(mia, '3.05-learner-practise-these-end');
      // Back on the progress page the counts have moved, and the open list is closed.
      await mia.locator('.fl-sum').getByRole('button', { name: 'Finish', exact: true }).click();
      await mia.locator('.fl-sum').waitFor({ state: 'detached' });
      await mia.locator('.st-count').first().waitFor();
      assert.equal(await mia.locator('.st-bucket').count(), 0);
      await mia.locator('.st-mode:has(strong:text-is("Flashcards"))').click();
      assert.equal(clean(await mia.locator('.st-sort .fs-pos').innerText()), '1 / 6', 'the next way opens the whole set again');
      assert.equal(await mia.locator('.st-pill').count(), 0);
      const rec = await recordOf(mia, s.demo.classId, 'i_' + item, 'Mia');
      assert.ok(rec.cards.c2.ev && rec.cards.c3.ev && rec.cards.c4.ev, 'the practice was saved to Mia’s record');
      assert.ok(!rec.cards.c5, 'the card that was not started was not asked');
    } finally {
      await mia.close();
    }
  },

  async '3 Practice time and Test scores are saved, and a break is not counted'(s) {
    const set = await seedSet(s.p, 'Short test set', TRAVEL.slice(0, 4));
    const item = await giveSet(s, set, 'Short test set', { ways: ['write', 'test'], who: 'individual', ask: 'back', done: { k: 'test', pct: 80 } });
    const mia = await as(s, 'Mia');
    try {
      await mia.clock.install();
      await mia.goto(`${base}/learn/${item}`);
      await mia.locator('.st-left').waitFor();
      assert.equal(clean(await mia.locator('.st-left').innerText()), 'To finish, get 80% or more in Test.');
      // Write: three answers, twenty seconds apart, then a ten-minute break, then one more.
      await mia.locator('.st-mode:has(strong:text-is("Write"))').click();
      const answer = async () => {
        const meaning = clean(await mia.locator('.fl-hint-m').first().innerText());
        await mia.getByLabel('Your answer').fill(TRAVEL.find((c) => c[1] === meaning)?.[0] ?? TRAVEL.find((c) => c[0] === meaning)[1]);
        await mia.getByRole('button', { name: 'Check', exact: true }).click();
        await mia.locator('.fl-said').waitFor();
        await mia.getByRole('button', { name: 'Continue', exact: true }).click();
      };
      await answer();
      await mia.clock.fastForward(20_000);
      await answer();
      await mia.clock.fastForward(20_000);
      await answer();
      await mia.clock.fastForward(600_000);
      await answer();
      await mia.locator('.fl-sum').getByRole('button', { name: 'Finish', exact: true }).click();
      await mia.locator('.st-mode').first().waitFor();
      let rec = await recordOf(mia, s.demo.classId, 'i_' + item, 'Mia');
      assert.ok(rec.time >= 40_000 && rec.time < 60_000, `about forty seconds of practice, and the ten-minute break is not counted: ${rec.time} ms`);
      // A test on all four cards, every answer right: the score is saved and Mia has finished.
      await mia.locator('.st-mode:has(strong:text-is("Test"))').click();
      for (const k of ['Multiple choice', 'True or false', 'Matching']) await mia.getByRole('checkbox', { name: k, exact: true }).uncheck();
      await mia.getByRole('button', { name: 'Start the test', exact: true }).click();
      await mia.locator('.st-tq').first().waitFor();
      const qs = mia.locator('.st-tq');
      for (let n = 0; n < await qs.count(); n++) {
        const text = clean(await qs.nth(n).innerText());
        const card = TRAVEL.find((c) => text.includes(c[0]) || text.includes(c[1]));
        await qs.nth(n).locator('input').fill(text.includes(card[1]) ? card[0] : card[1]);
      }
      await mia.getByRole('button', { name: 'Check my answers', exact: true }).click();
      assert.equal(clean(await mia.locator('.st-score-n').innerText()), '100%');
      rec = await recordOf(mia, s.demo.classId, 'i_' + item, 'Mia');
      assert.equal(rec.test.best, 100);
      assert.equal(rec.test.n, 4, 'the test asked about all four cards');
      await mia.getByRole('button', { name: /All ways to study|Your progress/ }).click();
      assert.equal(clean(await mia.locator('.st-left').innerText()), 'You’ve finished this set.');
      await shot(mia, '3.05-learner-finished-by-test-score');
    } finally {
      await mia.close();
    }
    // The teacher sees the score and the status that follows from the rule.
    await teacherPage(s, item);
    const row = rowOf(s.p, 'Mia');
    await row.waitFor();
    assert.equal(clean(await row.locator('.deck-done-c').innerText()), 'Done');
    const facts = await factsOf(s.p, 'Mia');
    assert.equal(facts['Best in Test'], '100%');
    assert.equal(facts['Practice time'], '1 min');
  },

  async '4 The teacher sees each learner’s status and practice time, and the class average for each word'(s) {
    const set = await seedSet(s.p, 'Travel words for the report', TRAVEL);
    const item = await giveSet(s, set, 'Travel words', { ways: ['flashcards', 'learn', 'write'], who: 'individual', ask: 'back', done: { k: 'known' }, goal: 'Learn these six travel words before Friday’s speaking lesson.' });
    const key = 'i_' + item, c = s.demo.classId;
    // Leo knows every card (done). Sara has started: she missed “itinerary” six times and “customs” once.
    // Mia has started: she missed “itinerary” once, and got “customs” right first time.
    await saveRecord(s.p, c, key, 'Leo', ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'].flatMap(right2), { time: 14 * 60_000 });
    await saveRecord(s.p, c, key, 'Sara', [...Array(6).fill(['c0', 'written', 'none', 'wrong']), ['c2', 'written', 'none', 'wrong'], ...right2('c1'), ...right2('c3'), ['c4', 'written', 'none', 'right']], { time: 9 * 60_000 });
    await saveRecord(s.p, c, key, 'Mia', [['c0', 'written', 'none', 'wrong'], ['c0', 'written', 'answer', 'right'], ...right2('c2'), ['c1', 'choice', 'choices', 'right']], { time: 4 * 60_000 });
    await teacherPage(s, item);
    await rowOf(s.p, 'Leo').waitFor();
    // The class at a glance: who has opened it, and who is done by the teacher's rule.
    const glance = (text) => s.p.locator('.deck-bar-t', { hasText: text }).waitFor();
    await glance('3 of 6 learners have opened it, and 1 is done.');
    const row = (name) => rowOf(s.p, name);
    const status = async (name) => (await row(name).locator('.deck-done-c').count() ? 'Done' : /Not opened yet/.test(await row(name).innerText()) ? 'Not started' : 'Started');
    const time = async (name) => (await factsOf(s.p, name))['Practice time'];
    assert.deepEqual([await status('Leo'), await status('Sara'), await status('Mia'), await status('Ken'), await status('Tom')], ['Done', 'Started', 'Started', 'Not started', 'Not started']);
    assert.deepEqual([await time('Leo'), await time('Sara'), await time('Mia')], ['14 min', '9 min', '4 min']);
    assert.equal(await s.p.locator('.deck-table tbody tr').count(), 6, 'every learner in the class has a row');
    await accessible(s.p, 'The teacher’s view of a set, by learner');
    await shot(s.p, '3.05-teacher-status-and-practice-time', true);
    await phoneShot(s.p, '3.05-teacher-status-and-practice-time-phone', true);
    await fitsPhone(s.p, 'The teacher’s view of a set');
    // The rule changes who is done: with “They open the set”, all three who opened it are.
    await choose(s.p, WHEN, 'They open the set');
    await glance('and 3 are done.');
    assert.equal(await status('Sara'), 'Done');
    await choose(s.p, WHEN, 'Every card is right twice');
    await glance('and 1 is done.');
    assert.equal(await status('Sara'), 'Started');
    // Words: the class average for each word, over the three learners who have started.
    await s.p.getByRole('tab', { name: 'Words', exact: true }).click();
    const word = (w) => s.p.locator('.deck-words tbody tr', { has: s.p.locator('.deck-word-f', { hasText: new RegExp(`^${w}$`) }) });
    // How many know it is written; the class average is the length of the bar beside it.
    const average = async (w) => { const bar = await word(w).locator('td[data-k="Know it"] .st-bar i').evaluateAll((l) => l.reduce((n, i) => n + parseFloat(i.style.width), 0)); return `${Math.round(bar)}% ${clean(await word(w).locator('td[data-k="Know it"]').innerText())}`; };
    const missed = async (w) => clean(await word(w).locator('td[data-k="Missed it"]').innerText());
    assert.equal(await s.p.locator('.deck-words tbody tr').count(), 6, 'one row for each word');
    // itinerary: Leo knows it (1), Sara has never got it right (0.2), Mia has got it right once (0.5).
    assert.equal(await average('itinerary'), '57% 1 of 3');
    assert.equal(await average('customs'), '73% 2 of 3');
    assert.equal(await average('luggage'), '33% 1 of 3');
    // Learners who missed out of learners who tried: Sara's six wrong answers count once.
    assert.equal(await missed('itinerary'), '2 of 3');
    assert.equal(await missed('customs'), '1 of 3');
    assert.equal(await missed('luggage'), '0 of 1');
    await accessible(s.p, 'The teacher’s view of a set, by word');
    await shot(s.p, '3.05-teacher-class-average-for-each-word', true);
    await phoneShot(s.p, '3.05-teacher-class-average-for-each-word-phone', true);
    // The download has each learner's status and practice time, after the columns it had before.
    await s.p.getByRole('tab', { name: 'Learners', exact: true }).click();
    await s.p.getByRole('button', { name: 'More for these results', exact: true }).click();
    const [dl] = await Promise.all([s.p.waitForEvent('download'), s.p.getByRole('menuitem', { name: 'Download as CSV', exact: true }).click()]);
    const csv = (await readFile(await dl.path(), 'utf8')).replace(/^\uFEFF/, '').split('\n');
    assert.match(csv[0], /^Learner,First opened,Last opened,Cards known,.*,Status,Practice time \(minutes\),Best Test score,Race answers right,Race answers,Game answers right,Game answers$/);
    assert.match(csv.find((l) => l.startsWith('Leo')), /,Done,14,,0,0,0,0$/);
    assert.match(csv.find((l) => l.startsWith('Ken')), /,Not started,0,,0,0,0,0$/);
    s.report = { item, set };
  },

  async '5 One action reminds only the learners who haven’t started'(s) {
    const set = await seedSet(s.p, 'Reminder set', TRAVEL);
    const item = await giveSet(s, set, 'Hotel words', { ways: ['flashcards', 'learn'], who: 'individual', ask: 'back' });
    const c = s.demo.classId;
    await saveRecord(s.p, c, 'i_' + item, 'Leo', right2('c0'));
    await saveRecord(s.p, c, 'i_' + item, 'Mia', [['c0', 'self', 'none', 'know']]);
    await teacherPage(s, item);
    const remind = s.p.locator('.remind-b');
    await remind.waitFor();
    const fs0 = await fsOf(s.p);
    const learners = Object.entries(fs0).filter(([k]) => k.startsWith(`classes/${c}/learners/`)).map(([k, v]) => ({ id: k.split('/').pop(), name: v.displayName }));
    const idOf = (first) => learners.find((l) => l.name.startsWith(first)).id;
    const before = Object.keys(fs0).filter((k) => k.startsWith(`classes/${c}/announcements/`)).length;
    assert.equal(clean(await remind.innerText()), 'Remind the 4 who haven’t started');
    assert.equal(await s.p.locator('.deck-row-none', { hasText: 'Not opened yet' }).count(), 4);
    await shot(s.p, '3.05-reminder-before-sending');
    await remind.click();
    const win = s.p.getByRole('dialog', { name: 'Remind learners' });
    assert.equal(await win.locator('.an-people button[aria-pressed="true"]').count(), 4, 'the four names are shown first');
    await win.getByRole('button', { name: 'Send to 4 learners', exact: true }).click();
    await s.p.locator('.wn-toast', { hasText: 'Reminder sent to 4 learners.' }).waitFor();
    await s.p.locator('.remind .hint', { hasText: /^Last reminder: today, / }).waitFor();
    assert.equal(clean(await remind.innerText()), 'Remind them again…');
    await remind.click(); assert.ok(await win.getByRole('button', { name: 'Send to nobody', exact: true }).isDisabled(), 'nobody is reminded twice in a day by accident'); await s.p.keyboard.press('Escape');
    await accessible(s.p, 'The reminder, sent');
    await shot(s.p, '3.05-reminder-sent');
    const fs = await fsOf(s.p);
    const sent = Object.entries(fs).filter(([k]) => k.startsWith(`classes/${c}/announcements/`));
    assert.equal(sent.length, before + 1, 'one announcement was made');
    const [annKey, ann] = sent.find(([, v]) => v.deck === 'i_' + item);
    assert.deepEqual([...ann.to].sort(), ['Ana', 'Ken', 'Sara', 'Tom'].map(idOf).sort(), 'only the four who haven’t started');
    assert.ok(!ann.to.includes(idOf('Leo')) && !ann.to.includes(idOf('Mia')), 'no one who has started');
    assert.equal(ann.text, 'Your flashcards “Hotel words” are waiting. Open them from your class page and practise for a few minutes.');
    // Announcements reach learners a minute after they are sent (clocks differ): a minute later, Tom
    // has it on his class page and Mia, who has started, has nothing.
    await s.p.evaluate(async ({ annKey }) => {
      const { doc, updateDoc } = await import('/test/mock/firestore.ts');
      await updateDoc(doc({}, annKey), { sendAt: Date.now() - 120_000 });
    }, { annKey });
    const tom = await as(s, 'Tom', '/');
    try {
      await tom.locator('.news', { hasText: 'Your flashcards “Hotel words” are waiting' }).waitFor();
      await shot(tom, '3.05-reminder-as-a-learner');
      await phoneShot(tom, '3.05-reminder-as-a-learner-phone');
    } finally { await tom.close(); }
    const mia = await as(s, 'Mia', '/');
    try {
      await mia.locator('main, .shell').first().waitFor();
      await mia.waitForTimeout(800);
      assert.equal(await mia.getByText('Your flashcards “Hotel words” are waiting').count(), 0, 'a learner who has started gets no reminder');
    } finally { await mia.close(); }
    // When the teacher comes back, the page says a reminder was sent.
    await teacherPage(s, item);
    await s.p.locator('.remind .hint', { hasText: /^Last reminder: / }).waitFor();
    // Hidden cards can't be opened, so no reminder goes out for them.
    await s.p.evaluate(async ({ c, item }) => { const { updateItem } = await import('/src/lib/classes.ts'); await updateItem(c, item, { hidden: true }); }, { c, item });
    await s.p.locator('.remind-b[data-tip="Learners can’t see these cards. Show them first, then send a reminder."]').waitFor();
    assert.ok(await remind.isDisabled());
  },

  async '6 The hardest phrases count learners, and chosen phrases become a quiz or a pair task saved as a new lesson draft'(s) {
    const set = await seedSet(s.p, 'Reuse set', TRAVEL);
    const item = await giveSet(s, set, 'Trip words', { ways: ['learn', 'write'], who: 'individual', ask: 'back' });
    const c = s.demo.classId, key = 'i_' + item;
    // Sara misses “itinerary” six times. Mia and Leo miss it once each, and Mia misses “customs”.
    await saveRecord(s.p, c, key, 'Sara', [...Array(6).fill(['c0', 'written', 'none', 'wrong']), ['c1', 'written', 'none', 'wrong'], ['c2', 'written', 'none', 'right']]);
    await saveRecord(s.p, c, key, 'Mia', [['c0', 'written', 'none', 'wrong'], ['c2', 'written', 'none', 'wrong'], ['c1', 'written', 'none', 'right'], ['c3', 'written', 'none', 'wrong']]);
    await saveRecord(s.p, c, key, 'Leo', [['c0', 'written', 'none', 'wrong'], ['c0', 'written', 'answer', 'right'], ['c1', 'written', 'none', 'right'], ['c2', 'written', 'none', 'right'], ['c3', 'written', 'none', 'right']]);
    await teacherPage(s, item);
    await s.p.getByRole('tab', { name: 'Words', exact: true }).click();
    const hard = s.p.getByRole('button', { name: 'Make a task from the 4 hardest words', exact: true });
    await hard.waitFor();
    // Learners who missed / learners who tried. Sara's six wrong answers are one learner.
    assert.deepEqual(await s.p.locator('.deck-words tbody tr').evaluateAll((l) => l.slice(0, 4).map((x) => `${x.querySelector('.deck-word-f').textContent} ${x.querySelector('.deck-missed').textContent}`)), ['itinerary 3 of 3', 'delay 1 of 2', 'boarding pass 1 of 3', 'customs 1 of 3'], 'the hardest words come first');
    await shot(s.p, '3.05-hardest-phrases-as-learners');
    // The class's items themselves, not what is kept under them (a lesson's tasks, private content).
    const itemsOf = (fs) => Object.keys(fs).filter((k) => k.startsWith(`classes/${c}/items/`) && !k.slice(`classes/${c}/items/`.length).includes('/'));
    const before = await fsOf(s.p);
    // One action: the hardest words as a quick quiz, shown before anything is saved.
    await hard.click();
    const dlg = s.p.getByRole('dialog', { name: 'Make a task from these phrases' });
    await dlg.waitFor();
    assert.equal(clean(await dlg.locator('.deck-reuse-list legend').innerText()), 'Phrases 4 of 6 chosen');
    assert.equal(await dlg.locator('.deck-reuse-task h3').innerText(), 'Quick quiz: Trip words');
    const preview = clean(await dlg.locator('.deck-reuse-task').innerText());
    for (const [w, m] of TRAVEL.slice(0, 4)) assert.ok(preview.includes(m) && preview.includes(w), `the quiz asks about “${w}”`);
    assert.ok(!preview.includes('luggage') && !preview.includes('aisle seat'), 'the quiz holds no phrase that was not chosen');
    await accessible(s.p, 'A quick quiz from the hardest phrases', '.wn-back');
    await shot(s.p, '3.05-quick-quiz-preview');
    await phoneShot(s.p, '3.05-quick-quiz-preview-phone');
    // Cancel leaves everything as it was.
    await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
    await dlg.waitFor({ state: 'hidden' });
    const afterCancel = await fsOf(s.p);
    assert.deepEqual(itemsOf(afterCancel), itemsOf(before), 'Cancel made no lesson');
    assert.equal(JSON.stringify(Object.keys(afterCancel).filter((k) => k.includes('/tasks/')).sort()), JSON.stringify(Object.keys(before).filter((k) => k.includes('/tasks/')).sort()), 'Cancel made no task');
    // The teacher chooses the phrases: untick one, and the preview follows.
    await hard.click();
    await dlg.getByRole('checkbox', { name: /^delay/ }).uncheck();
    assert.equal(clean(await dlg.locator('.deck-reuse-list legend').innerText()), 'Phrases 3 of 6 chosen');
    assert.ok(!clean(await dlg.locator('.deck-reuse-task').innerText()).includes('when something is late'));
    // A quiz of one phrase has no choice to make: the teacher is told, and nothing can be saved.
    await dlg.getByRole('checkbox', { name: /^customs/ }).uncheck();
    await dlg.getByRole('checkbox', { name: /^boarding pass/ }).uncheck();
    await dlg.getByText('A quiz needs at least two phrases, so learners have a choice.').waitFor();
    assert.ok(await dlg.getByRole('button', { name: 'Save as a new lesson draft', exact: true }).isDisabled());
    await dlg.getByRole('checkbox', { name: /^customs/ }).check();
    await dlg.getByRole('checkbox', { name: /^boarding pass/ }).check();
    await dlg.getByRole('button', { name: 'Save as a new lesson draft', exact: true }).click();
    await s.p.getByRole('dialog', { name: 'Saved as a new lesson draft' }).waitFor();
    await shot(s.p, '3.05-quick-quiz-saved-as-a-draft');
    const after = await fsOf(s.p);
    const made = itemsOf(after).filter((k) => !itemsOf(before).includes(k));
    assert.equal(made.length, 1, 'one new lesson');
    const lesson = after[made[0]];
    assert.equal(lesson.type, 'lesson');
    assert.equal(lesson.hidden, true, 'the lesson is a draft: hidden from learners');
    assert.equal(lesson.title, 'Quick quiz: Trip words');
    const mine = Object.entries(after).filter(([k]) => k.startsWith(made[0] + '/'));
    const task = mine.find(([k]) => /\/tasks\/[^/]+$/.test(k))[1];
    const options = new Set();
    const walk = (n) => { if (n?.type === 'choice') n.attrs.options.forEach((o) => options.add(o)); n?.content?.forEach(walk); };
    walk(task.content);
    assert.deepEqual([...options].sort(), ['boarding pass', 'customs', 'itinerary'], 'the draft holds exactly the chosen phrases');
    // No learner's name and no score is anywhere in what was saved.
    const saved = JSON.stringify([lesson, ...mine.map(([, v]) => v)]);
    const names = Object.entries(after).filter(([k]) => k.startsWith(`classes/${c}/learners/`)).flatMap(([, v]) => String(v.displayName).split(' '));
    for (const n of names) assert.ok(!saved.includes(n), `the draft names ${n}`);
    assert.ok(!/missed|\d+ of \d+|%/.test(saved), 'the draft holds no results');
    // The flashcards and the learners' records are as they were.
    assert.equal(JSON.stringify(after[`classes/${c}/items/${item}`]), JSON.stringify(before[`classes/${c}/items/${item}`]));
    // The draft opens in the lesson editor, where the teacher can use it or edit it.
    await s.p.getByRole('link', { name: 'Open the draft', exact: true }).click();
    await s.p.waitForURL(new RegExp(`/class/${c}/lesson/${made[0].split('/').pop()}$`));
    await s.p.locator('.task-editor .ProseMirror').first().waitFor({ timeout: 30000 });
    await s.p.locator('.frame-veil').waitFor({ state: 'hidden' }).catch(() => {});
    await s.p.getByText('a plan of a journey').first().waitFor();
    await shot(s.p, '3.05-quick-quiz-draft-in-the-editor');
    // From Words, the teacher ticks any phrases and makes a pair task with exactly those.
    await teacherPage(s, item);
    await s.p.getByRole('tab', { name: 'Words', exact: true }).click();
    await s.p.getByRole('checkbox', { name: 'Choose “aisle seat”', exact: true }).check();
    await s.p.getByRole('checkbox', { name: 'Choose “luggage”', exact: true }).check();
    await s.p.getByRole('checkbox', { name: 'Choose “itinerary”', exact: true }).check();
    await shot(s.p, '3.05-words-ticked-for-a-task', true);
    await s.p.getByRole('button', { name: 'Make a task from these 3 words', exact: true }).click();
    await dlg.getByRole('radio', { name: 'Pair task', exact: true }).click();
    await dlg.locator('.deck-reuse-task').getByText('Learner A').first().waitFor();
    assert.equal(await dlg.locator('.deck-reuse-task h3').innerText(), 'Pair task: Trip words');
    await accessible(s.p, 'A pair task from chosen phrases', '.wn-back');
    await shot(s.p, '3.05-pair-task-preview');
    const before2 = await fsOf(s.p);
    await dlg.getByRole('button', { name: 'Save as a new lesson draft', exact: true }).click();
    await s.p.getByRole('dialog', { name: 'Saved as a new lesson draft' }).waitFor();
    const after2 = await fsOf(s.p);
    const made2 = itemsOf(after2).filter((k) => !itemsOf(before2).includes(k));
    assert.equal(made2.length, 1);
    assert.equal(after2[made2[0]].hidden, true);
    // In a class, the cards of an activity are kept in its private content, with the key.
    const all2 = JSON.stringify(Object.entries(after2).filter(([k]) => k.startsWith(made2[0] + '/')).map(([, v]) => v));
    for (const w of ['itinerary', 'aisle seat', 'luggage']) assert.ok(all2.includes(w), `the pair task has “${w}”`);
    for (const w of ['boarding pass', 'customs', 'delay']) assert.ok(!all2.includes(w), `the pair task has no “${w}”`);
    for (const n of names) assert.ok(!all2.includes(n), `the pair task names ${n}`);
    await s.p.getByRole('button', { name: 'Close', exact: true }).click();
  },
  async '7 Add to the task has Flashcards with its ways, and Match pairs are saved as game answers'(s) {
    const set = await seedSet(s.p, 'Inline words', TRAVEL);
    await s.p.goto(`${base}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
    const editor = s.p.locator('.task-editor .ProseMirror').first();
    await editor.waitFor({ timeout: 60000 });
    await s.p.locator('.frame-veil').waitFor({ state: 'hidden' }).catch(() => {});
    await editor.click();
    await editor.press(await s.p.evaluate(() => navigator.platform.startsWith('Mac') ? 'Meta+ArrowDown' : 'Control+End'));
    await s.p.locator('.lesson-tools-row .tb-add').first().click();
    // The Add window (SOW-016): Flashcards is one card in Words and pronunciation. Its ways are
    // ways to start it (Start as in its bar), so only the race is a kind of its own.
    const add = s.p.getByRole('dialog', { name: 'Add to task', exact: true });
    await add.getByRole('tab', { name: 'Words and pronunciation', exact: true }).click();
    await add.getByRole('button', { name: 'Flashcards: choose from 2 kinds', exact: true }).click();
    const titles = await add.locator('.gallery-card').evaluateAll((cards) => cards.map((c) => c.getAttribute('aria-label')));
    assert.deepEqual(titles, ['Add flashcards · choose a set', 'Add flashcards · flashcards race']);
    await shot(s.p, '3.03-flashcards-group-in-add-to-the-task');
    // Search still finds each way by its name.
    await add.getByRole('searchbox', { name: 'Search items to add' }).fill('flashcards match');
    await add.getByRole('option', { name: 'Add flashcards · match', exact: true }).click();
    const node = s.p.locator('.deck-node').last();
    await node.evaluate((x) => x.scrollIntoView({ block: 'center' }));
    // One click selects it. With no set yet it has no settings: its small bar carries its name.
    await node.click({ position: { x: 4, y: 4 } });
    await s.p.getByRole('toolbar', { name: 'Match the cards: quick choices', exact: true }).waitFor();
    await node.locator('.deck-pick-b', { hasText: 'Inline words' }).click();
    // With a set, the element shows what learners get and its setup is in the edit window.
    await elementSettings(s.p);
    await s.p.locator('.el-win .deck-head', { hasText: '6 cards' }).waitFor();
    assert.equal(await node.locator('.deck-setup').count(), 0, 'the element keeps its learner look while it is chosen');
    const attrs = await editor.evaluate((el) => el.editor.getJSON().content.filter((n) => n.type === 'flashDeck').pop()?.attrs);
    assert.deepEqual(attrs.use.ways, ['match'], 'the element starts with Match only');
    assert.equal(attrs.use.who, 'individual');
    await node.scrollIntoViewIfNeeded();
    await shot(s.p, '3.03-match-the-cards-element-in-a-lesson');
    // Take the element out again, so the demo lesson is as it was.
    await elementSettings(s.p);
    await s.p.locator('.el-tabs [role="tab"][aria-selected="true"], .el-win .el-name', { hasText: 'Match the cards' }).waitFor();
    await s.p.locator('.el-win .block-menu.is-inline').getByRole('button', { name: /^Delete/ }).click();
    // A learner in a lesson with the element goes straight into Match. Each pair is a game answer.
    const { item, key } = await lessonWith(s, set, 'Match lesson', { ways: ['match'], who: 'individual', ask: 'back' });
    const mia = await as(s, 'Mia', `/learn/${item}`, PHONE);
    try {
      await mia.getByText('Match the pairs', { exact: true }).waitFor({ timeout: 60000 }).catch(async (e) => {
        const state = await mia.evaluate(({ c, item }) => { const fs = JSON.parse(localStorage.getItem('mockfs') || '{}'); const uid = sessionStorage.getItem('mockuid'); return { url: location.pathname, uid, user: !!fs['users/' + uid], item: !!fs[`classes/${c}/items/${item}`] }; }, { c: s.demo.classId, item }).catch((x) => String(x));
        throw Error(`${e.message}\nMia’s phone: ${JSON.stringify(state)} ${(await mia.locator('body').innerText().catch(() => '')).slice(0, 200)}`);
      });
      await mia.getByRole('button', { name: 'Start', exact: true }).click();
      await mia.locator('.st-match').waitFor();
      await shot(mia, '3.03-match-element-as-a-learner-phone');
      for (const [w, m] of TRAVEL.slice(0, 2)) {
        await mia.locator('.st-tile', { hasText: new RegExp('^' + w + '$') }).first().click();
        await mia.locator('.st-tile', { hasText: new RegExp('^' + m + '$') }).first().click();
      }
      await mia.waitForTimeout(600);
    } finally { await mia.close(); }
    const rec = await recordOf(s.p, s.demo.classId, key, 'Mia');
    assert.ok(rec, 'Mia’s record is saved in the class');
    const games = Object.values(rec.cards).reduce((n, p) => n + (p.ev?.game?.r ?? 0), 0);
    assert.equal(games, 2, 'two pairs, two game answers');
    for (const p of Object.values(rec.cards)) {
      assert.ok(!p.ev?.unaided?.r && !p.ev?.assisted?.r, 'a game answer is not recall');
      assert.equal(p.box ?? 0, 0, 'a game answer moves nothing in Review');
    }
  },

  async '8 Flashcards race in Teach live: teams on the classroom screen, questions on phones, answers saved as race answers'(s) {
    const set = await seedSet(s.p, 'Race words', TRAVEL);
    const c = s.demo.classId;
    const { item, key } = await lessonWith(s, set, 'Race lesson', { ways: ['flashcards', 'match'], who: 'class', ask: 'back', race: true });
    const mia = await as(s, 'Mia', `/learn/${item}`, PHONE);
    const leo = await as(s, 'Leo', `/learn/${item}`, PHONE);
    try {
      await teach(s, item);
      // The learners are in the lesson before the teams are made.
      await s.p.waitForFunction(() => document.body.innerText.match(/(\d+) of \d+ in this lesson/)?.[1] >= 2, null, { timeout: 60000 }).catch(() => {});
      const dlg = await startRaceUi(s, 'Each learner on their phone');
      await dlg.getByText('Each learner answers. A team’s score is the percentage of its learners with the right answer.').waitFor();
      await accessible(s.p, 'Setting up a race', '.race-setup');
      await shot(s.p, '3.03-race-setup');
      await dlg.getByRole('button', { name: 'Start the race', exact: true }).click();
      const screen = s.p.locator('.race-screen');
      await screen.waitFor();
      let r = await raceNow(s.p, c);
      assert.equal(r.deckKey, key);
      assert.ok(Object.keys(r.teams).length >= 1, 'the learners in the lesson are in teams');
      assert.ok(r.qs.every((q) => !('answer' in q) && !('right' in q)), 'phones are not sent the answers');
      assert.ok(!r.right);
      // Make sure Mia and Leo are in different teams, whatever the mix.
      const learnerIds = await s.p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); return Object.fromEntries(Object.entries(fs).filter(([k, v]) => k.startsWith('users/') && v.role === 'learner').map(([, v]) => [String(v.displayName).split(' ')[0], v.learnerId])); });
      const teams = Object.entries(r.teams);
      const inTeam = (id) => teams.find(([, t]) => (t.members ?? []).includes(id));
      if (!inTeam(learnerIds.Mia) || !inTeam(learnerIds.Leo) || inTeam(learnerIds.Mia)[0] === inTeam(learnerIds.Leo)[0]) {
        await s.p.evaluate(async ({ c, a, b }) => { const { patchRace } = await import('/src/flash/raceLive.ts'); await patchRace(c, { teams: { t0: { name: 'Orange', color: '#c9772f', members: [a] }, t1: { name: 'Blue', color: '#2f5fa8', members: [b] } } }); }, { c, a: learnerIds.Mia, b: learnerIds.Leo });
      }
      await mia.getByText(/^You’re in team /).waitFor({ timeout: 30000 }).catch(async (e) => {
        const seen = (await mia.locator('body').innerText().catch(() => '')).slice(0, 600);
        throw Error(`${e.message}\nMia’s phone: ${seen}\nRace: ${JSON.stringify(await raceNow(s.p, c))}\nIds: ${JSON.stringify(learnerIds)}`);
      });
      await screen.getByRole('button', { name: 'Ask the first question', exact: true }).waitFor();
      await shot(s.p, '3.03-race-teams-on-the-classroom-screen');
      await shot(mia, '3.03-race-team-on-a-phone');
      await screen.getByRole('button', { name: 'Ask the first question', exact: true }).click();
      r = await raceNow(s.p, c);
      const q = r.qs[0];
      const right = TRAVEL.find(([w]) => w === q.prompt)[1];
      const wrong = q.options.find((o) => o !== right);
      await mia.locator('.rp-big', { hasText: q.prompt }).waitFor();
      await shot(s.p, '3.03-race-question-on-the-classroom-screen');
      await accessible(mia, 'A race question on a phone', '.race-phone');
      await mia.getByRole('button', { name: new RegExp(right + '$') }).click();
      await mia.getByText('Your answer is in. Wait for the others.').waitFor();
      await shot(mia, '3.03-race-question-on-a-phone');
      await leo.getByRole('button', { name: new RegExp(wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).click();
      // Everyone in a team has answered: the answer shows by itself (or the teacher shows it).
      await s.p.waitForTimeout(800);
      if ((await raceNow(s.p, c)).phase === 'question') await screen.getByRole('button', { name: 'Show the answer', exact: true }).click();
      await screen.getByText(`The answer is “${right}”.`).waitFor();
      await mia.getByText('Right.', { exact: true }).waitFor();
      await leo.getByText(`Not this time. The answer is “${right}”.`).waitFor();
      await shot(s.p, '3.03-race-answer-and-scores');
      await shot(mia, '3.03-race-right-on-a-phone');
      // Each learner's answer is in their own record, as a race answer: nothing else moved.
      await s.p.waitForTimeout(600);
      // The stand-in for Firestore keeps the whole store in one browser entry, so two tabs saving at
      // the same moment can lose one write (the real service keeps both). A phone that opens the
      // race again saves the same answer again, once, under the same id: that is used here.
      for (const [name, pg] of [['Mia', mia], ['Leo', leo]]) {
        if (await recordOf(s.p, c, key, name)) continue;
        await pg.reload();
        await pg.locator('.rp-say').waitFor({ timeout: 60000 });
        await s.p.waitForTimeout(800);
      }
      const recM = await recordOf(s.p, c, key, 'Mia'), recL = await recordOf(s.p, c, key, 'Leo');
      assert.deepEqual(recM.cards[q.card].ev.race, { r: 1, w: 0 });
      assert.deepEqual(recL.cards[q.card].ev.race, { r: 0, w: 1 });
      for (const p of [recM.cards[q.card], recL.cards[q.card]]) {
        assert.ok(!p.ev.unaided?.r && !p.ev.assisted?.r, 'a race answer is not recall');
        assert.equal(p.box ?? 0, 0, 'a race answer moves nothing in Review');
      }
      assert.equal(recM.cards[q.card].log.at(-1).src, 'race');
      // On to the end.
      for (let n = 1; ; n++) {
        const now = await raceNow(s.p, c);
        if (now.i + 1 >= now.qs.length) { await screen.getByRole('button', { name: 'See the results', exact: true }).click(); break; }
        await screen.getByRole('button', { name: 'Next question', exact: true }).click();
        await screen.getByRole('button', { name: 'Show the answer', exact: true }).click();
        await screen.getByRole('button', { name: /^(Next question|See the results)$/ }).waitFor();
        if (n > 20) throw Error('the race never ended');
      }
      await screen.locator('.race-podium').waitFor();
      await mia.getByText(/^Your team came /).waitFor();
      await shot(s.p, '3.03-race-results');
      await shot(mia, '3.03-race-results-on-a-phone');
      await screen.getByRole('button', { name: 'Close the race', exact: true }).click();
      await screen.waitFor({ state: 'hidden' });
      assert.equal(await raceNow(s.p, c), null, 'the race is over');
      await mia.locator('.race-phone').waitFor({ state: 'hidden' });
      // The teacher's progress view of the race element has each learner's race answers, apart.
      const deck = s.p.locator('.deck-play').first();
      await deck.getByRole('tab', { name: 'Learners’ progress' }).click();
      // Each learner's row opens on their figures, with the race on a line of its own.
      for (const [name, right] of [['Mia', '1 of 1 right'], ['Leo', '0 of 1 right']]) {
        await deck.getByRole('button', { name: new RegExp('^More about ' + name) }).click();
        const line = deck.locator('.deck-facts > div', { has: s.p.locator('dt', { hasText: /^Race$/ }) });
        await line.waitFor();
        assert.equal(clean(await line.locator('dd').innerText()), right, `${name}’s race answers`);
      }
      await shot(s.p, '3.03-race-answers-in-the-teachers-progress-view');
    } finally { await mia.close(); await leo.close(); await s.p.evaluate(async (c) => { const { endRace } = await import('/src/flash/raceLive.ts'); await endRace(c); }, c); }
  },

  async '9 Race turns on one device for each team are not added to the learner signed in'(s) {
    const set = await seedSet(s.p, 'Team race words', TRAVEL);
    const c = s.demo.classId;
    const { item, key } = await lessonWith(s, set, 'Team race lesson', { ways: ['flashcards'], who: 'class', ask: 'back', race: true });
    const mia = await as(s, 'Mia', `/learn/${item}`, PHONE);
    try {
      await teach(s, item);
      const dlg = await startRaceUi(s, 'One device for each team');
      await dlg.getByText('Turns on a shared device aren’t added to any learner’s progress.', { exact: false }).waitFor();
      await dlg.getByRole('button', { name: 'Start the race', exact: true }).click();
      const screen = s.p.locator('.race-screen');
      await screen.waitFor();
      const miaId = await s.p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('mockfs'))).find((v) => v.role === 'learner' && String(v.displayName).startsWith('Mia')).learnerId);
      await s.p.evaluate(async ({ c, a }) => { const { patchRace } = await import('/src/flash/raceLive.ts'); await patchRace(c, { teams: { t0: { name: 'Orange', color: '#c9772f', members: [a] }, t1: { name: 'Blue', color: '#2f5fa8', members: ['nobody'] } } }); }, { c, a: miaId });
      await mia.getByText('Sit with your team. One of you answers for the team.').waitFor({ timeout: 30000 });
      await screen.getByRole('button', { name: 'Ask the first question', exact: true }).click();
      const r = await raceNow(s.p, c);
      const right = TRAVEL.find(([w]) => w === r.qs[0].prompt)[1];
      await mia.getByRole('button', { name: new RegExp(right + '$') }).click();
      await s.p.waitForTimeout(600);
      if ((await raceNow(s.p, c)).phase === 'question') await screen.getByRole('button', { name: 'Show the answer', exact: true }).click();
      await mia.getByText('Right.', { exact: true }).waitFor();
      await s.p.waitForTimeout(600);
      assert.equal(await recordOf(s.p, c, key, 'Mia'), undefined, 'nothing is saved to Mia for a team’s turn');
      assert.ok((await raceNow(s.p, c)).scores.t0 > 0, 'the team still scores');
      await screen.getByRole('button', { name: 'End the race', exact: true }).click();
      await s.p.getByRole('button', { name: 'End the race', exact: true }).last().click();
      await screen.waitFor({ state: 'hidden' });
    } finally { await mia.close(); await s.p.evaluate(async (c) => { const { endRace } = await import('/src/flash/raceLive.ts'); await endRace(c); }, c); }
  },

  async '10 Only learners who are in the lesson are put in teams, and one who joins later goes into a team'(s) {
    const set = await seedSet(s.p, 'Late race words', TRAVEL);
    const c = s.demo.classId;
    const { item } = await lessonWith(s, set, 'Late race lesson', { ways: ['flashcards'], who: 'class', ask: 'back', race: true });
    const mia = await as(s, 'Mia', `/learn/${item}`, PHONE);
    let leo;
    try {
      await teach(s, item);
      await s.p.waitForFunction(() => /^\s*1 of \d+/.test(document.querySelector('.session-count')?.textContent ?? ''), null, { timeout: 60000 });
      const dlg = await startRaceUi(s, 'Each learner on their phone');
      await dlg.getByRole('button', { name: 'Start the race', exact: true }).click();
      const teams = s.p.locator('.race-members');
      await teams.first().waitFor();
      assert.deepEqual((await teams.allInnerTexts()).map((t) => t.split(' ')[0]), ['Mia'], 'the rest of the class isn’t in the lesson');
      leo = await as(s, 'Leo', `/learn/${item}`, PHONE);
      await leo.getByText('You’re in team Blue.').waitFor({ timeout: 60000 });
      assert.deepEqual((await teams.allInnerTexts()).map((t) => t.split(' ')[0]), ['Mia', 'Leo']);
      await shot(s.p, 'race-learner-joined-later');
    } finally { await mia.close(); await leo?.close(); await s.p.evaluate(async (c) => { const { endRace } = await import('/src/flash/raceLive.ts'); await endRace(c); }, c); }
  },
  async '11 Sharing a set says so with its results, and the set shows its learners and where it is used'(s) {
    const set = await seedSet(s.p, 'Travel words', TRAVEL), c = s.demo.classId;
    await s.p.goto(`${base}/doc/${set}`);
    await s.p.locator('.fl-row[data-card]').first().waitFor({ timeout: 60000 });
    await s.p.getByRole('tab', { name: 'Practise', exact: true }).click();
    await s.p.locator('.dp-add').click();
    const win = s.p.getByRole('dialog', { name: 'Add to a class' }), only = async () => { const l = win.getByRole('checkbox'); await l.first().waitFor(); for (const x of await l.all()) if ((await x.getAttribute('aria-checked')) === 'true' !== /^Demo class/.test(await x.innerText())) await x.click(); };
    await only();
    await win.getByRole('button', { name: 'Add to Demo class', exact: true }).click();
    const said = s.p.getByRole('status').filter({ hasText: 'Added to Demo class.' });
    await said.waitFor();
    await said.getByRole('button', { name: 'Open', exact: true }).waitFor();
    // Without opening the set again: the class is there, then its learner, as soon as they have practised.
    const results = s.p.getByRole('link', { name: /^Demo class.*See the results/ });
    await results.waitFor({ timeout: 5000 });
    await shot(s.p, 'share-said');
    const item = (await results.getAttribute('href')).split('/').pop();
    await saveRecord(s.p, c, 'i_' + item, 'Mia', right2('c0'));
    const mia = s.p.locator('.st-who li', { hasText: 'Mia' });
    await mia.waitFor();
    assert.match(clean(await mia.innerText()), /Demo class 1 known/);
    await s.p.getByText('1 learner has practised.').waitFor();
    await accessible(s.p, 'The Practise tab of a set', '.fl-pane');
    await results.scrollIntoViewIfNeeded(); await shot(s.p, 'share-who-studies');
    // The Flashcards list says where it is used.
    await s.p.goto(`${base}/flashcards`);
    await s.p.locator('.af-row', { hasText: 'Travel words' }).filter({ hasText: 'Demo class' }).waitFor();
    await shot(s.p, 'share-used-in');
    // The link in the message opens the results.
    await s.p.goto(`${base}/doc/${set}`);
    await s.p.locator('.fl-row[data-card]').first().waitFor();
    await s.p.getByRole('menuitem', { name: 'File', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Add to a class…', exact: true }).click();
    await only();
    await win.getByRole('button', { name: 'Add to Demo class', exact: true }).click();
    await said.getByRole('button', { name: 'Open', exact: true }).click();
    await s.p.waitForURL(new RegExp(`/class/${c}/lesson/`));
    await s.p.locator('.deck-page').waitFor();
  },
  async '12 Race in class leads to the race in a lesson taught live, or says what to do first'(s) {
    const set = await seedSet(s.p, 'Travel words', TRAVEL), c = s.demo.classId;
    await giveSet(s, set, 'Travel words', { ways: ['flashcards'], who: 'individual', ask: 'back' });
    const open = async () => {
      await s.p.goto(`${base}/doc/${set}`);
      await s.p.locator('.fl-row[data-card]').first().waitFor({ timeout: 60000 });
      await s.p.getByRole('menuitem', { name: 'Practise', exact: true }).click();
      await s.p.getByRole('menuitem', { name: 'Race in class', exact: true }).click();
      return s.p.getByRole('dialog', { name: 'Race in class' });
    };
    let win = await open();
    await win.getByText('You can only race while you teach a lesson live. Add the cards to a lesson').waitFor();
    await shot(s.p, 'race-no-lesson');
    await win.getByRole('button', { name: 'Add to a lesson', exact: true }).click();
    const add = s.p.getByRole('dialog', { name: 'Add to a class' });
    // A race is in a lesson, so that is where it opens.
    assert.equal(await add.getByRole('radio', { name: 'In a lesson' }).getAttribute('aria-checked'), 'true');
    await add.getByRole('radio', { name: /^New lesson/ }).click();
    await add.getByRole('button', { name: 'Add to lesson', exact: true }).click();
    await s.p.getByRole('button', { name: 'Open the lesson', exact: true }).waitFor();
    win = await open();
    await win.getByRole('radio', { name: /^Travel words\s*Demo class/ }).waitFor();
    await accessible(s.p, 'Race in class', '[role="dialog"]');
    await shot(s.p, 'race-which-lesson');
    await win.getByRole('button', { name: 'Teach live', exact: true }).click();
    const race = s.p.getByRole('dialog', { name: 'Flashcards race' });
    await race.getByRole('button', { name: 'Start the race', exact: true }).waitFor({ timeout: 60000 });
    await shot(s.p, 'race-set-up');
    assert.equal((await fsOf(s.p))[`classes/${c}/live/state`]?.teaching, true, 'the lesson is live');
    await race.getByRole('button', { name: 'Start the race', exact: true }).click();
    await s.p.locator('.race-screen').waitFor();
    assert.equal((await raceNow(s.p, c)).phase, 'lobby');
    await s.p.evaluate(async (c) => { const { endRace } = await import('/src/flash/raceLive.ts'); await endRace(c); }, c);
  },
  async '13 Turning a card with Space leaves the cursor on neither answer, and every key still works'(s) {
    const set = await seedSet(s.p, 'Travel words', TRAVEL);
    await s.p.goto(`${base}/doc/${set}`);
    await s.p.locator('.fl-row[data-card]').first().waitFor({ timeout: 60000 });
    await s.p.locator('.fl-split').getByRole('button', { name: 'Practise', exact: true }).click();
    const at = () => s.p.evaluate(() => document.activeElement.textContent.trim().startsWith('Still learning') && document.activeElement.tagName === 'BUTTON' ? 'Still learning' : document.activeElement.tagName === 'BUTTON' ? document.activeElement.textContent.trim() : '');
    const learning = s.p.getByRole('button', { name: 'Still learning', exact: true }), left = s.p.locator('.fl-flip .fc');
    const word = () => left.locator('.fc-face.front').innerText();
    await s.p.getByRole('button', { name: 'Turn it over', exact: true }).waitFor();
    assert.equal(await at(), 'Turn it over');
    await s.p.keyboard.press('Space');
    await learning.waitFor(); await s.p.waitForTimeout(100);
    assert.equal(await at(), '', 'the cursor is on neither answer');
    await shot(s.p, 'card-turned');
    const first = await word();
    await s.p.keyboard.press('Tab');
    assert.equal(await at(), 'Still learning', 'Tab goes to the first answer');
    await s.p.keyboard.press('Tab');
    await s.p.keyboard.press('Enter');
    await s.p.getByRole('button', { name: 'Turn it over', exact: true }).waitFor();
    assert.notEqual(await word(), first, 'I know it, by keyboard, goes to the next card');
    await s.p.keyboard.press('Space'); await learning.waitFor();
    const second = await word();
    await s.p.keyboard.press('1');
    await s.p.getByRole('button', { name: 'Turn it over', exact: true }).waitFor();
    assert.notEqual(await word(), second);
    // The other way through the cards does the same.
    await s.p.keyboard.press('Escape');
    await s.p.getByRole('tab', { name: 'Practise', exact: true }).click();
    await s.p.locator('.fl-way', { hasText: 'Flashcards' }).click();
    const sort = s.p.locator('.st-sort-b.learn'), card = s.p.locator('.st-fc-card .fc'), pos = s.p.locator('.st-sort .fs-pos');
    await sort.click();
    await pos.filter({ hasText: /^2 \// }).waitFor();
    await s.p.keyboard.press('Space');
    await s.p.locator('.st-fc-card .fc.flipped').waitFor();
    assert.notEqual(await at(), 'Still learning', 'the button pressed for the last card has no cursor');
    // With the cursor on the card, Space turns it once.
    await card.focus(); await s.p.keyboard.press('Space');
    await s.p.locator('.st-fc-card .fc:not(.flipped)').waitFor({ timeout: 3000 });
    await sort.focus(); await s.p.keyboard.press('Enter');
    await pos.filter({ hasText: /^3 \// }).waitFor();
  },
  async '14 The play button for the teacher’s own recording can be seen, in light and dark'(s) {
    const set = await seedSet(s.p, 'Travel words', TRAVEL);
    await s.p.evaluate(async (set) => { const { withPlace } = await import('/src/flash/places.ts'); const { doc, getDoc, updateDoc } = await import('/test/mock/firestore.ts'); const d = doc({}, 'sharedDocs/' + set), { cfg, id } = withPlace((await getDoc(d)).data().flash, 'audio'); await updateDoc(d, { flash: cfg }); await updateDoc(doc({}, `sharedDocs/${set}/cards/c0`), { ['f.' + id]: 'data:audio/wav;base64,UklGRiQAAABXQVZF' }); }, set);
    for (const theme of ['light', 'dark']) {
      await s.p.evaluate((t) => localStorage.setItem('ll.theme', t), theme);
      await s.p.goto(`${base}/doc/${set}`);
      const row = s.p.locator('.fl-row[data-card]').first(); await row.waitFor({ timeout: 60000 }); await row.click();
      const play = s.p.locator('.fl-pane .fs-media').getByRole('button', { name: 'Listen', exact: true }); await play.waitFor();
      const seen = await play.evaluate((el) => {
        const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true });
        const lum = (col, under) => { g.fillStyle = under; g.fillRect(0, 0, 1, 1); g.fillStyle = col; g.fillRect(0, 0, 1, 1); const v = [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        let up = el.parentElement; while (up && /(, 0\)|transparent)$/.test(getComputedStyle(up).backgroundColor)) up = up.parentElement;
        const page = getComputedStyle(up ?? document.body).backgroundColor, own = getComputedStyle(el), r = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        return { dark: document.documentElement.dataset.theme, icon: r(lum(own.color, page), lum(own.backgroundColor, page)), button: r(lum(own.backgroundColor, page), lum(page, page)) };
      });
      console.log('     ' + theme, JSON.stringify(seen));
      assert.ok(seen.icon >= 3 && seen.button >= 3, `the play button in ${theme}: ${JSON.stringify(seen)}`);
      await shot(s.p, 'play-' + theme);
    }
  },
};

const server = await up();
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
const failed = [];
try {
  for (const [name, run] of Object.entries(cases)) {
    if (only && !name.toLowerCase().includes(only)) continue;
    // Each case starts from a fresh mock: the stand-in for Firestore keeps the whole store in one
    // browser entry that every tab rewrites, and it slows down as earlier cases fill it.
    const s = await teacher(browser);
    try {
      await run(s);
      if (s.errors.length) throw Error(s.errors.splice(0).join('\n'));
      console.log('ok   ' + name);
    } catch (e) {
      failed.push(name);
      console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').slice(0, 12).join('\n     '));
      await s.p.screenshot({ path: `${tmpdir()}/flash-class-fail-${name.slice(0, 2).trim()}.png` }).catch(() => {});
    } finally {
      await s.ctx.close().catch(() => {});
    }
  }
} finally {
  await browser.close();
  if (server) process.kill(-server.pid);
}
if (failed.length) { console.log(`\n${failed.length} failed`); process.exit(1); }
console.log('\nFlashcards in a class: every case passed.');
