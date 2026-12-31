// Flashcards a teacher can trust. The flashcard research of 13 December 2026 found six ways a score
// could say more than the learner did; each is reproduced here in the running app (the mock in
// test/mock), so it can never come back:
//   1 a skipped true or false item earned a point
//   2 a phrase such as “now or never” was split into alternatives, so “now” passed
//   3 a near miss of a different word (dessert for desert) counted as right
//   4 a wrong answer followed by “I was right” was saved as two attempts
//   5 one “I know it” tap counted as more learning than choosing and then writing the answer
//   6 Review opened ten cards when two were due
// and that an older set's answers with parts are shown to its teacher before the new rule applies (7),
// and that practice in pairs or groups, a teacher's preview and the next learner on a shared device
// never change a learner's record (8), and that the teacher's report keeps the kinds of evidence
// apart and labels earlier progress (9), and that Review keeps to starred cards, says when each card
// comes back and brings Again back in the same review (10), and that Review can be given to individual
// learners only, and stays off where it was never turned on (11).
// Run: node test/flash-trust.mjs            (starts Vite on FLASH_PORT, 5303 by default)
//      node test/flash-trust.mjs --only=near (cases whose name includes the words)
import assert from 'node:assert/strict';
import { onDevice } from './as-learner.mjs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { learnerTab } from './learner-tab.mjs';

const port = Number(process.env.FLASH_PORT || 5303), base = `http://127.0.0.1:${port}`;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).toLowerCase();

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
async function teacher(browser, viewport = { width: 1300, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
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
  // The dev server can reload the page once just after the first seed: wait for that to settle.
  await p.waitForTimeout(3000);
  await p.waitForLoadState('load');
  await p.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 60000 });
  // Leave the page that seeds, so a later reload can't start the mock afresh under the test.
  await p.goto(`${base}/`);
  await p.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 60000 });
  // A reload that came first seeded a new class: read the class again once the seeding page is left.
  demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  return { ctx, p, errors, demo };
}

// A flashcard set owned by the teacher: cards are [front, back, alternatives?]. `flash` is the set's
// card design; leave it out for a set made before answers were whole phrases.
async function seedSet(p, title, cards, flash) {
  // The app can reload once while a slow machine opens its modules: try again once it is back.
  for (let i = 0; ; i++) {
    try { return await seedOnce(p, title, cards, flash); } catch (e) {
      if (i >= 2 || !/Execution context was destroyed|navigation/.test(String(e.message))) throw e;
      await p.waitForLoadState('load');
      await p.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 60000 });
    }
  }
}
function seedOnce(p, title, cards, flash) {
  return p.evaluate(async ({ title, cards, flash }) => {
    const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    const id = 'set' + Math.random().toString(36).slice(2, 9);
    await setDoc(doc({}, 'sharedDocs/' + id), { kind: 'flash', owner: 'teacher1', ownerName: 'Arda', title, path: '', docKey: 'k' + id, members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...(flash ? { flash } : {}) });
    for (const [i, c] of cards.entries()) await setDoc(doc({}, `sharedDocs/${id}/cards/c${i}`), { order: i, f: { word: c[0], meaning: c[1] }, ...(c[2] ? { alts: c[2] } : {}) });
    return id;
  }, { title, cards, flash });
}
// New sets keep answers whole: alternatives are listed by the teacher.
const WHOLE = { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' };

const progressOf = (p, set, uid = 'teacher1') => p.evaluate(({ set, uid }) => JSON.parse(localStorage.getItem('mockfs') || '{}')[`sharedDocs/${set}/study/${uid}`]?.cards ?? {}, { set, uid });
async function openSet(s, id) {
  await s.p.goto(`${base}/doc/${id}`);
  await s.p.locator('.fl-row[data-card]').first().waitFor({ timeout: 30000 });
  await s.p.getByRole('tab', { name: 'Practise', exact: true }).click();
}
async function tile(s, name) {
  await s.p.locator('.fl-way').filter({ hasText: new RegExp(`^\\s*${name}$`) }).click();
}
// Write: the meaning is shown and the word is written.
async function write(s, typed) {
  await s.p.getByLabel('Your answer').fill(typed);
  await s.p.getByRole('button', { name: 'Check', exact: true }).click();
  await said(s.p).waitFor();
}
// What the learner is told about an answer: “Right”, or not, with the answer.
const said = (p) => p.locator('.fl-said');
const verdict = async (p) => (await said(p).innerText()).replace(/\s+/g, ' ').trim();
// The word or meaning being asked about, in a question to write and one to choose.
const asked = async (p) => (await p.locator('.fl-hint-m, .fl-ask').first().innerText()).trim();
// The set's own page counts the cards the learner knows.
const counts = (p) => p.getByText(/\d+ known, \d+ still learning, \d+ not started/).first();

const cases = {
  async '1 A skipped true or false item earns no point and no move up in review'(s) {
    const id = await seedSet(s.p, 'Travel', [['take off', 'leave the ground'], ['look after', 'take care of'], ['put off', 'move to a later time'], ['give up', 'stop trying']], WHOLE);
    await openSet(s, id);
    await tile(s, 'Test');
    for (const k of ['Multiple choice', 'Written', 'Matching']) await s.p.getByRole('checkbox', { name: k, exact: true }).uncheck();
    // Every statement shown is false (another card's meaning), as Math.random never falls under a half.
    await s.p.evaluate(() => { Math.random = () => 0.9; });
    await s.p.getByRole('button', { name: 'Start the test', exact: true }).click();
    await s.p.locator('.st-tq').first().waitFor();
    assert.equal(await s.p.locator('.st-tq').count(), 4, 'four true or false questions');
    await s.p.getByRole('button', { name: 'Check my answers', exact: true }).click();
    const score = (await s.p.locator('.st-score-n').innerText()).trim();
    assert.equal(score, '0%', 'four blank answers must score nothing, got ' + score);
    const cards = await progressOf(s.p, id);
    for (const [cid, p] of Object.entries(cards)) assert.equal(p.box ?? 0, 0, `card ${cid} moved up in review after a blank answer`);
  },

  async '2 “now or never” is one answer, and teacher-approved alternatives count'(s) {
    const id = await seedSet(s.p, 'Phrases', [['now or never', 'the last chance to do something']], WHOLE);
    await openSet(s, id);
    await tile(s, 'Write');
    await write(s, 'now');
    assert.equal(await verdict(s.p), 'Not quite. The answer is now or never.', '“now” is not “now or never”, and the whole answer is shown');
    assert.equal((await progressOf(s.p, id)).c0?.right ?? 0, 0, '“now” earned a point for “now or never”');
    const id2 = await seedSet(s.p, 'Spelling', [['colour', 'what you see in a rainbow', { word: ['color'] }]], WHOLE);
    await openSet(s, id2);
    await tile(s, 'Write');
    await write(s, 'color');
    assert.equal(await verdict(s.p), 'Right', 'the alternative the teacher listed is right');
    assert.equal((await progressOf(s.p, id2)).c0?.right, 1);
  },

  async '3 A near miss of a different word gets no credit as recall'(s) {
    const id = await seedSet(s.p, 'Places', [['desert', 'a hot, dry place with a lot of sand']], WHOLE);
    await openSet(s, id);
    await tile(s, 'Write');
    await write(s, 'dessert');
    assert.match(await verdict(s.p), /^Nearly\. Look at the difference\. The answer is desert\.$/);
    const c = (await progressOf(s.p, id)).c0 ?? {};
    assert.equal(c.right ?? 0, 0, '“dessert” was counted right for “desert”');
    assert.equal(c.box ?? 0, 0, '“dessert” moved “desert” up in review');
    await s.p.getByRole('button', { name: 'Continue', exact: true }).click();
    // The card is asked again, with an empty line: it is not done.
    await s.p.getByRole('button', { name: 'Check', exact: true }).waitFor({ timeout: 5000 });
    assert.equal(await s.p.getByLabel('Your answer').inputValue(), '');
  },

  async '4 “I was right” changes the one attempt it follows'(s) {
    const id = await seedSet(s.p, 'Phrases', [['look forward to', 'be pleased about something that will happen']], WHOLE);
    await openSet(s, id);
    await tile(s, 'Write');
    await write(s, 'can’t wait for');
    await s.p.getByRole('button', { name: 'I was right', exact: true }).click();
    await s.p.waitForTimeout(300);
    const c = (await progressOf(s.p, id)).c0 ?? {};
    assert.equal(c.seen, 1, 'one answer was saved as ' + c.seen + ' attempts');
    assert.equal(c.right, 1);
    assert.equal(c.wrong ?? 0, 0, 'the overridden answer still counts as wrong');
    // It is right from here on: the word doesn't come back.
    assert.equal(await verdict(s.p), 'Right');
    await s.p.getByRole('button', { name: 'Continue', exact: true }).click();
    await s.p.getByRole('heading', { name: 'Every word right first time' }).waitFor();
  },

  async '5 One “I know it” tap counts for no more than choosing and writing the answer'(s) {
    const words = [['take off', 'leave the ground'], ['look after', 'take care of'], ['give up', 'stop trying']];
    const a = await seedSet(s.p, 'Tap', words, WHOLE);
    const b = await seedSet(s.p, 'Learn', words, WHOLE);
    await openSet(s, a);
    await tile(s, 'Flashcards');
    await s.p.locator('.st-sort-b.know').click();
    await s.p.waitForTimeout(400);
    await openSet(s, a);
    await counts(s.p).filter({ hasText: '1 still learning' }).waitFor();
    const tapped = await counts(s.p).innerText();
    await openSet(s, b);
    await tile(s, 'Learn');
    const meaning = Object.fromEntries(words);
    const over = s.p.getByRole('heading', { name: 'You’ve done every card' }), round = s.p.getByRole('button', { name: 'Next round', exact: true }), check = s.p.getByRole('button', { name: 'Check', exact: true }), option = s.p.locator('.st-opt:enabled');
    for (let n = 0; n < 12; n++) {
      await over.or(round).or(check).or(option.first()).first().waitFor();
      if (await over.isVisible()) break;
      if (await round.isVisible()) { await round.click(); continue; }
      const right = meaning[await asked(s.p)];
      if (await check.isVisible()) await write(s, right);
      else await option.filter({ hasText: right }).click();
      assert.equal(await verdict(s.p), 'Right');
      await s.p.getByRole('button', { name: 'Continue', exact: true }).click();
    }
    await over.waitFor();
    await openSet(s, b);
    await counts(s.p).waitFor();
    const learnt = await counts(s.p).innerText();
    const n = (t) => Number(/(\d+) known/.exec(t)?.[1] ?? NaN);
    assert.ok(n(tapped) <= n(learnt), `one tap (${tapped.replace(/\s+/g, ' ')}) counted for more than choosing and writing (${learnt.replace(/\s+/g, ' ')})`);
    assert.equal(n(tapped), 0, 'one “I know it” tap is not a known card');
    assert.equal(n(learnt), 0, 'right answers in one sitting don’t make a card known');
    assert.match(learnt.replace(/\s+/g, ' '), /3 still learning/);
  },

  async '6 With two cards due and twelve new, Review opens the two'(s) {
    const words = Array.from({ length: 14 }, (_, i) => [`word ${i + 1}`, `meaning ${i + 1}`]);
    const id = await seedSet(s.p, 'Review', words, WHOLE);
    await s.p.evaluate(async (id) => {
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      const old = Date.now() - 2 * 86_400_000;
      const p = { box: 1, due: Date.now() - 60_000, right: 1, wrong: 0, seen: 1, last: old };
      await setDoc(doc({}, `sharedDocs/${id}/study/teacher1`), { cards: { c0: p, c1: p }, name: 'Arda', updatedAt: old });
    }, id);
    await openSet(s, id);
    await s.p.locator('.fsx-due').click();
    await s.p.getByRole('button', { name: 'Show the answer', exact: true }).waitFor();
    let prompts = 0;
    for (; prompts < 12; prompts++) {
      if (!(await s.p.getByRole('button', { name: 'Show the answer', exact: true }).isVisible())) break;
      await s.p.getByRole('button', { name: 'Show the answer', exact: true }).click();
      await s.p.locator('.st-rate-b.good').click();
    }
    assert.equal(prompts, 2, `Review opened ${prompts} cards when 2 were due`);
    // New cards are a separate choice once the due cards are done.
    await s.p.getByRole('button', { name: /new cards/ }).waitFor({ timeout: 5000 });
  },

  async '7 An older set shows its teacher the answers with parts before the new rule applies'(s) {
    const id = await seedSet(s.p, 'Older set', [['big / large', 'the opposite of small'], ['now or never', 'the last chance to do something'], ['take off', 'leave the ground']]);
    await openSet(s, id);
    const notice = s.p.locator('.fsx-check');
    await notice.waitFor();
    assert.match(await notice.innerText(), /2 answers have more than one part/);
    await notice.getByRole('button', { name: 'Check the answers', exact: true }).click();
    const dlg = s.p.getByRole('dialog', { name: 'Check answers with more than one part' });
    await dlg.waitFor();
    // The first guess: a slash lists other ways to say it; “or” is part of one phrase.
    assert.equal(await dlg.getByRole('radiogroup', { name: 'Accepted answers for “big / large”' }).getByRole('radio', { name: 'Any part is right' }).getAttribute('aria-checked'), 'true');
    assert.equal(await dlg.getByRole('radiogroup', { name: 'Accepted answers for “now or never”' }).getByRole('radio', { name: 'Only the whole answer' }).getAttribute('aria-checked'), 'true');
    await dlg.getByRole('button', { name: 'Use these answers', exact: true }).click();
    await notice.waitFor({ state: 'detached' });
    const fs = await s.p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs') || '{}'), id);
    assert.equal(fs[`sharedDocs/${id}`].flash?.answers, 'whole', 'the set now takes answers whole');
    assert.deepEqual(fs[`sharedDocs/${id}/cards/c0`].alts?.word, ['big', 'large'], 'each part of “big / large” is right');
    assert.equal(fs[`sharedDocs/${id}/cards/c1`].alts, undefined, '“now or never” has no other answers');
    assert.equal(fs[`sharedDocs/${id}/cards/c0`].f.word, 'big / large', 'the words on the card do not change');
    await tile(s, 'Write');
    const typed = { 'the opposite of small': 'big', 'the last chance to do something': 'now', 'leave the ground': 'take off' };
    const verdicts = {};
    for (let n = 0; n < 3; n++) {
      const meaning = await asked(s.p);
      await write(s, typed[meaning]);
      verdicts[typed[meaning]] = await verdict(s.p);
      await s.p.getByRole('button', { name: 'Continue', exact: true }).click();
    }
    assert.equal(verdicts.big, 'Right', '“big” is right for “big / large”');
    assert.equal(verdicts.now, 'Not quite. The answer is now or never.', '“now” is not right for “now or never”');
  },

  async '8 Pairs or groups, a teacher’s preview and the next learner on a shared device never change a learner’s record'(s) {
    const words = [['take off', 'leave the ground'], ['look after', 'take care of'], ['give up', 'stop trying']];
    const meaning = Object.fromEntries(words.map(([w, m]) => [m, w]));
    const set = await seedSet(s.p, 'Shared device', words, WHOLE);
    const classId = s.demo.classId;
    const itemId = await s.p.evaluate(async ({ set, classId }) => {
      const { takeDeck } = await import('/src/flash/deck.ts');
      const { addItem } = await import('/src/lib/classes.ts');
      return addItem(classId, null, 'Shared device', 0, 'flashcards', null, { deck: await takeDeck(set), deckUse: { ways: ['flashcards', 'write'], who: 'groups', ask: 'back' } });
    }, { set, classId });
    const fs = () => s.p.evaluate(() => JSON.parse(localStorage.getItem('mockfs') || '{}'));
    const records = async () => Object.entries(await fs()).filter(([k]) => k.startsWith(`classes/${classId}/deckProgress/i_${itemId}_`));
    const as = async (name) => {
      const p = await s.ctx.newPage();
      await learnerTab(p, base, name, `/learn/${itemId}`);
      return p;
    };
    const writeAll = async (p) => {
      await p.locator('.st-mode:has(strong:text-is("Write"))').click();
      for (let n = 0; n < words.length; n++) {
        await write({ p }, meaning[await asked(p)]);
        assert.equal(await verdict(p), 'Right');
        await p.getByRole('button', { name: 'Continue', exact: true }).click();
      }
      await p.getByRole('heading', { name: 'Every word right first time' }).waitFor();
      await p.getByRole('button', { name: 'Finish', exact: true }).click();
    };
    const legend = (p) => p.locator('.st-legend').innerText().then((t) => t.replace(/\s+/g, ' '));
    // A pair on Mia's device: their answers stay on the device, apart from Mia's record.
    const mia = await as('Mia');
    await mia.getByText('Work with your partner or group on one device').waitFor();
    await writeAll(mia);
    assert.equal((await records()).length, 0, 'a pair’s practice was saved to the signed-in learner’s record');
    // The teacher changes the cards to individual learners: Mia starts from her own record, not the pair's.
    await s.p.evaluate(async ({ classId, itemId }) => {
      const { doc, updateDoc } = await import('/test/mock/firestore.ts');
      await updateDoc(doc({}, `classes/${classId}/items/${itemId}`), { 'deckUse.who': 'individual' });
    }, { classId, itemId });
    await mia.reload();
    await mia.locator('.st-legend').waitFor();
    assert.match(await legend(mia), /3 not started/, 'the pair’s answers showed as Mia’s own');
    await writeAll(mia);
    const own = await records();
    assert.equal(own.length, 1, 'Mia’s own answers are saved in the class');
    const miaRecord = JSON.stringify(own[0][1].cards);
    assert.equal(Object.values(own[0][1].cards).filter((c) => c.ev?.unaided?.r === 1).length, 3, 'each card has one answer written right with no help');
    await mia.close();
    // Leo signs in on the same device: Mia's answers don't show as his.
    const leo = await as('Leo');
    await leo.locator('.st-legend').waitFor();
    assert.match(await legend(leo), /3 not started/, 'Mia’s answers showed for Leo on the same device');
    await leo.close();
    // The teacher tries the cards as a learner: nobody's record changes.
    await s.p.goto(`${base}/class/${classId}/lesson/${itemId}`);
    await s.p.getByRole('button', { name: 'As a learner', exact: true }).click();
    const device = await onDevice(s.p);
    assert.match(await legend(device), /3 not started/, 'the preview showed somebody’s answers');
    await writeAll(device);
    const after = await records();
    assert.ok(!after.some(([k]) => k.endsWith('_teacher1')), 'the teacher’s preview made a record in the class');
    assert.equal(JSON.stringify(after.find(([k]) => k === own[0][0])?.[1].cards), miaRecord, 'the teacher’s preview changed Mia’s record');
    // Leo only opened the cards: his record notes that, with no answers.
    assert.ok(after.filter(([k]) => k !== own[0][0]).every(([, v]) => !Object.keys(v.cards ?? {}).length), 'another record has answers');
  },

  async '9 The teacher’s report keeps what learners said, answers with help and answers on their own apart, and labels earlier progress'(s) {
    const words = [['take off', 'leave the ground'], ['look after', 'take care of'], ['give up', 'stop trying']];
    const set = await seedSet(s.p, 'Report', words, WHOLE);
    const classId = s.demo.classId;
    const itemId = await s.p.evaluate(async ({ set, classId }) => {
      const { takeDeck } = await import('/src/flash/deck.ts');
      const { addItem } = await import('/src/lib/classes.ts');
      return addItem(classId, null, 'Report', 0, 'flashcards', null, { deck: await takeDeck(set), deckUse: { ways: ['flashcards', 'learn', 'write'], who: 'individual', ask: 'back' } });
    }, { set, classId });
    await s.p.evaluate(async ({ classId, itemId }) => {
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      const { applyAttempt } = await import('/src/flash/evidence.ts');
      const fs = JSON.parse(localStorage.getItem('mockfs'));
      const uidOf = (name) => Object.entries(fs).find(([k, v]) => k.startsWith('users/') && v.role === 'learner' && String(v.displayName).startsWith(name))[0].split('/')[1];
      const learnerOf = (uid) => fs['users/' + uid].learnerId ?? '';
      const save = (uid, cards) => setDoc(doc({}, `classes/${classId}/deckProgress/i_${itemId}_${uid}`), { uid, learnerId: learnerOf(uid), deckKey: 'i_' + itemId, name: '', cards, updatedAt: Date.now(), firstAt: Date.now(), lastAt: Date.now(), modes: { learn: Date.now() } });
      // Mia studied before answers were kept one by one: box 2 was known.
      const day = 86_400_000, then = Date.now() - 5 * day;
      await save(uidOf('Mia'), { c0: { box: 2, due: then + 3 * day, right: 2, wrong: 0, seen: 2, last: then } });
      // Leo: said he knows c0; chose c1 yesterday and wrote it on his own today; wrote c2 after its answer was shown.
      let c0, c1, c2;
      c0 = applyAttempt(c0, { id: 'a1', card: 'c0', mode: 'flashcards', kind: 'self', dir: 'back', help: 'none', out: 'know' });
      c1 = applyAttempt(c1, { id: 'a2', card: 'c1', mode: 'learn', kind: 'choice', dir: 'back', help: 'choices', out: 'right' }, Date.now() - day);
      c1 = applyAttempt(c1, { id: 'a3', card: 'c1', mode: 'learn', kind: 'written', dir: 'back', help: 'none', out: 'right' });
      c2 = applyAttempt(c2, { id: 'a4', card: 'c2', mode: 'write', kind: 'written', dir: 'front', help: 'none', out: 'wrong' });
      c2 = applyAttempt(c2, { id: 'a5', card: 'c2', mode: 'write', kind: 'written', dir: 'front', help: 'answer', out: 'right' });
      await save(uidOf('Leo'), JSON.parse(JSON.stringify({ c0, c1, c2 })));
    }, { classId, itemId });
    await s.p.goto(`${base}/class/${classId}/lesson/${itemId}`);
    const row = (name) => s.p.locator('.deck-table tbody tr', { hasText: name });
    await row('Leo').waitFor();
    const known = async (name) => (await row(name).locator('td[data-k="Cards known"]').innerText()).trim();
    assert.equal(await known('Leo'), '1 of 3', 'Leo knows the one card he got right on two days');
    assert.equal(await known('Mia'), '1 of 3', 'the card Mia knew before still counts');
    // Each learner's answers are in the details under their row, a line for each kind.
    const facts = async (name) => {
      await s.p.getByRole('button', { name: new RegExp('^More about ' + name) }).click();
      await s.p.locator('.deck-facts').waitFor();
      const seen = Object.fromEntries(await s.p.locator('.deck-facts > div').evaluateAll((all) => all.map((x) => [x.querySelector('dt').textContent, x.querySelector('dd').textContent])));
      const tip = await s.p.locator('.deck-facts dt', { hasText: 'Earlier progress' }).getAttribute('data-tip', { timeout: 500 }).catch(() => null);
      await s.p.getByRole('button', { name: new RegExp('^More about ' + name) }).click();
      await s.p.locator('.deck-facts').waitFor({ state: 'detached' });
      return { said: seen['Said they know'], help: seen['Right with help'], own: seen['Right on their own'], earlier: seen['Earlier progress'], tip };
    };
    assert.deepEqual(await facts('Leo'), { said: '1 card', help: '2 cards', own: '1 card', earlier: undefined, tip: null }, 'Leo: said 1, with help 2, on his own 1');
    assert.deepEqual(await facts('Mia'), { said: '0 cards', help: '0 cards', own: '0 cards', earlier: '1 card', tip: 'Saved before we recorded how each card was answered' }, 'Mia’s earlier progress is labelled, and is not counted as any kind of answer');
    await s.p.getByRole('button', { name: 'More for these results', exact: true }).click();
    const [dl] = await Promise.all([s.p.waitForEvent('download'), s.p.getByRole('menuitem', { name: 'Download as CSV', exact: true }).click()]);
    const csv = (await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8')).replace(/^\uFEFF/, '').split('\n');
    assert.match(csv[0], /^Learner,First opened,Last opened,Cards known,Said they know,Right with help,Right on their own,Earlier progress,/);
    assert.match(csv.find((l) => l.startsWith('Leo')) ?? '', /^Leo[^,]*,[^,]*,[^,]*,1,1,2,1,0,/);
    assert.match(csv.find((l) => l.startsWith('Mia')) ?? '', /^Mia[^,]*,[^,]*,[^,]*,1,0,0,0,1,/);
  },

  async '10 Review keeps to starred cards, says when each card comes back, and brings Again back in the same review'(s) {
    const words = [['take off', 'leave the ground'], ['look after', 'take care of'], ['give up', 'stop trying'], ['put off', 'move to a later time']];
    const id = await seedSet(s.p, 'Starred review', words, WHOLE);
    await s.p.evaluate(async (id) => {
      const { doc, setDoc } = await import('/test/mock/firestore.ts');
      const day = 86_400_000, now = Date.now();
      const due = { box: 1, due: now - 60_000, right: 1, wrong: 0, seen: 1, last: now - 2 * day };
      await setDoc(doc({}, `sharedDocs/${id}/study/teacher1`), { cards: { c0: { ...due, star: true }, c1: due, c2: { box: 2, due: now + 3 * day, right: 2, wrong: 0, seen: 2, last: now - day, star: true } }, name: 'Arda', updatedAt: now });
      localStorage.setItem('ll.flashStudy', JSON.stringify({ starred: true }));
    }, id);
    try {
      await openSet(s, id);
      await s.p.waitForTimeout(300);
      assert.match(await s.p.locator('.fsx-due').innerText(), /^Review 1 word due today$/, 'only the starred card that is due is counted');
      await s.p.locator('.fsx-due').click();
      await s.p.getByRole('button', { name: 'Show the answer', exact: true }).click();
      assert.equal((await s.p.locator('.st-prompt-t').first().innerText()).trim(), 'take off', 'Review opened the starred card');
      const buttons = (await s.p.locator('.st-rate-b').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
      assert.deepEqual(buttons, [
        'Again I didn’t know it Back later in this review 1',
        'Hard I got it, but it took time Back tomorrow 2',
        'Good I got it Back in 3 days 3',
        'Easy I knew it at once Back in a week 4',
      ]);
      await s.p.locator('.st-rate-b.again').click();
      // Again: the same card comes back in this review.
      await s.p.getByRole('button', { name: 'Show the answer', exact: true }).click();
      assert.equal((await s.p.locator('.st-prompt-t').first().innerText()).trim(), 'take off', 'the card rated Again came back');
      await s.p.locator('.st-rate-b.good').click();
      await s.p.getByText('You’ve finished today’s review').waitFor();
      assert.equal(await s.p.getByRole('button', { name: /new card/ }).count(), 0, 'no starred card is new, so no new cards are offered');
      await s.p.getByRole('button', { name: 'All ways to study' }).click();
      // Again then Good starts the card over in the first box, so it comes back tomorrow.
      const tileText = (await s.p.locator('.st-mode.m-review').innerText()).replace(/\s+/g, ' ');
      assert.match(tileText, /Nothing due now\. Your next review is tomorrow\./, tileText);
    } finally {
      await s.p.evaluate(() => localStorage.removeItem('ll.flashStudy'));
    }
  },

  async '11 Review can be given to individual learners, says so when nothing is due, and stays off where it was never turned on'(s) {
    const words = [['take off', 'leave the ground'], ['look after', 'take care of'], ['give up', 'stop trying']];
    const set = await seedSet(s.p, 'Review in class', words, WHOLE);
    const classId = s.demo.classId;
    // Sharing a set: Review is offered, and off until the teacher chooses it.
    await openSet(s, set);
    await s.p.locator('.dp-add').click();
    const share = s.p.getByRole('dialog', { name: 'Add to a class' });
    await share.getByRole('button', { name: /^How learners practise/ }).click();
    const way = (name) => share.getByRole('button', { name, exact: true });
    assert.equal(await way('Review').getAttribute('aria-pressed'), 'false', 'Review is off by default when sharing');
    assert.equal(await way('Flashcards').getAttribute('aria-pressed'), 'true');
    await s.p.keyboard.press('Escape');
    const item = (title, deckUse) => s.p.evaluate(async ({ set, classId, title, deckUse }) => {
      const { takeDeck } = await import('/src/flash/deck.ts');
      const { addItem } = await import('/src/lib/classes.ts');
      return addItem(classId, null, title, 0, 'flashcards', null, { deck: await takeDeck(set), deckUse });
    }, { set, classId, title, deckUse });
    const own = await item('On their own', { ways: ['flashcards', 'review'], who: 'individual', ask: 'back' });
    const groups = await item('In groups', { ways: ['flashcards', 'match', 'review'], who: 'groups', ask: 'back' });
    const before = await item('Set up before', { ways: ['flashcards', 'match'], who: 'individual', ask: 'back' });
    const mia = await s.ctx.newPage();
    await learnerTab(mia, base, 'Mia', `/learn/${own}`);
    const tiles = async (id) => { await mia.goto(`${base}/learn/${id}`); await mia.locator('.st-mode').first().waitFor(); return mia.locator('.st-mode strong').allInnerTexts(); };
    assert.deepEqual(await tiles(groups), ['Flashcards', 'Match'], 'pairs and groups don’t get Review');
    assert.deepEqual(await tiles(before), ['Flashcards', 'Match'], 'cards set up before keep their ways');
    assert.deepEqual(await tiles(own), ['Flashcards', 'Review']);
    await mia.locator('.st-mode:has(strong:text-is("Review"))').click();
    await mia.getByText('Nothing to review now').waitFor();
    await mia.getByText('Cards are here when it’s time to review them.').waitFor();
    await mia.getByRole('button', { name: 'Start 3 new cards', exact: true }).click();
    await mia.getByRole('button', { name: 'Show the answer', exact: true }).waitFor();
    await mia.close();
  },
};

const server = await up();
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
const failed = [];
try {
  const s = await teacher(browser);
  for (const [name, run] of Object.entries(cases)) {
    if (only && !name.toLowerCase().includes(only)) continue;
    try {
      await run(s);
      if (s.errors.length) throw Error(s.errors.splice(0).join('\n'));
      console.log('ok   ' + name);
    } catch (e) {
      failed.push(name);
      if (process.env.SHOTS_DIR) for (const [n, pg] of s.ctx.pages().entries()) await pg.screenshot({ path: `${process.env.SHOTS_DIR}/flash-trust-${name.split(' ')[0]}-${n}.png` }).catch(() => {});
      for (const pg of s.ctx.pages()) if (pg !== s.p) await pg.close(); // a learner's page a failed case left open
      console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n')[0]);
    }
  }
} finally {
  await browser.close();
  if (server) process.kill(-server.pid);
}
if (failed.length) { console.log(`\n${failed.length} failed`); process.exit(1); }
console.log('\nFlashcard scores: every case passed.');
