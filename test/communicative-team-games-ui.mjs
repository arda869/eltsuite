// SOW-007, part 2 screens: back to the board, paired crossword and hangman, played by a teacher and
// two learners on phones against the Firebase stand-ins, then their papers, the Add gallery and the editor.
// Run with the test server: npx vite --config test/vite.config.ts --port 5197
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
// The Add window (SOW-016) lists search matches by the name of what they add; look-alikes are kinds of one card.
const ADD_NAME = { 'Sealed bids': 'Add sealed bids', 'Compare two accounts': 'Add cue cards · compare two accounts', 'Find your partner': 'Add find your partner', 'Crossword': 'Add crossword', 'Back to the board': 'Add taboo · back to the board', 'Paired crossword': 'Add crossword · paired', 'Hangman': 'Add hangman' };

const BASE = process.env.BASE_URL ?? 'http://localhost:5197';
const SHOTS = process.env.SHOTS_DIR ?? 'outputs/communicative';
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
// One context, so the three pages share the stand-in database; the learners use phone-sized pages.
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const t = await ctx.newPage(), a = await ctx.newPage(), b = await ctx.newPage(), errors = [];
for (const p of [t, a, b]) p.on('pageerror', e => errors.push(e.message));
for (const p of [a, b]) await p.setViewportSize({ width: 390, height: 844 });
let current = 'setup', checks = 0;
const pass = label => { assert.deepEqual(errors, []); checks++; console.log('PASS', label); };
const shot = (p, name, options = {}) => p.screenshot({ path: `${SHOTS}/${name}.png`, ...options });
// Learners use phones: nothing in an activity may reach past the edge of the screen.
async function fitsPhone(p) {
  await p.evaluate(() => Promise.all(document.getAnimations().filter(x => x.effect?.getTiming().iterations !== Infinity).map(x => x.finished.catch(() => {}))));
  // A screen that is still sliding into place can be caught part-way, so look again for a moment before failing.
  let wide = [];
  for (let tries = 0; tries < 10; tries++) {
    wide = await p.evaluate(() => [...document.querySelectorAll('.ca, .ca *')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1); }).map(x => `${x.tagName}.${String(x.className).slice(0, 40)} ${Math.round(x.getBoundingClientRect().left)}–${Math.round(x.getBoundingClientRect().right)} of ${innerWidth}, scrollX ${scrollX}`));
    if (!wide.length) break;
    await p.waitForTimeout(250);
  }
  assert.deepEqual(wide, [], 'the activity fits a 390 px phone screen');
}
// A screenshot scrolled to the part that matters. The page never moves sideways on a phone.
async function shotAt(p, name, selector) {
  await p.locator(selector).first().evaluate(x => { x.scrollIntoView({ block: 'start' }); for (let el = x; el; el = el.parentElement) el.scrollLeft = 0; window.scrollTo(0, window.scrollY); });
  await p.waitForTimeout(150); await shot(p, name);
}
async function stable(p) { await p.waitForFunction(() => ![...document.querySelectorAll('.ca button')].some(x => /…$/.test(x.textContent ?? ''))); await p.waitForTimeout(200); }
const text = p => p.locator('.ca').first().innerText();

// Task titles a teacher might write. Each is unique, so its button in the task list can be found by name.
const TITLES = { board: 'Around town', crossword: 'Getting around', 'hangman class': 'Hangman with the class', 'hangman group': 'Hangman in groups', 'hangman alone': 'Hangman on your own' };

try {
  await t.goto(BASE + '/dev.html?seed&as=teacher');
  await t.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await t.waitForLoadState('networkidle');
  const d = await t.evaluate(async titles => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts'), { pairFixture } = await import('/test/communicative-pair-fixtures.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const roster = Object.entries(store).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`));
    for (const [k] of roster.slice(2)) await fs.deleteDoc(fs.doc({}, k));
    const learnerId = name => roster.slice(0, 2).find(([, v]) => String(v.displayName).startsWith(name))[0].split('/').pop();
    d.mia = learnerId('Mia'); d.leo = learnerId('Leo');
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/teams-ui`), { name: 'Teams', groups: [{ id: 'red', name: 'Red team', members: [d.mia] }, { id: 'blue', name: 'Blue team', members: [d.leo] }] });
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/pairs-ui`), { name: 'Pairs', groups: [{ id: 'pair1', name: 'Pair 1', members: [d.mia, d.leo] }] });
    // Hangman three ways: the whole class, a group and each learner alone.
    const tasks = [['backToBoard', 'board', { teamScoring: true }], ['pairedCrossword', 'crossword', {}], ['hangman', 'hangman class', { mode: 'class' }], ['hangman', 'hangman group', { mode: 'groups' }], ['hangman', 'hangman alone', { mode: 'individual' }]];
    for (const [n, [kind, name, settings]] of tasks.entries()) {
      const node = pairFixture(kind);
      node.attrs = { ...node.attrs, id: 'fixture-' + name.replace(' ', '-'), settings: { ...node.attrs.settings, ...settings } };
      await addTask(d.classId, d.itemId, n, 'task', { title: titles[name], instructions: 'Play with your class.', content: { type: 'doc', content: [node] } });
    }
    await addTask(d.classId, d.itemId, 10, 'task', { title: 'Add a game here', content: { type: 'doc', content: [{ type: 'paragraph' }] } });
    return d;
  }, TITLES);
  const groups = id => t.evaluate(async ({ classId, id }) => { const fs = await import('/test/mock/firestore.ts'); await fs.setDoc(fs.doc({}, `classes/${classId}/live/state`), { groupSetId: id }, { merge: true }); }, { classId: d.classId, id });
  // What the server keeps for one learner's device: their view of an activity, as stored.
  const viewOf = (name, uid) => t.evaluate(({ classId, name, uid }) => JSON.stringify(Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes(`fixture-${name}/views/`) && k.endsWith('/' + uid))?.[1] ?? null), { classId: d.classId, name, uid });
  const uids = await t.evaluate(({ classId, mia, leo }) => { const store = JSON.parse(localStorage.getItem('mockfs')); return { mia: store[`classes/${classId}/learners/${mia}`].authUid, leo: store[`classes/${classId}/learners/${leo}`].authUid }; }, d);
  await Promise.all([t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`), a.goto(`${BASE}/learn/${d.itemId}?as=Mia`), b.goto(`${BASE}/learn/${d.itemId}?as=Leo`)]);
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click();
  async function open(name, kind) {
    current = name;
    for (const p of [t, a, b]) {
      // On a phone the task list folds away once a task is open.
      const toggle = p.locator('.mobile-task-toggle[aria-expanded="false"]');
      if (await toggle.isVisible()) await toggle.click();
      await p.getByRole('button', { name: new RegExp(TITLES[name] + '(?:$|\\s)') }).first().click();
    }
    await t.locator('.ca-live-host .ca-stage-main, .ca-live-host .ca-inline').first().waitFor({timeout:60000});
    await a.locator('.ca-kind-' + kind).waitFor(); await b.locator('.ca-kind-' + kind).waitFor();
  }
  const page = { Mia: a, Leo: b }, other = { Mia: 'Leo', Leo: 'Mia' }, uid = { Mia: uids.mia, Leo: uids.leo };

  // 4.12 Back to the board: the guesser's phone never has the word; the teacher scores, skips and changes the guesser.
  await groups('teams-ui');
  await open('board', 'backToBoard');
  const words = ['umbrella', 'library', 'pharmacy', 'bakery'];
  const guesserNow = async () => (await t.locator('.ca-tg-guesser .sel-v').innerText()).split(' ')[0];
  // The guesser's screen and the view the server keeps for it hold none of the words; everyone else has only the word on the board.
  async function boardPrivacy(word) {
    const g = await guesserNow(), e = other[g];
    await page[g].getByText('You’re guessing', { exact: true }).first().waitFor();
    await page[e].locator('.ca-tg-explain').getByText(word, { exact: true }).waitFor();
    const seen = await page[g].locator('body').innerText(), kept = await viewOf('board', uid[g]), theirs = await viewOf('board', uid[e]);
    for (const w of words) {
      assert.doesNotMatch(seen, new RegExp(w, 'i'), `${g} is guessing and must not see “${w}”`);
      assert.doesNotMatch(kept, new RegExp(w, 'i'), `the guesser’s device never receives “${w}”`);
      if (w !== word) assert.doesNotMatch(theirs, new RegExp(w, 'i'), `${e} gets only the word on the board, not “${w}”`);
    }
    return g;
  }
  // Until the teacher shows it, the word is on no screen: not the board, not a phone, not a view the server keeps.
  async function boardCovered(nth, next) {
    await t.locator('.ca-tg-board.covered').getByText('The word is covered', { exact: true }).waitFor();
    const g = await guesserNow(), e = other[g];
    await page[g].getByText(`You’re guessing ${nth}`, { exact: true }).waitFor();
    await page[e].getByText('Waiting for the next word', { exact: true }).waitFor();
    assert.doesNotMatch(await t.locator('.ca-kind-backToBoard').innerText(), new RegExp(next, 'i'), `“${next}” stays off the board until the teacher shows it`);
    for (const who of [g, e]) {
      const seen = await page[who].locator('body').innerText(), kept = await viewOf('board', uid[who]);
      for (const w of words) { assert.doesNotMatch(seen, new RegExp(w, 'i'), `${who} can’t see “${w}” while the word is covered`); assert.doesNotMatch(kept, new RegExp(w, 'i'), `${who}’s device has no “${w}” while the word is covered`); }
    }
    return g;
  }
  const showWord = async word => { await t.getByRole('button', { name: 'Show the word', exact: true }).click(); await stable(t); await t.locator('.ca-tg-board').getByText(word, { exact: true }).waitFor(); };
  const first = await boardCovered('first', 'umbrella');
  for (const p of [a, b]) await fitsPhone(p);
  await shotAt(t, '4.12-back-to-the-board-teacher-covered', '.ca-kind-backToBoard');
  await shotAt(page[other[first]], '4.12-back-to-the-board-waiting-phone', '.ca-kind-backToBoard');
  assert.equal(await t.getByRole('button', { name: /got it$/ }).count(), 0, 'there is nothing to score until the word is showing');
  await showWord('umbrella');
  assert.equal(await boardPrivacy('umbrella'), first);
  for (const p of [a, b]) await fitsPhone(p);
  await shotAt(page[first], '4.12-back-to-the-board-guesser-phone', '.ca-kind-backToBoard');
  await shotAt(page[other[first]], '4.12-back-to-the-board-explainer-phone', '.ca-kind-backToBoard');
  await shotAt(t, '4.12-back-to-the-board-teacher', '.ca-kind-backToBoard');
  // Sharing a screen with the class would put it on the guesser's phone too, so only the guesser's own screen can be shared.
  // A learner's row in the right-hand pane opens their detail, with the button that shows their screen to the class.
  const shareButton = t.getByRole('button', { name: 'Show this screen to the class', exact: true }), screenOf = async name => { const row = t.locator('.live-panel .lr-row', { hasText: name }); if (await row.getAttribute('aria-expanded') !== 'true') await row.click(); await shareButton.waitFor(); };
  await screenOf(other[first]);
  assert.ok(await shareButton.isDisabled(), 'an explainer’s screen shows the word, so it can’t be shared');
  await t.getByText('This screen shows the word, so the guesser would see it.', { exact: false }).waitFor();
  await screenOf(first);
  assert.ok(await shareButton.isEnabled(), 'the guesser’s screen has no word, so it can be shared');
  pass('4.12 the guesser’s screen never shows the word; everyone else sees it once the teacher shows it');
  assert.equal(await page[first].getByRole('button', { name: /got it|Skip|Show the word/ }).count(), 0, 'learners have no scoring buttons');
  await t.getByRole('button', { name: new RegExp(`^${first} .*got it$`) }).click(); await stable(t);
  // The turn passes on, and the next word waits until the new guesser has turned away.
  assert.equal(await boardCovered('next', 'library'), other[first], 'a word guessed passes the turn to the next learner');
  await t.locator('.ca-tg-scores').getByText('1', { exact: true }).first().waitFor();
  await showWord('library');
  assert.equal(await boardPrivacy('library'), other[first]);
  await t.getByRole('button', { name: 'Skip', exact: true }).click(); await stable(t);
  await t.locator('.ca-tg-board').getByText('pharmacy', { exact: true }).waitFor();
  assert.equal(await boardPrivacy('pharmacy'), other[first], 'a skip keeps the same guesser, so the next word shows straight away');
  // The new guesser has seen “pharmacy”, so it is skipped and the next word waits, covered.
  await t.getByRole('button', { name: 'Guesser', exact: true }).click(); await t.getByRole('listbox', { name: 'Guesser' }).getByRole('option', { name: new RegExp('^' + first) }).click(); await stable(t);
  assert.equal(await boardCovered('next', 'bakery'), first, 'the teacher changes the guesser');
  await showWord('bakery');
  assert.equal(await boardPrivacy('bakery'), first);
  await t.getByText(new RegExp(`^Guessed by ${first}`)).waitFor();
  assert.equal(await t.locator('.ca-tg-turns').getByText('Skipped', { exact: true }).count(), 2, 'the skipped word and the one the new guesser had seen');
  await shotAt(t, '4.12-back-to-the-board-teacher-scores', '.ca-kind-backToBoard');
  pass('4.12 the teacher scores, skips and changes the guesser, and a new guesser never gets a word they have seen');

  // 4.13 Paired crossword: A has the across words, B the down words, on the same grid, until the reveal.
  await groups('pairs-ui');
  await open('crossword', 'pairedCrossword');
  const roleOf = async p => (await p.locator('.ca-pair-bar b').first().innerText()).includes('learner A') ? 'a' : 'b';
  const roles = { Mia: await roleOf(a), Leo: await roleOf(b) };
  assert.notEqual(roles.Mia, roles.Leo, 'one learner has the across words and the other the down words');
  const A = roles.Mia === 'a' ? 'Mia' : 'Leo', B = other[A];
  const layout = JSON.parse(await viewOf('crossword', uid[A])).state.crossword;
  const full = await t.evaluate(async ({ classId }) => { const room = Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/activities/`) && k.includes('fixture-crossword/rooms/'))[1]; return room.config.items.map(i => ({ id: i.id, word: i.title, clue: i.clue })); }, d);
  const wordsOn = dir => layout.slots.filter(s => s.dir === dir).map(s => full.find(i => i.id === s.item));
  assert.ok(wordsOn('across').length && wordsOn('down').length, 'the grid has words across and down');
  for (const [who, mine, theirs] of [[A, 'across', 'down'], [B, 'down', 'across']]) {
    const seen = await page[who].locator('body').innerText(), kept = await viewOf('crossword', uid[who]);
    for (const w of wordsOn(mine)) { assert.match(seen, new RegExp(w.word, 'i'), `${who} sees their own ${mine} word ${w.word}`); assert.ok(seen.includes(w.clue), `${who} sees the clue for ${w.word}`); }
    for (const w of wordsOn(theirs)) {
      assert.doesNotMatch(seen, new RegExp(`\\b${w.word}\\b`, 'i'), `${who} must not see the ${theirs} word ${w.word}`);
      assert.ok(!seen.includes(w.clue) && !kept.includes(w.clue), `${who} must not get the ${theirs} clue for ${w.word}`);
      assert.ok(!kept.includes(`"${w.word}"`), `${who}’s device never receives ${w.word} before the reveal`);
    }
    assert.match(seen, new RegExp(`Ask ${other[who]}`), 'the partner’s clues say who to ask');
  }
  pass('4.13 A sees only the across words and clues, B only the down ones, on the same grid');
  // A writes in B's words as B explains them. Letters A's own words already give are locked.
  const cellsOf = s => Array.from({ length: s.len }, (_, i) => s.dir === 'across' ? `${s.row},${s.col + i}` : `${s.row + i},${s.col}`);
  async function writeIn(who, dir) {
    for (const s of layout.slots.filter(x => x.dir === dir)) {
      const letters = [...full.find(i => i.id === s.item).word.toUpperCase()];
      for (const [i, key] of cellsOf(s).entries()) { const box = page[who].locator(`.ca-tg-cw input[data-rc="${key}"]`); if (await box.count()) await box.fill(letters[i]); }
    }
    await page[who].getByText(/squares filled\.$/).waitFor();
  }
  await writeIn(A, 'down');
  for (const p of [a, b]) await fitsPhone(p);
  await shotAt(page[A], '4.13-paired-crossword-learner-a-phone', '.ca-kind-pairedCrossword');
  await shotAt(page[B], '4.13-paired-crossword-learner-b-phone', '.ca-kind-pairedCrossword');
  const before = await viewOf('crossword', uid[B]);
  assert.ok(!before.includes(`"${wordsOn('across')[0].word}"`), 'B still has no across word while A is writing');
  await page[A].getByRole('button', { name: 'We’ve finished', exact: true }).click(); await stable(page[A]);
  await t.getByText(`${wordsOn('down').length} of ${wordsOn('down').length} words right`, { exact: false }).first().waitFor();
  for (const who of [A, B]) { await screenOf(who); assert.ok(await shareButton.isDisabled(), `${who}’s half can’t be shared with the class yet`); }
  await t.getByText('This screen shows one learner’s half of the crossword. Choose Show both halves first.', { exact: true }).waitFor();
  await shotAt(t, '4.13-paired-crossword-teacher', '.ca-kind-pairedCrossword');
  await t.getByRole('button', { name: 'Show both halves', exact: true }).click(); await stable(t);
  for (const who of [A, B]) {
    await page[who].getByText('Your teacher is showing both halves', { exact: false }).waitFor();
    const seen = await page[who].locator('body').innerText();
    for (const w of full) assert.match(seen, new RegExp(w.word, 'i'), `${who} sees ${w.word} after the reveal`);
  }
  assert.ok(await shareButton.isEnabled(), 'after the reveal a screen can be shared');
  await shotAt(page[B], '4.13-paired-crossword-revealed-phone', '.ca-kind-pairedCrossword');
  pass('4.13 each half stays private until the teacher shows both halves');

  // 4.14 Hangman, whole class: the clue, letter spaces and guesses left; learners suggest and the teacher plays.
  await open('hangman class', 'hangman');
  for (const p of [a, b]) {
    await p.getByText('Clue: A place where planes land.', { exact: false }).waitFor();
    await p.getByText('6 wrong guesses left.', { exact: true }).waitFor();
    assert.equal(await p.locator('.ca-tg-letter').count(), 7, 'a space for each letter of the word');
    assert.doesNotMatch(await p.locator('body').innerText(), /airport/i, 'the word is not on a learner’s screen');
  }
  for (const who of ['Mia', 'Leo']) assert.doesNotMatch(await viewOf('hangman-class', uid[who]), /airport|ice cream|ticket/i, 'no learner’s device receives a word before it is finished');
  await a.getByRole('button', { name: 'R', exact: true }).click(); await stable(a);
  await a.getByText('You suggested R. Your teacher chooses which letter to play.', { exact: true }).waitFor();
  await b.getByRole('button', { name: 'T', exact: true }).click(); await stable(b);
  await t.getByText('Suggested: R (1), T (1).', { exact: false }).waitFor();
  assert.equal(await a.locator('.ca-tg-letter.on').count(), 0, 'a suggestion plays nothing');
  assert.doesNotMatch(await viewOf('hangman-class', uid.mia), /"T"/, 'a learner sees only their own suggestion');
  for (const p of [a, b]) await fitsPhone(p);
  await shotAt(a, '4.14-hangman-class-learner-phone', '.ca-kind-hangman');
  await shotAt(t, '4.14-hangman-class-teacher-suggestions', '.ca-kind-hangman');
  await t.getByRole('button', { name: 'R, suggested by 1', exact: true }).click(); await stable(t);
  await a.locator('.ca-tg-letter.on').nth(1).waitFor();
  assert.deepEqual(await a.locator('.ca-tg-letter').allInnerTexts(), ['', '', 'R', '', '', 'R', ''].map(x => x), 'the teacher’s letter fills its spaces');
  await t.getByRole('button', { name: 'Z', exact: true }).click(); await stable(t);
  await b.getByText('5 wrong guesses left.', { exact: true }).waitFor();
  await shotAt(t, '4.14-hangman-class-teacher', '.ca-kind-hangman');
  await shotAt(b, '4.14-hangman-class-learner-phone-playing', '.ca-kind-hangman');
  pass('4.14 whole class: learners suggest letters and the teacher chooses one to play');
  for (const l of ['A', 'I', 'P', 'O', 'T']) { await t.locator('.ca-tg-key', { hasText: new RegExp(`^${l}`) }).first().click(); await stable(t); }
  await a.getByText('Well guessed. The word is “airport”.', { exact: false }).first().waitFor();
  assert.equal(await a.getByRole('button', { name: 'Next word', exact: true }).count(), 0, 'in class mode the teacher moves on');
  await t.getByRole('button', { name: 'Next word', exact: true }).click(); await stable(t);
  await a.getByText('Clue: A cold dessert.', { exact: false }).waitFor();
  await t.getByRole('button', { name: 'Show the word', exact: true }).click(); await stable(t);
  await a.getByText('The word was “ice cream”.', { exact: false }).first().waitFor();
  await t.getByRole('button', { name: 'Next word', exact: true }).click(); await stable(t);
  await t.getByRole('button', { name: 'Skip', exact: true }).click(); await stable(t);
  await t.getByText('That was the last word.', { exact: false }).first().waitFor();
  pass('4.14 the teacher shows a word, skips one and moves on to the next');

  // In a group anyone can play a letter, and the group moves on by itself.
  await open('hangman group', 'hangman');
  await a.getByRole('button', { name: 'A', exact: true }).click(); await stable(a);
  await b.locator('.ca-tg-letter.on').first().waitFor();
  await b.getByRole('button', { name: 'Q', exact: true }).click(); await stable(b);
  await a.getByText('5 wrong guesses left.', { exact: true }).waitFor();
  for (const p of [a, b]) await fitsPhone(p);
  await shotAt(a, '4.14-hangman-group-learner-phone', '.ca-kind-hangman');
  pass('4.14 in groups learners play the letters themselves, on one shared word');

  // On their own: each learner has their own word and their own guesses.
  await open('hangman alone', 'hangman');
  for (const l of ['X', 'Z']) { await a.getByRole('button', { name: l, exact: true }).click(); await stable(a); }
  await a.getByText('4 wrong guesses left.', { exact: true }).waitFor();
  await b.getByText('6 wrong guesses left.', { exact: true }).waitFor();
  for (const l of ['A', 'I', 'R', 'P', 'O', 'T']) { await b.getByRole('button', { name: l, exact: true }).click(); await stable(b); }
  await b.getByText('Well guessed. The word is “airport”.', { exact: false }).first().waitFor();
  assert.equal(await a.locator('.ca-tg-letter.on').count(), 0, 'one learner’s letters don’t fill another learner’s word');
  await b.getByRole('button', { name: 'Next word', exact: true }).click(); await stable(b);
  await b.getByText('Clue: A cold dessert.', { exact: false }).waitFor();
  await a.getByText('Clue: A place where planes land.', { exact: false }).waitFor();
  await shotAt(a, '4.14-hangman-alone-learner-phone', '.ca-kind-hangman');
  await shotAt(t, '4.14-hangman-alone-teacher', '.ca-live-host');
  pass('4.14 on their own, each learner plays their own word');

  // Paper: a word list, separate A and B grids, and the gallows with dashes and the clue but never the word.
  current = 'print';
  const html = await t.evaluate(async () => {
    const { pairFixture } = await import('/test/communicative-pair-fixtures.ts'), { ACTIVITY_LABELS } = await import('/src/communicative/model.ts');
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const items = ['backToBoard', 'pairedCrossword', 'hangman'].map(kind => ({ kind: 'task', task: flattenTask({ title: ACTIVITY_LABELS[kind], instructions: 'Play with your class.', print: { place: 'sheet' }, content: { type: 'doc', content: [pairFixture(kind)] } }) }));
    return worksheetHtml('Games for pairs, groups and teams', items, { media: {}, header: true, key: false, notes: true, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Synthetic test class', level: 'B1' });
  });
  const out = await ctx.newPage(); out.on('pageerror', e => errors.push(e.message));
  await out.setViewportSize({ width: 900, height: 1200 });
  await out.setContent(html, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, { timeout: 30000 });
  const paper = await out.evaluate(() => {
    const sheet = role => [...document.querySelectorAll('.page .ws-half')].find(p => p.querySelector('.pa-tg-grid') && p.querySelector('.ws-who b')?.textContent === 'Learner ' + role);
    const letters = p => [...p.querySelectorAll('.pa-tg-grid b')].map(x => x.textContent).join('');
    const A = sheet('A'), B = sheet('B'), hang = [...document.querySelectorAll('.page')].filter(p => p.querySelector('.pa-tg-hang'));
    return {
      separate: !!A && !!B && A !== B, aText: A?.innerText ?? '', bText: B?.innerText ?? '', aLetters: A ? letters(A) : '', bLetters: B ? letters(B) : '',
      sameGrid: !!A && !!B && A.querySelectorAll('.pa-tg-grid .on').length === B.querySelectorAll('.pa-tg-grid .on').length,
      hang: hang.map(p => p.innerText).join('\n'), gallows: document.querySelectorAll('.pa-tg-hang .pa-tg-gallows').length, dashes: document.querySelector('.pa-tg-hang')?.querySelectorAll('.pa-tg-dashes .dash').length,
      list: [...document.querySelectorAll('.page')].find(p => p.querySelector('.pa-tg-words'))?.innerText ?? '',
      onlyTeacher: [...document.querySelectorAll('.page')].filter(p => p.querySelector('.pa-tg-words')).every(p => p.classList.contains('key-page')),
      overflow: [...document.querySelectorAll('.page [data-cut], .page .pa-activity')].filter(x => { const r = x.getBoundingClientRect(), p = x.closest('.page').getBoundingClientRect(); return r.bottom > p.bottom + 1 || r.right > p.right + 1; }).length,
    };
  });
  assert.ok(paper.separate, 'learner A and learner B each have their own half to cut apart');
  assert.ok(paper.sameGrid, 'both sheets have the same grid');
  const whole = w => new RegExp(`\\b${w.word}\\b`, 'i');
  for (const w of wordsOn('across')) { assert.match(paper.aText, whole(w)); assert.doesNotMatch(paper.bText, whole(w), `B’s sheet must not give ${w.word}`); }
  for (const w of wordsOn('down')) { assert.match(paper.bText, whole(w)); assert.doesNotMatch(paper.aText, whole(w), `A’s sheet must not give ${w.word}`); }
  assert.ok(paper.aLetters.length > 0 && paper.bLetters.length > 0 && paper.aLetters !== paper.bLetters, 'each grid has its own half written in');
  assert.equal(paper.gallows, 3); assert.equal(paper.dashes, 7);
  assert.match(paper.hang, /A place where planes land\./); assert.doesNotMatch(paper.hang, /airport|ice cream|ticket/i, 'a hangman word never prints');
  for (const w of words) assert.match(paper.list, new RegExp(w));
  assert.ok(paper.onlyTeacher, 'the words to explain are only on the teacher’s pages');
  assert.equal(paper.overflow, 0);
  await out.locator('.page:has(.pa-tg-words)').first().screenshot({ path: `${SHOTS}/4.12-back-to-the-board-print.png` });
  await out.locator('.page:has(.pa-tg-grid)').first().screenshot({ path: `${SHOTS}/4.13-paired-crossword-print.png` });
  await out.locator('.page:has(.pa-tg-hang)').first().screenshot({ path: `${SHOTS}/4.14-hangman-print.png` });
  // With the answer key, the teacher gets the hangman words and both crossword halves there, and only there.
  const keyed = await t.evaluate(async () => {
    const { pairFixture } = await import('/test/communicative-pair-fixtures.ts'), { ACTIVITY_LABELS } = await import('/src/communicative/model.ts');
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const items = ['backToBoard', 'pairedCrossword', 'hangman'].map(kind => ({ kind: 'task', task: flattenTask({ title: ACTIVITY_LABELS[kind], instructions: 'Play with your class.', print: { place: 'sheet' }, content: { type: 'doc', content: [pairFixture(kind)] } }) }));
    return worksheetHtml('Games for pairs, groups and teams', items, { media: {}, header: true, key: true, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Synthetic test class', level: 'B1' });
  });
  await out.setContent(keyed, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, { timeout: 30000 });
  const key = await out.evaluate(() => ({
    key: [...document.querySelectorAll('.unit.key')].map(x => x.innerText).join('\n'),
    hang: [...document.querySelectorAll('.page')].filter(p => p.querySelector('.pa-tg-hang')).map(p => p.innerText).join('\n'),
  }));
  assert.match(key.key, /Words\s*1 airport, 2 ice cream, 3 ticket/, 'the hangman words are in the answer key');
  for (const w of wordsOn('across')) assert.match(key.key, new RegExp(`Across \\(A\\)[^\\n]*\\b${w.word}\\b`, 'i'));
  for (const w of wordsOn('down')) assert.match(key.key, new RegExp(`Down \\(B\\)[^\\n]*\\b${w.word}\\b`, 'i'));
  assert.doesNotMatch(key.hang, /airport|ice cream|ticket/i, 'the hangman sheet still never shows a word');
  await out.locator('.page:has(.unit.key)').first().screenshot({ path: `${SHOTS}/4.14-hangman-answer-key.png` });
  await out.close();
  pass('the word list, separate A and B grids and the hangman sheet print in the house style, with the words in the answer key');

  // Editor: the Add gallery offers all three, and each one opens ready to fill in.
  current = 'editor';
  await t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  // The class is still being taught, so the lesson opens on the teaching screen: Edit is on the task.
  await t.getByRole('button', { name: 'Edit the lesson' }).first().click();
  await t.getByRole('button', { name: 'Add a game here', exact: false }).first().click();
  await t.locator('.task-editor').first().waitFor(); await t.waitForLoadState('networkidle');
  await t.locator('.task-editor .ProseMirror').first().focus();
  const trigger = t.locator('.lesson-tools-row .tb-add').first(), dialog = t.getByRole('dialog', { name: 'Add to task' });
  // 4.13 The Crossword element has the paired option: it adds a Paired crossword with the same words and clues.
  await trigger.click(); await dialog.waitFor();
  await dialog.getByRole('searchbox', { name: 'Search items to add' }).fill('Crossword');
  await dialog.getByRole('option', { name: ADD_NAME.Crossword, exact: true }).click();
  const puzzle = t.locator('.task-editor .ar-rest').last(); await puzzle.waitFor();
  const typed = [['airport', 'A place where planes land.'], ['train', 'It runs on rails.'], ['port', 'Ships stop here.']];
  // Its words and clues, and the paired crossword made from them, are in the pane at the right.
  const pane = t.locator('.el-win'); await t.locator('.el-tabs [role="tab"][aria-selected="true"]').getByText('Crossword', { exact: true }).waitFor();
  for (const [n, [word, clue]] of typed.entries()) { await pane.getByLabel('Word', { exact: true }).nth(n).fill(word); await pane.getByLabel('Clue', { exact: true }).nth(n).fill(clue); }
  await pane.getByRole('button', { name: 'Make a paired crossword', exact: true }).click();
  await t.locator('.ca-editor-node').last().waitFor();
  const made = await t.evaluate(async () => { const doc = document.querySelector('.task-editor .ProseMirror').editor.getJSON(); const node = doc.content.find(n => n.type === 'communicativeActivity'); const { wayOf } = await import('/src/communicative/way.ts'); return node && { kind: node.attrs.kind, mode: node.attrs.settings.mode ?? null, way: wayOf(node.attrs.kind, undefined, node.attrs.settings.mode), cards: node.content.map(c => [c.attrs.title, c.attrs.clue]), after: doc.content.findIndex(n => n.type === 'communicativeActivity') > doc.content.findIndex(n => n.type === 'pq') }; });
  // A new activity saves no way of its own: it is done in pairs because that is how a paired crossword starts.
  assert.deepEqual(made, { kind: 'pairedCrossword', mode: null, way: 'groups', cards: typed, after: true }, 'the paired crossword has the crossword’s words and clues, under it');
  await puzzle.scrollIntoViewIfNeeded();
  await shot(t, '4.13-paired-crossword-from-crossword');
  await t.locator('.task-editor .ProseMirror').first().evaluate(el => el.editor.commands.focus('end'));
  await trigger.click(); await dialog.waitFor();
  for (const label of ['Back to the board', 'Paired crossword']) {
    await dialog.getByRole('searchbox', { name: 'Search items to add' }).fill(label);
    await dialog.getByRole('option', { name: ADD_NAME[label], exact: true }).waitFor();
  }
  // Hangman is no longer added: Word bridge does its job. One that a lesson already has opens as before.
  await dialog.getByRole('searchbox', { name: 'Search items to add' }).fill('Hangman');
  await dialog.getByRole('option', { name: /word bridge/i }).first().waitFor();
  assert.equal(await dialog.getByRole('option', { name: /hangman/i }).count(), 0, 'Hangman is still offered');
  await shot(t, '4.14-hangman-gallery');
  await t.keyboard.press('Escape'); if (await dialog.isVisible()) await t.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await t.locator('.task-editor .ProseMirror').first().evaluate(async (el) => { const { newCommunicativeActivity } = await import('/src/communicative/newActivity.ts'), e = el.editor; e.chain().insertContentAt(e.state.doc.content.size, [newCommunicativeActivity('hangman'), { type: 'paragraph' }]).run(); });
  const node = t.locator('.ca-editor-node').last(); await node.waitFor();
  // Its settings are in the pane at the right, once it is chosen.
  await node.locator('.ca-typing').click({ position: { x: 4, y: 4 } });
  await pane.getByLabel('Wrong guesses allowed').waitFor();
  // Who plays is the task's Interaction (Teach live), not a list in the game's editor. Hangman can be done all three ways.
  assert.equal(await node.getByRole('button', { name: 'Play with', exact: true }).count() + await pane.getByRole('button', { name: 'Play with', exact: true }).count(), 0, 'the editor still asks who plays');
  const ways = await t.evaluate(async () => (await import('/src/communicative/interactionRules.ts')).KIND_INTERACTION.hangman.allowed);
  assert.deepEqual(ways, ['own', 'groups', 'class'], 'hangman can be done on their own, in pairs or groups, and as a class');
  await node.scrollIntoViewIfNeeded();
  await shot(t, '4.14-hangman-editor');
  pass('the Add gallery offers both games and no Hangman, Crossword has its paired option, and a Hangman already in a lesson opens with its three ways to play');
  console.log(`${checks} of 10 game checks passed.`);
} catch (e) {
  await t.screenshot({ path: `${SHOTS}/failure-games-${current.replace(/\s/g, '-')}-teacher.png` }).catch(() => {});
  await a.screenshot({ path: `${SHOTS}/failure-games-${current.replace(/\s/g, '-')}-mia.png` }).catch(() => {});
  await b.screenshot({ path: `${SHOTS}/failure-games-${current.replace(/\s/g, '-')}-leo.png` }).catch(() => {});
  console.error(errors); throw e;
} finally { await browser.close(); }
