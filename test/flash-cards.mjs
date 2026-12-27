// Flashcards worth paying for on their own (SOW-003, part 2), in the running app (the mock in test/mock):
//   1 cards take the lesson's language marks, and show them in every way to study, on the classroom
//     screen and on printed cards
//   1b the marks show in Review and in Spell too
//   2 IPA first on a side is shown, never the answer to write
//   3 the teacher hides words of the example as the gap and sees what learners get before saving;
//     learners see the sentence with that gap and write the words
//   4 Spell uses a recording or the AI voice, is off with a reason when there are no words, and never marks a word nobody could hear
//   5 after a set is copied into a class, the teacher previews the exact prompt, sound and answer
// Run: node test/flash-cards.mjs              (starts Vite on FLASH_PORT, 5303 by default)
//      node test/flash-cards.mjs --only=gap   (cases whose name includes the words)
//      node test/flash-cards.mjs --shots=DIR  (also saves screenshots of each finished state in DIR)
import { HEARD } from './heard.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

const port = Number(process.env.FLASH_PORT || 5303), base = `http://127.0.0.1:${port}`;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).toLowerCase();
const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
if (shots) await mkdir(shots, { recursive: true });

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
async function teacher(browser, { viewport = { width: 1440, height: 900 } } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: shots ? 2 : 1 });
  await ctx.addInitScript(HEARD); // what is said aloud, by its words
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
const shot = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png` }); };

// A set of the teacher's own: each card is the fields it holds.
async function seedSet(p, title, cards, flash) {
  return p.evaluate(async ({ title, cards, flash }) => {
    const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    const id = 'set' + Math.random().toString(36).slice(2, 9);
    await setDoc(doc({}, 'sharedDocs/' + id), { kind: 'flash', owner: 'teacher1', ownerName: 'Arda', title, path: '', docKey: 'k' + id, members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), flash });
    for (const [i, c] of cards.entries()) await setDoc(doc({}, `sharedDocs/${id}/cards/c${i}`), { order: i, ...c });
    return id;
  }, { title, cards, flash });
}
const cardOf = (p, set, id) => p.evaluate(({ set, id }) => JSON.parse(localStorage.getItem('mockfs') || '{}')[`sharedDocs/${set}/cards/${id}`], { set, id });
async function openSet(p, id) {
  await p.goto(`${base}/doc/${id}`);
  await p.locator('.fl-row[data-card]').first().waitFor({ timeout: 30000 });
  await ways(p);
}
// The ways to practise one at a time are on the right, under Practise.
const ways = (p) => p.getByRole('tab', { name: 'Practise', exact: true }).click();
const tile = (p, name) => p.locator('.fl-way').filter({ hasText: new RegExp(`^\\s*${name}$`) });
const mode = (p, name) => p.locator(`.st-mode:has(strong:text-is("${name}"))`);
async function write(p, typed) {
  await p.getByLabel('Your answer').fill(typed);
  await p.getByRole('button', { name: 'Check', exact: true }).click();
  await p.locator('.fl-foot .fl-said').waitFor();
}
/** What it says about the answer just given: 'Right' and nothing else, when the answer is right. */
const verdict = async (p) => (await p.locator('.fl-foot .fl-said').innerText()).trim();
/** Back to the ways to practise, and into another. Learn, Write and Spell fill the window and close; the others lead back. */
async function next(p, name) {
  const full = p.locator('.fl-full').getByRole('button', { name: 'Close', exact: true });
  await (await full.count() ? full : p.getByRole('button', { name: 'All ways to study' })).click();
  await p.locator('.st-mode:visible, .fl-way:visible').first().waitFor();
  await (await mode(p, name).count() ? mode(p, name) : tile(p, name)).click();
}

const look = { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' };
// Word, meaning, example and IPA: the IPA first on the back, as in older sets.
const FIELDS = {
  fields: [{ id: 'word', name: 'Expression', type: 'text' }, { id: 'ipa', name: 'Pronunciation', type: 'ipa' }, { id: 'meaning', name: 'Meaning', type: 'text' }, { id: 'example', name: 'Example', type: 'text' }, { id: 'audio', name: 'Recording', type: 'audio' }],
  front: ['word'], back: ['ipa', 'meaning', 'example', 'audio'], look, answers: 'whole',
};
const t = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const doc = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
// “put off” with the stress on “off” and “put” linked to it; “postpone” with a weak first vowel.
const PUT_OFF = doc(t('put'), { type: 'plink', attrs: { k: 'link', s: 'under' } }, t(' '), t('off', [{ type: 'sstress', attrs: { l: 'strong', s: 'dot' } }]));
const POSTPONE = doc(t('p'), t('o', [{ type: 'speechSound', attrs: { k: 'schwa', s: 'top' } }]), t('stpone'));
const WORDS = [
  { f: { word: PUT_OFF, ipa: 'ˌpʊt ˈɒf', meaning: POSTPONE, example: 'We had to put off the trip.' } },
  { f: { word: 'look after', ipa: 'ˌlʊk ˈɑːftə', meaning: 'take care of', example: 'Can you look after my cat?' } },
  { f: { word: 'give up', ipa: 'ˌɡɪv ˈʌp', meaning: 'stop trying', example: 'Don’t give up now.' } },
  { f: { word: 'take off', ipa: 'ˌteɪk ˈɒf', meaning: 'leave the ground', example: 'The plane will take off soon.' } },
];

const cases = {
  async '1 marks show in every way to study, on the classroom screen and on printed cards'(s) {
    const id = await seedSet(s.p, 'Phrasal verbs', WORDS, FIELDS);
    await openSet(s.p, id);
    // The words list.
    await s.p.locator('.fl-row .pr-ss').first().waitFor();
    assert.ok(await s.p.locator('.fl-row .pr-sd').count(), 'the weak vowel shows in the words list');
    await shot(s.p, 'marks-set-page');
    // Flashcards: the card's face.
    await tile(s.p, 'Flashcards').click();
    await s.p.locator('.st-fc-card .fc-face.front .pr-ss').waitFor();
    assert.ok(await s.p.locator('.st-fc-card .fc-face.front .pr-pl').count(), 'linking shows on the card');
    await s.p.keyboard.press(' ');
    await s.p.locator('.st-fc-card .fc-face.back .pr-sd').waitFor();
    // Turned over, the example gives the expression back in bold: the learner has just read it.
    assert.equal(await s.p.locator('.st-fc-card .fc-face.back .st-cue.gapped').count(), 0, 'no gap on the back of a turned card');
    assert.equal((await s.p.locator('.st-fc-card .fc-face.back .st-cue b, .st-fc-card .fc-face.back .st-cue strong').first().innerText()).trim(), 'put off');
    // Marked words are the size of the card's words, not the lesson's text size.
    const size = await s.p.evaluate(() => {
      const lead = document.querySelector('.st-fc-card .fc-face.front .lead .fc-text');
      const marked = lead?.querySelector('.task-body p');
      return [lead && getComputedStyle(lead).fontSize, marked && getComputedStyle(marked).fontSize];
    });
    assert.equal(size[1], size[0], 'the marked expression keeps the card’s size');
    await shot(s.p, 'marks-flashcards');
    if (shots) { await s.p.setViewportSize({ width: 390, height: 844 }); await shot(s.p, 'marks-flashcards-phone'); await s.p.setViewportSize({ width: 1440, height: 900 }); }
    // Learn: the choices are the meanings, with their marks.
    await next(s.p, 'Learn');
    await s.p.locator('.st-opt').first().waitFor();
    for (let i = 0; i < 4 && !(await s.p.locator('.st-opt .pr-sd').count()); i++) {
      await s.p.locator('.st-opt').first().click();
      await s.p.getByRole('button', { name: 'Continue', exact: true }).click();
    }
    assert.ok(await s.p.locator('.st-opt .pr-sd').count(), 'a choice keeps its weak vowel');
    // Match: the tiles.
    await next(s.p, 'Match');
    await s.p.getByRole('button', { name: 'Start', exact: true }).click();
    await s.p.locator('.st-tile .pr-ss').waitFor();
    await s.p.locator('.st-tile .pr-sd').waitFor();
    await shot(s.p, 'marks-match');
    // Write: the prompt has the marks; the answer is the plain words.
    await next(s.p, 'Write');
    for (let i = 0; i < 4; i++) {
      const prompt = (await s.p.locator('.fl-hint-m').innerText()).trim();
      const marked = await s.p.locator('.fl-hint-m .pr-sd').count();
      const word = { postpone: 'put off', 'take care of': 'look after', 'stop trying': 'give up', 'leave the ground': 'take off' }[prompt];
      assert.ok(word, 'Write shows a meaning: ' + prompt);
      if (word === 'put off') assert.ok(marked, 'the meaning keeps its mark in the prompt');
      await write(s.p, word);
      assert.equal(await verdict(s.p), 'Right', `“${word}” is right, marks or not`);
      await s.p.getByRole('button', { name: 'Continue', exact: true }).click();
    }
    // Test: written answers.
    await next(s.p, 'Test');
    for (const k of ['True or false', 'Written', 'Matching']) await s.p.getByRole('checkbox', { name: k, exact: true }).uncheck();
    await s.p.getByRole('button', { name: 'Start the test', exact: true }).click();
    await s.p.locator('.st-tq .st-prompt-t .pr-ss').first().waitFor();
    await s.p.locator('.st-tq .st-opt .pr-sd').first().waitFor();
    await shot(s.p, 'marks-test');
    // The classroom screen: a deck the whole class answers from the board.
    const classId = s.demo.classId;
    const itemId = await s.p.evaluate(async ({ id, classId }) => {
      const { takeDeck } = await import('/src/flash/deck.ts');
      const { addItem } = await import('/src/lib/classes.ts');
      return addItem(classId, null, 'Phrasal verbs on the board', 0, 'flashcards', null, { deck: await takeDeck(id), deckUse: { ways: ['flashcards'], who: 'class', ask: 'back' } });
    }, { id, classId });
    await s.p.goto(`${base}/class/${classId}/lesson/${itemId}`);
    await s.p.locator('.deck-play .st-fc-card .pr-ss, .deck-play .st-hub').first().waitFor();
    if (await s.p.locator('.deck-play .st-hub').count()) await mode(s.p, 'Flashcards').click();
    await s.p.locator('.deck-play .st-fc-card .fc-face.front .pr-ss').waitFor();
    await shot(s.p, 'marks-classroom');
    // Printed cards: the print window draws the marks with the worksheet's own styles.
    await openSet(s.p, id);
    await s.p.getByRole('menuitem', { name: 'File', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Print', exact: true }).hover();
    const [print] = await Promise.all([s.ctx.waitForEvent('page'), s.p.getByRole('menuitem', { name: /Cut-out cards/ }).click()]);
    await print.waitForFunction(() => document.querySelectorAll('.card').length >= 4, null, { timeout: 30000 });
    await print.evaluate(() => { window.print = () => {}; });
    assert.ok(await print.locator('.card .pr-ss').count(), 'sentence stress prints');
    assert.ok(await print.locator('.card .pr-pl').count(), 'linking prints');
    assert.ok(await print.locator('.card .pr-sd').count(), 'the weak vowel prints');
    const css = await print.evaluate(() => [...document.querySelectorAll('style')].map((x) => x.textContent).join('\n'));
    assert.match(css, /\.pr-ss/, 'the marks’ print styles come with them');
    assert.ok(!(await print.locator('.card b:has-text("ˌpʊt")').count()), 'IPA is never the lead of a printed card');
    await print.setViewportSize({ width: 900, height: 1200 });
    if (shots) await print.screenshot({ path: `${shots}/marks-printed-cards.png` });
    await print.close();
    // A deck in a lesson prints as cut-out cards with the marks too (the worksheet engine).
    const html = await s.p.evaluate(async (id) => {
      const { takeDeck } = await import('/src/flash/deck.ts');
      const ws = await import('/src/lib/worksheet.ts');
      const wh = await import('/src/lib/worksheetHtml.ts');
      const deck = await takeDeck(id);
      return wh.inlineWorksheetHtml(ws.flattenTask({ title: 'Cards', content: { type: 'doc', content: [{ type: 'flashDeck', attrs: { deck } }] } }));
    }, id);
    assert.match(html, /paper-card"><strong>[^]*pr-ss/, 'the front of a lesson’s cut-out card keeps its stress');
    assert.match(html, /pr-sd/, 'the back keeps its weak vowel');
  },

  async '6 the settings fold away like a lesson’s, stay folded, and the list has equal room each side'(s) {
    const id = await seedSet(s.p, 'Folding', WORDS.slice(0, 3), FIELDS);
    await openSet(s.p, id);
    const pane = s.p.locator('.task-side'), room = () => s.p.evaluate(() => { const l = document.querySelector('.fl-rows').getBoundingClientRect(), d = document.querySelector('.pane-resizer')?.getBoundingClientRect(); return Math.abs(l.left - ((d ? d.left + d.width / 2 : innerWidth) - l.right)); });
    assert.ok(await room() <= 2, 'equal room with the settings open');
    await s.p.getByRole('button', { name: 'Hide the card settings', exact: true }).click();
    await pane.waitFor({ state: 'hidden' });
    assert.ok(await room() <= 2, 'equal room with the settings folded');
    await s.p.reload();
    await s.p.locator('.fl-row').first().waitFor();
    assert.equal(await pane.isVisible(), false, 'still folded when the set is opened again');
    await s.p.getByRole('menuitem', { name: 'View', exact: true }).click();
    await s.p.locator('.document-menu-popup').getByText('Card settings', { exact: true }).click();
    await pane.waitFor();
  },

  async '2 IPA first on the back is shown, never the answer to write'(s) {
    const id = await seedSet(s.p, 'IPA first', WORDS.slice(1), FIELDS);
    await openSet(s.p, id);
    await tile(s.p, 'Test').click();
    for (const k of ['True or false', 'Multiple choice', 'Matching']) await s.p.getByRole('checkbox', { name: k, exact: true }).uncheck();
    await s.p.getByRole('button', { name: 'Start the test', exact: true }).click();
    await s.p.locator('.st-tq').first().waitFor();
    const n = await s.p.locator('.st-tq').count();
    for (let i = 0; i < n; i++) {
      const q = s.p.locator('.st-tq').nth(i);
      const word = (await q.locator('.st-prompt-t').innerText()).trim();
      assert.ok(await q.locator('.st-ipa').count(), 'the IPA is beside the expression');
      await q.getByLabel(`Answer ${i + 1}`).fill({ 'look after': 'take care of', 'give up': 'stop trying', 'take off': 'leave the ground' }[word]);
    }
    await shot(s.p, 'p1-ipa-shown-not-asked');
    await s.p.getByRole('button', { name: 'Check my answers', exact: true }).click();
    assert.equal((await s.p.locator('.st-score-n').innerText()).trim(), '100%', 'the meanings are the answers, not the IPA');
  },

  async '3 the teacher hides words of the example and sees the gap before saving; learners write them'(s) {
    const id = await seedSet(s.p, 'Gaps', [{ f: { word: 'put off', meaning: 'postpone', example: 'We had to put off the trip.' } }], { ...FIELDS, back: ['meaning', 'example'] });
    await openSet(s.p, id);
    // The example is typed in the list; its gap is on the right, with the card.
    await s.p.locator('.fl-row[data-card] .is-example').click();
    const example = s.p.locator('.fl-row.on .is-example .ProseMirror');
    await example.waitFor();
    // Without a gap, the expression is hidden wherever it is in the example.
    await s.p.locator('.fs-gap-line', { hasText: 'We had to ________ the trip.' }).waitFor();
    // Select “had to” in the sentence and hide it instead.
    await example.evaluate((el) => {
      const node = el.querySelector('p').firstChild;
      const r = document.createRange();
      r.setStart(node, 3);
      r.setEnd(node, 9);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    });
    await s.p.getByRole('button', { name: 'Hide the selected words', exact: true }).click();
    // What learners see, before saving.
    await s.p.locator('.fs-gap-line', { hasText: 'We ________ put off the trip.' }).waitFor();
    assert.equal((await cardOf(s.p, id, 'c0')).gap, undefined, 'nothing is saved before Save the gap');
    // Change it back to the expression, typed.
    await s.p.getByLabel('Words to hide').fill('put off');
    await s.p.locator('.fs-gap-line', { hasText: 'We had to ________ the trip.' }).waitFor();
    await shot(s.p, 'p1-gap-before-saving');
    await s.p.getByRole('button', { name: 'Save the gap', exact: true }).click();
    await s.p.waitForFunction(({ id }) => JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}/cards/c0`]?.gap?.text === 'put off', { id });
    assert.deepEqual((await cardOf(s.p, id, 'c0')).gap, { field: 'example', text: 'put off', at: 10 });
    await s.p.getByText('Gap: put off', { exact: false }).waitFor();
    await shot(s.p, 'p1-gap-saved');
    // Learners: Write shows the meaning and the sentence with the gap.
    await ways(s.p);
    await tile(s.p, 'Write').click();
    // The gap is where the learner writes, in the sentence itself, with nothing of the answer around it.
    await s.p.locator('.fl-sentence input[aria-label="Your answer"]').waitFor();
    assert.equal(await s.p.locator('.fl-sentence').evaluate((el) => [...el.childNodes].map((n) => (n.nodeName === 'INPUT' ? '________' : n.textContent)).join('').trim()), 'We had to ________ the trip.');
    assert.equal((await s.p.locator('.fl-hint-m').innerText()).trim(), 'postpone');
    await shot(s.p, 'p1-gap-learner-write');
    if (shots) { await s.p.setViewportSize({ width: 390, height: 844 }); await shot(s.p, 'p1-gap-learner-write-phone'); await s.p.setViewportSize({ width: 1440, height: 900 }); }
    await write(s.p, 'put off');
    assert.equal(await verdict(s.p), 'Right');
  },

  async '4 Spell is off with a reason when there is nothing to say'(s) {
    const id = await seedSet(s.p, 'Pictures', WORDS.slice(1).map((c) => ({ f: { meaning: c.f.meaning } })), FIELDS);
    await openSet(s.p, id);
    assert.ok(await tile(s.p, 'Spell').isDisabled(), 'Spell is off with nothing to hear');
    await s.p.getByRole('note').filter({ hasText: 'Spell is off. The cards have no words to write.' }).waitFor();
    await shot(s.p, 'p1-listen-off-reason');
    if (shots) { await s.p.setViewportSize({ width: 390, height: 844 }); await s.p.getByRole('note').filter({ hasText: 'Spell is off.' }).scrollIntoViewIfNeeded(); await shot(s.p, 'p1-listen-off-reason-phone'); await s.p.setViewportSize({ width: 1440, height: 900 }); }
    // One card with a recording: Spell is on for that card.
    await s.p.evaluate(async ({ id }) => {
      const { doc, updateDoc } = await import('/test/mock/firestore.ts');
      await updateDoc(doc({}, `sharedDocs/${id}/cards/c0`), { 'f.word': 'look after', 'f.audio': 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=' });
    }, { id });
    await ways(s.p);
    await s.p.waitForFunction(() => [...document.querySelectorAll('.fl-way')].some((b) => b.textContent.trim() === 'Spell' && !b.disabled));
    // Every card, where the teacher says what learners are asked, says who reads the rest.
    await s.p.getByRole('tab', { name: 'Every card', exact: true }).click();
    await s.p.getByText('Cards without a recording are read by our AI voice.').waitFor();
    await ways(s.p);
    await tile(s.p, 'Spell').click();
    await s.p.locator('.fl-left', { hasText: '1 of 1 word' }).waitFor();
  },

  async '4c a word nobody could hear is never marked'(s) {
    await s.p.evaluate(() => localStorage.setItem('mockSpoken', 'down'));
    const id = await seedSet(s.p, 'No sound', WORDS.slice(1).map((c) => ({ f: { word: c.f.word, meaning: c.f.meaning } })), FIELDS);
    await openSet(s.p, id);
    await tile(s.p, 'Spell').click();
    await s.p.getByText('We couldn’t get the sound just now. Try again, or skip the word. A skipped word doesn’t count.').waitFor();
    await shot(s.p, 'p1-spell-no-sound');
    await s.p.locator('.fl-left', { hasText: '1 of 3 words' }).waitFor();
    await s.p.getByRole('button', { name: 'Skip the word', exact: true }).click();
    await s.p.locator('.fl-left', { hasText: '2 of 3 words' }).waitFor();
    // The sound is back: it is heard, and answered as ever.
    await s.p.getByText('We couldn’t get the sound just now. Try again, or skip the word. A skipped word doesn’t count.').waitFor();
    await s.p.evaluate(() => localStorage.removeItem('mockSpoken'));
    await s.p.getByRole('button', { name: 'Try again', exact: true }).click();
    await s.p.waitForFunction(() => window.__spoken.length > 0);
    await s.p.getByLabel('Your answer').fill(await s.p.evaluate(() => window.__spoken.at(-1)[0]));
    await s.p.getByRole('button', { name: 'Check', exact: true }).click();
    await s.p.locator('.fl-said', { hasText: 'Right' }).waitFor();
    const kept = await s.p.evaluate((id) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.includes(`${id}/study/`)).map(([, v]) => JSON.stringify(v)).join(''), id);
    assert.ok(!/"(?:wrong|incorrect)"/.test(kept.replace(/"wrong":0/g, '')), kept.slice(0, 1500));
  },

  async '1b marks show in Review and in Spell too'(s) {
    const id = await seedSet(s.p, 'Phrasal verbs', WORDS, FIELDS);
    await openSet(s.p, id);
    // Review: nothing is due in a new set, so the new cards are started. The prompt and the answer keep their marks.
    await s.p.getByRole('button', { name: 'More ways to practise', exact: true }).click();
    await s.p.getByRole('menuitem', { name: 'Review', exact: true }).click();
    await s.p.getByRole('button', { name: 'Start 4 new cards', exact: true }).click();
    let asked = 0, answered = 0;
    for (let i = 0; i < 4; i++) {
      await s.p.locator('.st-rev-card .st-prompt-t').first().waitFor();
      asked += await s.p.locator('.st-rev-card > .st-prompt .pr-ss, .st-rev-card > .st-prompt .pr-pl, .st-rev-card > .st-prompt .pr-sd, .st-rev-card > .st-prompt-l .pr-ss, .st-rev-card > .st-prompt-l .pr-sd').count();
      await s.p.getByRole('button', { name: 'Show the answer', exact: true }).click();
      await s.p.locator('.st-rev-back').waitFor();
      const marks = await s.p.locator('.st-rev-back .pr-ss, .st-rev-back .pr-pl, .st-rev-back .pr-sd').count();
      if (marks && !answered) await shot(s.p, 'marks-review');
      answered += marks;
      await s.p.keyboard.press('3');
    }
    assert.ok(asked + answered >= 2, 'the marked card keeps its marks in Review, asked and answered');
    assert.ok(answered, 'the answer side keeps its marks in Review');
    // Spell: the voice reads the expression; the hint is the meaning, with its weak vowel marked.
    await next(s.p, 'Spell');
    let hinted = 0;
    for (let i = 0; i < 4; i++) {
      await s.p.waitForFunction((n) => window.__spoken.length > n, i);
      const said = await s.p.evaluate(() => window.__spoken.at(-1)[0]);
      if (said === 'put off') {
        await s.p.locator('.fl-hint-m .pr-sd').waitFor();
        hinted++;
        await shot(s.p, 'marks-listen-and-write');
      }
      await write(s.p, said);
      assert.equal(await verdict(s.p), 'Right', `“${said}” is right: the answer is the plain words`);
      await s.p.getByRole('button', { name: 'Continue', exact: true }).click();
    }
    assert.equal(hinted, 1, 'the hint keeps its mark in Spell');
  },

  async '4b the AI voice reads every card in Spell'(s) {
    const id = await seedSet(s.p, 'A voice', WORDS.slice(1).map((c) => ({ f: { word: c.f.word, meaning: c.f.meaning } })), FIELDS);
    await openSet(s.p, id);
    await s.p.waitForFunction(() => ![...document.querySelectorAll('.fl-way')].find((b) => b.textContent.trim() === 'Spell')?.disabled);
    await tile(s.p, 'Spell').click();
    await s.p.waitForFunction(() => window.__spoken.length > 0);
    await s.p.locator('.fl-left', { hasText: '1 of 3 words' }).waitFor();
    const said = await s.p.evaluate(() => window.__spoken[0][0]);
    assert.ok(['look after', 'give up', 'take off'].includes(said), 'the voice reads the expression: ' + said);
  },

  async '5 after copying into a class, the teacher previews the exact prompt, sound and answer'(s) {
    const id = await seedSet(s.p, 'Preview', [{ f: { word: 'put off', ipa: 'ˌpʊt ˈɒf', meaning: 'postpone', example: 'We had to put off the trip.' }, gap: { field: 'example', text: 'put off', at: 10 }, alts: { word: ['postpone it'] } }], FIELDS);
    const classId = s.demo.classId;
    const itemId = await s.p.evaluate(async ({ id, classId }) => {
      const { takeDeck } = await import('/src/flash/deck.ts');
      const { addItem } = await import('/src/lib/classes.ts');
      return addItem(classId, null, 'Preview', 0, 'flashcards', null, { deck: await takeDeck(id), deckUse: { ways: ['flashcards', 'write', 'spell'], who: 'individual', ask: 'back' } });
    }, { id, classId });
    await s.p.goto(`${base}/class/${classId}/lesson/${itemId}`);
    await s.p.getByText('Our AI voice reads the cards.', { exact: false }).waitFor();
    await s.p.getByRole('button', { name: 'See each question' }).click();
    const dlg = s.p.getByRole('dialog', { name: 'What learners get' });
    await dlg.waitFor();
    const write = dlg.locator('.deck-preview-w', { has: s.p.locator('strong', { hasText: /^Write$/ }) });
    assert.match(await write.locator('dd').first().innerText(), /^postpone/, 'the prompt is the meaning');
    await write.locator('.st-cue', { hasText: 'We had to ________ the trip.' }).waitFor();
    await write.locator('dd b', { hasText: 'put off' }).waitFor();
    assert.match(await write.innerText(), /Also right: postpone it/);
    assert.ok(!(await write.locator('.st-ipa').count()), 'no IPA in the prompt that asks for the expression');
    const spell = dlg.locator('.deck-preview-w', { has: s.p.locator('strong', { hasText: /^Spell$/ }) });
    assert.match(await spell.innerText(), /Our AI voice reads “put off”/);
    const flip = dlg.locator('.deck-preview-w', { has: s.p.locator('strong', { hasText: /^Flashcards$/ }) });
    await flip.locator('.st-ipa').waitFor();
    await shot(s.p, 'p1-preview-after-copy');
  },
};

const vite = await up();
const browser = await chromium.launch();
let failed = 0;
try {
  for (const [name, run] of Object.entries(cases)) {
    if (only && !name.toLowerCase().includes(only)) continue;
    const s = await teacher(browser);
    try {
      await run(s);
      if (s.errors.length) throw Error(s.errors.join('\n'));
      console.log('ok  ', name);
    } catch (e) {
      failed++;
      console.log('FAIL', name, '\n   ', String(e.stack || e).split('\n').slice(0, 6).join('\n    '));
      await s.p.screenshot({ path: `${tmpdir()}/flash-cards-fail-${name.slice(0, 2).trim()}.png` }).catch(() => {});
    } finally {
      await s.ctx.close();
    }
  }
} finally {
  await browser.close();
  if (vite) process.kill(-vite.pid);
}
console.log(failed ? `\nFlashcards: ${failed} failed.` : '\nFlashcards: every case passed.');
process.exit(failed ? 1 : 0);
