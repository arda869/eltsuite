// Flashcards made for the teacher to check (SOW-003, part 2), in the running app (the mock in test/mock):
//   1 Make flashcards… in a lesson collects its gap answers, word bank and glossary; the teacher ticks
//     the ones to keep, edits and merges; only ticked drafts become cards, in the teacher's words; a
//     rejected draft is not in the set or in a class's copy of it
//   2 Make cards from selection shows each draft beside the sentence it came from
// Run: node test/flash-make.mjs               (starts Vite on FLASH_PORT, 5303 by default)
//      node test/flash-make.mjs --only=lesson  (cases whose name includes the words)
//      node test/flash-make.mjs --shots=DIR    (also saves screenshots of each finished state in DIR)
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
async function teacher(browser, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: shots ? 2 : 1 });
  const errors = [];
  ctx.on('page', (pg) => pg.on('pageerror', (e) => errors.push('Crash: ' + e.message)));
  const p = await ctx.newPage();
  // The first page after the server starts can reload once while Vite prepares its modules.
  for (let i = 0; ; i++) {
    try {
      await p.goto(`${base}/dev.html?seed&as=teacher`);
      await p.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return true; }, null, { timeout: 180000 });
      break;
    } catch (e) { if (i >= 2) throw e; }
  }
  await p.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
  const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  return { ctx, p, errors, demo };
}
const shot = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png` }); };
const phoneShot = async (p, name) => {
  if (!shots) return;
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500); // the sheet slides in again at the new size
  await shot(p, name);
  await p.setViewportSize({ width: 1440, height: 900 });
};

const t = (text, marks) => ({ type: 'text', text, ...(marks ? { marks } : {}) });
const para = (...content) => ({ type: 'paragraph', content });
const gap = (id, ...answers) => ({ type: 'gap', attrs: { id, answers } });
const body = (...content) => ({ type: 'doc', content });

// A lesson in the teacher's class: gaps (two with the same answer, and “book a room” beside “a book”),
// a word bank and a glossary box.
const LESSON = [
  { title: 'Plans that change', instructions: 'Complete the sentences.', content: body(
    para(t('It rained all week. We had to '), gap('g1', 'put off', 'postpone'), t(' the trip until May.')),
    para(t('I’d like to '), gap('g2', 'book a room'), t(' for two nights.')),
    para(t('She read '), gap('g3', 'a book'), t(' on the train.')),
    para(t('Can we '), gap('g4', 'put off'), t(' the meeting?')),
  ) },
  { title: 'Travel words', instructions: 'Read the glossary.', content: body(
    { type: 'wordbank', attrs: { extras: ['boarding pass'] } },
    { type: 'textBox', attrs: { style: 'box', tone: 'grey', label: 'Glossary', meta: '', side: 'left', symbol: '!' }, content: [
      para(t('itinerary', [{ type: 'bold' }]), t(' (n.) a plan of a journey')),
      para(t('set off', [{ type: 'bold' }]), t(' – start a journey')),
    ] },
  ) },
];

async function seedLesson(s, tasks = LESSON) {
  return s.p.evaluate(async ({ classId, tasks }) => {
    const { createLessonFromImport } = await import('/src/lib/transfer.ts');
    return createLessonFromImport(classId, null, 'Travel plans', tasks.map((x, i) => ({ ...x, line: i })));
  }, { classId: s.demo.classId, tasks });
}
const fs = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs') || '{}'));
const cardsOf = async (p, set) => Object.entries(await fs(p)).filter(([k]) => k.startsWith(`sharedDocs/${set}/cards/`)).map(([, v]) => v).sort((a, b) => a.order - b.order);
const row = (dlg, words) => dlg.locator('.dr-row').filter({ has: dlg.page().locator(`input[value="${words}"]`) });

const cases = {
  async '1 cards from a lesson: ticked, edited and merged by the teacher; a rejected draft never reaches a class'(s) {
    // The gaps are in the second task, which is not the one open: its answers are kept apart from its
    // words in a class, and are read for the cards.
    const itemId = await seedLesson(s, [LESSON[1], LESSON[0]]);
    await s.p.goto(`${base}/class/${s.demo.classId}/lesson/${itemId}`);
    await s.p.getByRole('button', { name: 'More: groups, export, shortcuts' }).click();
    await s.p.getByRole('menuitem', { name: /Make flashcards…/ }).click();
    const dlg = s.p.getByRole('dialog', { name: 'Make flashcards from this lesson' });
    await dlg.locator('.dr-row').first().waitFor();
    // Everything the lesson holds, each beside its sentence, and nothing ticked yet.
    const all = await dlg.locator('.dr-row').count();
    assert.equal(all, 7, 'the word bank’s extra word, two glossary lines and four gap answers');
    assert.equal(await dlg.locator('.dr-row input[type=checkbox]:checked').count(), 0, 'the teacher ticks; nothing is kept for them');
    assert.match(await dlg.locator('.dr-count').innerText(), /^0 of 7 ticked/);
    await dlg.getByRole('button', { name: /^Make 0 cards$/ }).waitFor();
    assert.ok(await dlg.getByRole('button', { name: /^Make 0 cards$/ }).isDisabled(), 'no cards without a tick');
    const putOff = dlg.locator('.dr-row').nth(3);
    assert.equal((await putOff.locator('.dr-sentence').innerText()).trim(), 'We had to put off the trip until May.', 'the sentence the gap sits in');
    assert.equal((await putOff.locator('.dr-sentence mark').innerText()).trim(), 'put off');
    assert.match(await putOff.locator('.dr-kicker').innerText(), /Gap answer · Plans that change/i);
    assert.equal((await putOff.locator('.dr-see .st-cue').innerText()).trim(), 'We had to ________ the trip until May.', 'what learners will see, before the card is made');
    // “book a room” and “a book” are two cards: neither is called a repeat of the other.
    assert.equal(await row(dlg, 'book a room').locator('.dr-note').count(), 0);
    assert.equal(await row(dlg, 'a book').locator('.dr-note').count(), 0);
    assert.ok(await row(dlg, 'a book').locator('input[type=checkbox]').isEnabled());
    // The second “put off” is the same words: it can't be ticked, and merges into the first.
    const again = dlg.locator('.dr-row').nth(6);
    assert.ok(await again.locator('input[type=checkbox]').isDisabled(), 'a repeat can’t be ticked');
    assert.match(await again.locator('.dr-note').innerText(), /Same words as card 4\./);
    await shot(s.p, 'lesson-drafts-nothing-ticked');
    await again.scrollIntoViewIfNeeded();
    await shot(s.p, 'lesson-drafts-same-words');
    await again.getByRole('button', { name: 'Merge into card 4' }).click();
    assert.equal(await dlg.locator('.dr-row').count(), 6, 'merged into the first');
    // The teacher's wording: a meaning of their own, and the glossary's meaning changed.
    await putOff.getByLabel('Meaning').fill('move to a later date');
    await putOff.locator('input[type=checkbox]').check();
    await row(dlg, 'book a room').locator('input[type=checkbox]').check();
    await row(dlg, 'book a room').getByLabel('Meaning').fill('arrange to stay in a hotel');
    await row(dlg, 'itinerary').locator('input[type=checkbox]').check();
    await row(dlg, 'itinerary').getByLabel('Meaning').fill('your plan for a trip, day by day');
    assert.match(await dlg.locator('.dr-count').innerText(), /^3 of 6 ticked/);
    await shot(s.p, 'lesson-drafts-ticked');
    await phoneShot(s.p, 'lesson-drafts-ticked-phone');
    await dlg.getByLabel('Name of the new set').fill('Travel plans: words');
    await dlg.getByRole('button', { name: 'Make 3 cards', exact: true }).click();
    await dlg.getByText('3 cards are in “Travel plans: words”. The drafts you didn’t tick weren’t added.').waitFor();
    await shot(s.p, 'lesson-drafts-made');
    // Only the ticked drafts are cards, in the teacher's words, with the gap and the other answer.
    const all0 = await fs(s.p);
    const setId = Object.entries(all0).find(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && v.kind === 'flash' && v.title === 'Travel plans: words')?.[0].split('/')[1];
    assert.ok(setId, 'the new set');
    const cards = await cardsOf(s.p, setId);
    assert.deepEqual(cards.map((c) => c.f.word), ['itinerary', 'put off', 'book a room']);
    assert.deepEqual(cards.map((c) => c.f.meaning), ['your plan for a trip, day by day', 'move to a later date', 'arrange to stay in a hotel']);
    assert.deepEqual(cards[1].gap, { field: 'example', text: 'put off', at: 10 });
    assert.equal(cards[1].f.example, 'We had to put off the trip until May.');
    assert.deepEqual(cards[1].alts, { word: ['postpone'] }, 'the gap’s other answer is also right');
    // A class's copy of the set holds the same three: “a book”, “set off” and “boarding pass” were rejected.
    const deck = await s.p.evaluate(async (id) => (await (await import('/src/flash/deck.ts')).takeDeck(id)).cards.map((c) => c.f.word), setId);
    assert.deepEqual(deck, ['itinerary', 'put off', 'book a room']);
    for (const no of ['a book', 'set off', 'boarding pass']) assert.ok(!JSON.stringify(cards).includes(no), `“${no}” was not ticked, so it is nowhere in the set`);
    // Open the set: the cards are there to study.
    await dlg.getByRole('button', { name: 'Open the set' }).click();
    await s.p.locator('.fsx-row', { hasText: 'book a room' }).waitFor({ timeout: 30000 });
    assert.equal(await s.p.locator('.fsx-row:not(.fsx-row-h)').count(), 3);
    await shot(s.p, 'lesson-drafts-the-set');
  },

  async '2 cards from a selection: each draft beside its source sentence'(s) {
    const itemId = await seedLesson(s);
    await s.p.goto(`${base}/class/${s.demo.classId}/lesson/${itemId}`);
    await s.p.locator('.ProseMirror', { hasText: 'It rained all week.' }).first().waitFor({ timeout: 30000 });
    // Select “rained all week” in the first sentence and open the editor's own menu.
    await s.p.evaluate(() => {
      for (const root of document.querySelectorAll('.ProseMirror')) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const at = n.textContent.indexOf('rained all week');
          if (at < 0) continue;
          root.focus();
          const r = document.createRange();
          r.setStart(n, at); r.setEnd(n, at + 'rained all week'.length);
          const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
          return;
        }
      }
      throw Error('The sentence is not in the editor');
    });
    const box = await s.p.evaluate(() => { const r = getSelection().getRangeAt(0).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await s.p.mouse.click(box.x, box.y, { button: 'right' });
    await s.p.getByRole('menuitem', { name: 'Make cards from selection' }).click();
    const dlg = s.p.getByRole('dialog', { name: 'Make cards from your selection' });
    const r = dlg.locator('.dr-row');
    await r.first().waitFor();
    assert.equal(await r.count(), 1);
    assert.equal(await r.getByLabel('Expression').inputValue(), 'rained all week');
    assert.equal((await r.locator('.dr-sentence').innerText()).trim(), 'It rained all week.', 'the sentence around the words, not the whole paragraph');
    assert.equal((await r.locator('.dr-sentence mark').innerText()).trim(), 'rained all week');
    assert.equal((await r.locator('.dr-see .st-cue').innerText()).trim(), 'It ________.');
    assert.ok(await r.locator('input[type=checkbox]').isChecked(), 'the teacher chose these words, so the draft starts ticked');
    // Skipped: unticked, nothing can be made.
    await r.locator('input[type=checkbox]').uncheck();
    assert.ok(await dlg.getByRole('button', { name: 'Make 0 cards', exact: true }).isDisabled());
    await r.locator('input[type=checkbox]').check();
    await r.getByLabel('Meaning').fill('it didn’t stop raining for seven days');
    await shot(s.p, 'selection-draft-beside-source');
    const before = Object.keys(await fs(s.p)).filter((k) => /\/cards\//.test(k)).length;
    await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(Object.keys(await fs(s.p)).filter((k) => /\/cards\//.test(k)).length, before, 'closing the check adds nothing');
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
      await s.p.screenshot({ path: `${tmpdir()}/flash-make-fail-${name.slice(0, 2).trim()}.png` }).catch(() => {});
    } finally {
      await s.ctx.close();
    }
  }
} finally {
  await browser.close();
  if (vite) process.kill(-vite.pid);
}
console.log(failed ? `\nMaking flashcards: ${failed} failed.` : '\nMaking flashcards: every case passed.');
process.exit(failed ? 1 : 0);
