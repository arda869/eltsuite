// Flashcards made for the teacher to check (SOW-003, part 2), in the running app (the mock in test/mock):
//   1 Make flashcards… in a lesson collects its gap answers, word bank and glossary; the teacher ticks
//     the ones to keep, edits and merges; only ticked drafts become cards, in the teacher's words; a
//     rejected draft is not in the set or in a class's copy of it
//   2 Make cards from selection shows each draft beside the sentence it came from
//   3 Ask AI drafts chunks from a short request, with the credit cost on the button; nothing is added
//     until the teacher ticks it in the same check; a picture comes with its credit
//   4 Fill with AI suggests meanings, examples and a chunk for the teacher's own cards; only the ticked
//     suggestions are added, and the teacher's own words stay
// The AI job is the test stand-in (test/mock/functions.ts), which runs the real job's checks.
// Run: node test/flash-make.mjs               (starts Vite on FLASH_PORT, 5303 by default)
//      node test/flash-make.mjs --only=lesson  (cases whose name includes the words)
//      node test/flash-make.mjs --shots=DIR    (also saves screenshots of each finished state in DIR)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { deflateSync } from 'node:zlib';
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
// The open window has no accessibility problems (axe-core, WCAG 2 A and AA), once it has faded in.
const AXE = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
async function accessible(p, name) {
  await p.addScriptTag({ content: AXE });
  const found = await p.evaluate(async () => {
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.race([Promise.allSettled(finite.map((a) => a.finished)), new Promise((r) => setTimeout(r, 2000))]);
    const res = await window.axe.run({ include: [['.wn-back']] }, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] });
    return res.violations.map((v) => `${v.id} (${v.nodes.length}): ${v.help} at ${v.nodes.slice(0, 3).map((x) => x.target.join(' ')).join('; ')}`);
  });
  assert.deepEqual(found, [], `${name} has accessibility problems`);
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
// A set of the teacher's own: each card is the fields it holds.
const look = { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' };
const FIELDS = { fields: [{ id: 'word', name: 'Expression', type: 'text' }, { id: 'meaning', name: 'Meaning', type: 'text' }, { id: 'example', name: 'Example', type: 'text' }], front: ['word'], back: ['meaning', 'example'], look, answers: 'whole' };
async function seedSet(p, title, cards) {
  return p.evaluate(async ({ title, cards, flash }) => {
    const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    const id = 'set' + Math.random().toString(36).slice(2, 9);
    await setDoc(doc({}, 'sharedDocs/' + id), { kind: 'flash', owner: 'teacher1', ownerName: 'Arda', title, path: '', docKey: 'k' + id, members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), flash });
    for (const [i, c] of cards.entries()) await setDoc(doc({}, `sharedDocs/${id}/cards/c${i}`), { order: i, ...c });
    return id;
  }, { title, cards, flash: FIELDS });
}
// AI is offered to teachers it has been turned on for.
const aiOn = (p) => p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiPilot/teacher1'), { enabled: true }); });
async function openSet(p, id) {
  await p.goto(`${base}/doc/${id}`);
  await p.locator('.fl-tools').waitFor({ timeout: 30000 });
}
// Wikimedia Commons, answered here: two pictures for any search, drawn on the spot. Nothing leaves the machine.
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, 'latin1'); const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0); return Buffer.concat([head, data, tail]); };
// A small PNG of a suitcase in one colour on a pale ground.
function PIC([r, g, b]) {
  const w = 300, h = 200, raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const body = x >= 85 && x < 215 && y >= 70 && y < 160, band = body && y >= 104 && y < 112, handle = x >= 125 && x < 175 && y >= 48 && y < 70 && !(x >= 133 && x < 167 && y >= 56);
    const c = band || handle ? [91, 70, 54] : body ? [r, g, b] : [239, 231, 220];
    raw.set(c, y * (w * 3 + 1) + 1 + x * 3);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
async function commons(ctx) {
  const searched = [];
  await ctx.route('https://commons.wikimedia.org/w/api.php**', (route) => {
    searched.push(new URL(route.request().url()).searchParams.get('gsrsearch'));
    const page = (id, name, who, file) => ({ pageid: id, title: `File:${name}.jpg`, index: id, imageinfo: [{ url: `https://upload.wikimedia.org/${file}`, thumburl: `https://upload.wikimedia.org/${file}`, width: 600, height: 400, mime: 'image/jpeg', extmetadata: { ObjectName: { value: name }, Artist: { value: who }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] });
    route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ query: { pages: { 1: page(1, 'Packed suitcase', 'A. Traveller', 'one.jpg'), 2: page(2, 'Suitcase on a bed', 'B. Walker', 'two.jpg') } } }) });
  });
  await ctx.route('https://upload.wikimedia.org/**', (route) => route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PIC(route.request().url().includes('one') ? [184, 98, 58] : [79, 122, 107]) }));
  return searched;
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
    await s.p.getByRole('menuitem', { name: 'Language', exact: true }).click();
    await s.p.getByRole('menuitem', { name: /^Make flashcards from this lesson/ }).click();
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
    await accessible(s.p, 'The check of cards from a lesson');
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
    await s.p.locator('.fl-row', { hasText: 'book a room' }).waitFor({ timeout: 30000 });
    assert.equal(await s.p.locator('.fl-row[data-card]').count(), 3);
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

  async '3 Ask AI: chunks from a short request, the cost on the button, nothing added until it is ticked'(s) {
    const searched = await commons(s.ctx);
    const id = await seedSet(s.p, 'A weekend away', []);
    // Where AI isn't offered to a teacher, there is no Make cards with AI.
    await openSet(s.p, id);
    await s.p.locator('.fl-start-g button', { hasText: 'Paste a list' }).waitFor();
    assert.equal(await s.p.locator('.fl-start-g button', { hasText: 'Make cards with AI' }).count(), 0);
    await aiOn(s.p);
    const start = s.p.locator('.fl-start-g button', { hasText: 'Make cards with AI' });
    await start.waitFor();
    assert.equal(await start.locator('.ai-credit').getAttribute('title'), 'Uses 1 AI credit', 'the cost shows where the teacher starts');
    await shot(s.p, 'ai-ask-start');
    await start.click();
    const ask = s.p.getByRole('dialog', { name: 'Make cards with AI' });
    const go = ask.getByRole('button', { name: 'Make the cards' });
    assert.ok(await go.isDisabled(), 'nothing to send yet');
    assert.equal(await go.locator('.ai-credit').getAttribute('title'), 'Uses 1 AI credit', 'the cost is on the button before it runs');
    assert.equal(await s.p.evaluate(() => localStorage.getItem('mockFlashcardRuns')), null, 'opening the window spends nothing');
    await ask.getByLabel('Topic or language for the cards').fill('Travel phrases for a weekend away, with examples');
    await ask.getByRole('button', { name: 'How many cards', exact: true }).click();
  await s.p.getByRole('option', { name: '8', exact: true }).click();
    await accessible(s.p, 'Make cards with AI');
    await shot(s.p, 'ai-ask-cost-before-it-runs');
    await phoneShot(s.p, 'ai-ask-cost-before-it-runs-phone');
    await go.click();
    // The same check as cards from a lesson.
    const dlg = s.p.getByRole('dialog', { name: 'Check the cards AI drafted' });
    await dlg.locator('.dr-row').first().waitFor();
    assert.deepEqual(await s.p.evaluate(() => JSON.parse(localStorage.getItem('mockFlashcardDrafts'))), { action: 'ask', level: 'B1', request: 'Travel phrases for a weekend away, with examples', count: 8 }, 'only the request, the level and the number are sent');
    const words = await dlg.locator('.dr-row').evaluateAll((rows) => rows.map((r) => r.querySelector('input.fs-in').value));
    assert.deepEqual(words, ['pack a suitcase', 'check in online', 'miss a flight', 'set off early', 'Would you mind …?'], 'chunks only: the single word and the repeat are not offered');
    assert.equal(await dlg.locator('.dr-row input[type=checkbox]:checked').count(), 0, 'nothing is accepted for the teacher');
    assert.equal(await dlg.getByRole('button', { name: /Tick all/ }).count(), 0, 'AI drafts are accepted one by one');
    assert.equal((await cardsOf(s.p, id)).length, 0, 'nothing is in the set yet');
    assert.equal((await dlg.locator('.dr-row').first().locator('.dr-see .st-cue').innerText()).trim(), 'I always ________ the night before.');
    await shot(s.p, 'ai-ask-drafts-to-check');
    // Keep two, in the teacher's words, one with a picture.
    const pack = row(dlg, 'pack a suitcase');
    await pack.locator('input[type=checkbox]').check();
    await pack.getByLabel('Meaning').fill('put what you need for a trip in your bag');
    assert.equal(searched.length, 0, 'no picture search until the teacher asks for one');
    await pack.getByRole('button', { name: 'Find a picture: “open suitcase clothes”' }).click();
    await pack.getByRole('button', { name: 'Use this picture: Packed suitcase' }).click();
    await pack.locator('.dr-pic img').waitFor();
    assert.match(await pack.locator('.dr-pic .hint').innerText(), /“Packed suitcase” by A\. Traveller, CC BY-SA 4\.0, via Wikimedia Commons/);
    assert.equal(searched.length, 1);
    await row(dlg, 'miss a flight').locator('input[type=checkbox]').check();
    await accessible(s.p, 'The check of cards AI drafted');
    await shot(s.p, 'ai-ask-two-accepted-with-picture');
    await dlg.getByRole('button', { name: 'Add 2 cards', exact: true }).click();
    await dlg.getByText('2 cards are in “A weekend away”. The drafts you didn’t tick weren’t added.').waitFor();
    const cards = await cardsOf(s.p, id);
    assert.deepEqual(cards.map((c) => c.f.word), ['pack a suitcase', 'miss a flight']);
    assert.equal(cards[0].f.meaning, 'put what you need for a trip in your bag', 'the teacher’s wording');
    assert.deepEqual(cards[0].gap, { field: 'example', text: 'pack a suitcase', at: 9 });
    assert.match(cards[0].f.pic, /^data:image\/jpeg;base64,/, 'the picture is copied into the card: learners fetch nothing from Wikimedia');
    assert.match(cards[0].credit, /Packed suitcase.*Wikimedia Commons/);
    assert.ok(!cards[1].credit && !cards[1].f.pic);
    assert.ok(!JSON.stringify(cards).includes('check in online'), 'a draft that wasn’t ticked is nowhere in the set');
    assert.equal(await s.p.evaluate(() => localStorage.getItem('mockFlashcardRuns')), '1', 'one run, one credit');
    await dlg.getByRole('button', { name: 'Done', exact: true }).click();
    // The set shows the cards, and who made the picture.
    await s.p.locator('.fl-row', { hasText: 'pack a suitcase' }).locator('img.fl-pic').waitFor();
    assert.match(await s.p.locator('.fsx-credits').innerText(), /Picture credits\. “Packed suitcase” by A\. Traveller/);
    await shot(s.p, 'ai-ask-the-set-with-credit');
  },

  async '4 Fill with AI: suggestions beside the teacher’s cards; only ticked ones are added, their own words stay'(s) {
    await commons(s.ctx);
    const id = await seedSet(s.p, 'Unit 4 phrases', [
      { f: { word: 'decision' } },
      { f: { word: 'put off', meaning: 'move to a later date' } },
      { f: { word: 'look after', example: 'Could you look after my plants in August?' } },
    ]);
    await aiOn(s.p);
    await openSet(s.p, id);
    await s.p.getByRole('menuitem', { name: 'Insert', exact: true }).click();
    await s.p.getByRole('menuitem', { name: /^Fill what’s missing with AI/ }).click();
    const fill = s.p.getByRole('dialog', { name: 'Fill with AI' });
    await fill.getByText('3 cards have something missing.', { exact: false }).waitFor();
    const go = fill.getByRole('button', { name: 'Suggest for 3 cards' });
    assert.equal(await go.locator('.ai-credit').getAttribute('title'), 'Uses 1 AI credit', 'the cost is on the button before it runs');
    await accessible(s.p, 'Fill with AI');
    await shot(s.p, 'ai-fill-cost-before-it-runs');
    await go.click();
    const dlg = s.p.getByRole('dialog', { name: 'Check the suggestions' });
    await dlg.locator('.dr-row').first().waitFor();
    const sent = await s.p.evaluate(() => JSON.parse(localStorage.getItem('mockFlashcardDrafts')));
    assert.deepEqual(sent, { action: 'fill', level: 'B1', want: ['meaning', 'example', 'picture'], cards: [
      { id: 'c0', expression: 'decision', meaning: '', example: '' },
      { id: 'c1', expression: 'put off', meaning: 'move to a later date', example: '' },
      { id: 'c2', expression: 'look after', meaning: '', example: 'Could you look after my plants in August?' },
    ] }, 'only the cards’ words, the level and what to suggest are sent');
    assert.equal(await dlg.locator('.dr-row').count(), 3);
    assert.equal(await dlg.locator('.dr-row input[type=checkbox]:checked').count(), 0, 'nothing is accepted for the teacher');
    const before = await cardsOf(s.p, id);
    assert.deepEqual(before.map((c) => c.f), [{ word: 'decision' }, { word: 'put off', meaning: 'move to a later date' }, { word: 'look after', example: 'Could you look after my plants in August?' }], 'the cards haven’t changed');
    // Each suggestion sits beside the teacher's card; their own words are shown as they are.
    const decision = dlg.locator('.dr-row').nth(0), putOff = dlg.locator('.dr-row').nth(1), lookAfter = dlg.locator('.dr-row').nth(2);
    assert.match(await decision.locator('.dr-kicker').innerText(), /Your card/i);
    assert.match(await decision.locator('.dr-note').innerText(), /Easier to learn as a phrase: make a decision\./, 'a single word gets a chunk to take or leave');
    assert.equal(await decision.getByLabel('Expression').inputValue(), 'decision', 'the teacher’s word stays until they choose the chunk');
    assert.equal(await putOff.getByLabel(/^Meaning/).inputValue(), 'move to a later date', 'the teacher’s meaning, not AI’s');
    assert.equal(await putOff.locator('.dr-f', { hasText: 'Meaning' }).locator('.dr-ai').count(), 0);
    assert.equal(await putOff.locator('.dr-f', { hasText: 'Example' }).locator('.dr-ai').count(), 1, 'the example is marked as suggested');
    assert.equal(await lookAfter.getByLabel(/^Example/).inputValue(), 'Could you look after my plants in August?', 'the teacher’s example, not AI’s');
    await shot(s.p, 'ai-fill-suggestions-beside-cards');
    // Take the chunk and its suggestions; take the meaning for “look after”; leave “put off” alone.
    await decision.getByRole('button', { name: 'Use the phrase' }).click();
    await decision.locator('input[type=checkbox]').check();
    await lookAfter.locator('input[type=checkbox]').check();
    assert.match(await dlg.locator('.dr-count').innerText(), /^2 of 3 ticked/);
    await accessible(s.p, 'The check of what AI suggests');
    await shot(s.p, 'ai-fill-two-accepted');
    await phoneShot(s.p, 'ai-fill-two-accepted-phone');
    await dlg.getByRole('button', { name: 'Add to 2 cards', exact: true }).click();
    await dlg.getByText('We updated 2 cards with what you ticked. The rest of the set is the same.').waitFor();
    const after = await cardsOf(s.p, id);
    assert.deepEqual(after[0].f, { word: 'make a decision', meaning: 'choose what to do after thinking about it', example: 'I can’t make a decision about the job.' });
    assert.deepEqual(after[0].gap, { field: 'example', text: 'make a decision', at: 8 }, 'the new example hides the expression');
    assert.deepEqual(after[1], before[1], '“put off” wasn’t ticked: its suggested example was not added');
    assert.deepEqual(after[2].f, { word: 'look after', meaning: 'take care of someone or something', example: 'Could you look after my plants in August?' });
    assert.equal(after.length, 3, 'no card was added');
    assert.equal(await s.p.evaluate(() => localStorage.getItem('mockFlashcardRuns')), '1', 'one run, one credit');
    await dlg.getByRole('button', { name: 'Done', exact: true }).click();
    await s.p.locator('.fl-row', { hasText: 'make a decision' }).waitFor();
    await shot(s.p, 'ai-fill-the-set-after');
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
