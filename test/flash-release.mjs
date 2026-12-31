// The release checks from the flashcard research that the other journeys don't cover, in the running
// app (the mock in test/mock):
//   1 offline and back: answers given while the saves don't arrive stay on the device, and reach the
//     learner's class record once they're back, so the teacher sees them
//   2 offline for a while: saves that arrive late lose nothing, and the screen never waits for them
//   3 a class copy without its media: a large set copied without its pictures never asks a learner
//     about a card with nothing left to show
//   4 long phrases: every way to study, the teacher's report and the set page fit a phone (390 px)
//     and a laptop with no sideways scrolling
// Run: node test/flash-release.mjs            (starts Vite on FLASH_PORT, 5303 by default)
//      node test/flash-release.mjs --only=long (cases whose name includes the words)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { learnerTab } from './learner-tab.mjs';

const port = Number(process.env.FLASH_PORT || 5303), base = `http://127.0.0.1:${port}`;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).toLowerCase();
const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);

async function up() {
  if (await fetch(base).then((r) => r.ok, () => false)) return null;
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe', detached: true });
  for (let i = 0; i < 240; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) return vite;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw Error('The test server did not start');
}
const ready = (p) => p.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 180000 });

// A fresh mock with a signed-in teacher, for each case.
async function teacher(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
  const errors = [];
  ctx.on('page', (pg) => { pg.on('pageerror', (e) => errors.push('Crash: ' + e.message)); if (process.env.FLASH_DEBUG) pg.on('console', (m) => m.type() === 'error' && console.log('  console:', m.text().slice(0, 300))); });
  const p = await ctx.newPage();
  let demo;
  for (let i = 0; ; i++) {
    try {
      await p.goto(`${base}/dev.html?seed&as=teacher`);
      await ready(p);
      await p.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
      demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
      break;
    } catch (e) {
      if (i >= 5) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  // The dev server can reload the page once just after the first seed: let that settle.
  await p.waitForTimeout(3000);
  await p.waitForLoadState('load');
  await ready(p);
  // Leave the page that seeds, so a later reload can't start the mock afresh under the test.
  await p.goto(`${base}/`);
  await p.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 60000 });
  // A reload that came first seeded a new class: read the class again once the seeding page is left.
  demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  return { ctx, p, errors, demo };
}

const WHOLE = { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' };

// A flashcard item in the demo class, with the deck given in full (as takeDeck makes it).
const addDeckItem = (s, title, deck, deckUse) => s.p.evaluate(async ({ classId, title, deck, deckUse }) => {
  const { addItem } = await import('/src/lib/classes.ts');
  return addItem(classId, null, title, 0, 'flashcards', null, { deck: { ...deck, copiedAt: Date.now() }, deckUse });
}, { classId: s.demo.classId, title, deck, deckUse });
const deckOf = (title, rows, cfg = WHOLE, extra = {}) => ({ setId: 'set' + Math.random().toString(36).slice(2, 8), title, cfg, cards: rows.map((f, i) => ({ id: 'c' + i, order: i, f })), ...extra });

// A learner signed in on a new tab of the same browser (one device), with the mock's faults set
// before the page at `path` opens.
async function as(s, name, faults, path, viewport) {
  const p = await s.ctx.newPage();
  if (viewport) await p.setViewportSize(viewport);
  await learnerTab(p, base, name, path, {
    before: faults && ((p) => p.evaluate((f) => sessionStorage.setItem('mockfs-faults', JSON.stringify(f)), faults)),
    // The set's ways to study are showing.
    ready: path && ((p) => p.locator('.st-mode').first().waitFor({ timeout: 20000 })),
  });
  return p;
}
const record = (s, itemId, uid) => s.p.evaluate(({ path }) => JSON.parse(localStorage.getItem('mockfs') || '{}')[path] ?? null, { path: `classes/${s.demo.classId}/deckProgress/i_${itemId}_${uid}` });
const uidOf = (p) => p.evaluate(() => sessionStorage.getItem('mockuid'));

// Write: the meaning is shown, the word is written.
async function writeAll(p, answers) {
  await p.locator('.st-mode:has(strong:text-is("Write"))').click();
  for (let n = 0; n < Object.keys(answers).length; n++) {
    const m = (await p.locator('.fl-hint-m').innerText()).trim();
    await p.getByLabel('Your answer').fill(answers[m]);
    await p.getByRole('button', { name: 'Check', exact: true }).click();
    await p.getByRole('button', { name: 'Continue', exact: true }).click();
  }
  await p.locator('.fl-sum', { hasText: 'Every word right first time' }).waitFor();
  await p.getByRole('button', { name: 'Finish', exact: true }).click();
  await p.locator('.st-mode').first().waitFor();
}
// Back to the ways to study. Learn and Write fill the window and close; on a phone the others lead back from their
// top row, and on a computer with a button.
async function back(p) {
  await p.locator('.fl-full').getByRole('button', { name: 'Close', exact: true }).or(p.getByRole('button', { name: /all ways to study/i })).first().click();
  await p.locator('.st-mode').first().waitFor();
}
const legend = (p) => p.locator('.st-legend').innerText().then((t) => t.replace(/\s+/g, ' '));
// Nothing on the page is wider than the window.
async function fits(p, where) {
  const over = await p.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const wide = document.documentElement.scrollWidth > w + 1;
    const out = [...document.querySelectorAll('.st *, .fl-full *, .deck-play *, .fsx *, .st-done *')].filter((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).position === 'fixed') return false;
      // Inside a box that scrolls on purpose (a wide table), it may go past the window.
      for (let a = el.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll') return false; }
      return r.right > w + 1 || r.left < -1;
    }).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${el.className} ${Math.round(el.getBoundingClientRect().right)}px`);
    return { wide, w, sw: document.documentElement.scrollWidth, out };
  });
  assert.ok(!over.wide && !over.out.length, `${where}: wider than the window (${over.sw} in ${over.w}): ${over.out.join(', ')}`);
}

const WORDS = [['take off', 'leave the ground'], ['look after', 'take care of'], ['give up', 'stop trying']];
const BY_MEANING = Object.fromEntries(WORDS.map(([w, m]) => [m, w]));

const cases = {
  async '1 Offline and back: answers kept on the device reach the class record when the learner is back'(s) {
    const itemId = await addDeckItem(s, 'Offline', deckOf('Offline', WORDS.map(([word, meaning]) => ({ word, meaning }))), { ways: ['flashcards', 'write'], who: 'individual', ask: 'back' });
    // No save arrives: the device is offline and the tab is closed before it comes back.
    const off = await as(s, 'Mia', [{ op: 'set', path: `classes/${s.demo.classId}/deckProgress`, count: 99, code: 'unavailable' }], `/learn/${itemId}`);
    const uid = await uidOf(off);
    await writeAll(off, BY_MEANING);
    assert.match(await legend(off), /3 still learning/, 'the device shows what the learner did');
    assert.equal((await record(s, itemId, uid))?.cards, undefined, 'a save arrived while offline');
    await off.close();
    // Back online, on the same device: the answers go to the saved record.
    const on = await as(s, 'Mia', null, `/learn/${itemId}`);
    await on.locator('.st-legend').waitFor();
    assert.match(await legend(on), /3 still learning/);
    await on.waitForFunction(({ path }) => Object.keys(JSON.parse(localStorage.getItem('mockfs') || '{}')[path]?.cards ?? {}).length === 3, { path: `classes/${s.demo.classId}/deckProgress/i_${itemId}_${uid}` }, { timeout: 10000 });
    const saved = await record(s, itemId, uid);
    assert.equal(Object.values(saved.cards).filter((c) => c.ev?.unaided?.r === 1).length, 3, 'each answer reached the record as written on their own');
    // The teacher sees them.
    await s.p.goto(`${base}/class/${s.demo.classId}/lesson/${itemId}`);
    await s.p.locator('.deck-table').waitFor();
    // She has started, and her three written answers are there: opening her row says so.
    const mia = s.p.locator('.deck-table tbody tr.deck-one', { hasText: 'Mia' });
    const row = (await mia.innerText()).replace(/\s+/g, ' ');
    assert.match(row, /0 of 3/, row);
    await mia.click();
    const facts = (await s.p.locator('.deck-facts').innerText()).replace(/\s+/g, ' ');
    assert.match(facts, /Right on their own 3 cards/, facts);
    await on.close();
  },

  async '2 Offline for a while: late saves lose nothing, and the screen never waits for them'(s) {
    const itemId = await addDeckItem(s, 'Slow', deckOf('Slow', WORDS.map(([word, meaning]) => ({ word, meaning }))), { ways: ['flashcards', 'write'], who: 'individual', ask: 'back' });
    // Each save takes four seconds to arrive, as on a train.
    const p = await as(s, 'Leo', [{ op: 'set', path: `classes/${s.demo.classId}/deckProgress`, count: 99, delay: 4000 }], `/learn/${itemId}`);
    const uid = await uidOf(p);
    const t = Date.now();
    await writeAll(p, BY_MEANING);
    assert.ok(Date.now() - t < 20000, 'answering waited for the saves');
    assert.match(await legend(p), /3 still learning/);
    await p.waitForFunction(({ path }) => Object.values(JSON.parse(localStorage.getItem('mockfs') || '{}')[path]?.cards ?? {}).filter((c) => c.ev?.unaided?.r === 1).length === 3, { path: `classes/${s.demo.classId}/deckProgress/i_${itemId}_${uid}` }, { timeout: 30000 });
    await p.close();
  },

  async '3 A class copy without its media never asks about a card with nothing left to show'(s) {
    // A large set copied into the class: its pictures were left out (deck.trimmed). Two cards had only
    // a picture on the front; two have words.
    const cfg = { ...WHOLE, fields: [{ id: 'pic', name: 'Picture', type: 'image' }, ...WHOLE.fields], front: ['pic', 'word'], back: ['meaning'] };
    const deck = deckOf('Without pictures', [
      { pic: null, word: '', meaning: 'a suitcase' },
      { pic: null, word: '', meaning: 'a boarding pass' },
      { pic: null, word: 'take off', meaning: 'leave the ground' },
      { pic: null, word: 'look after', meaning: 'take care of' },
    ], cfg, { trimmed: true });
    const itemId = await addDeckItem(s, 'Without pictures', deck, { ways: ['flashcards', 'learn', 'write', 'test', 'match', 'review'], who: 'individual', ask: 'back' });
    const p = await as(s, 'Mia', null, `/learn/${itemId}`, { width: 390, height: 844 });
    if (process.env.FLASH_DEBUG) console.log(await p.evaluate((id) => { const fs = JSON.parse(localStorage.getItem('mockfs') || '{}'); return JSON.stringify({ uid: sessionStorage.getItem('mockuid'), item: Object.keys(fs).filter((k) => k.endsWith(id)), url: location.href }); }, itemId));
    await p.locator('.st-mode').first().waitFor();
    // The learner is told, in simple words, that two cards are left out.
    await p.getByText('2 cards have nothing to show here, so they’re left out.').waitFor();
    assert.match(await legend(p), /2 not started/, 'the cards left out still count');
    // Flashcards: only the two cards with words, never a blank card.
    await p.locator('.st-mode:has(strong:text-is("Flashcards"))').click();
    if (shots) await p.screenshot({ path: `${shots}/release-copy-without-media-flashcards-phone.png` });
    assert.equal((await p.locator('.fcp-n').innerText()).trim(), '1 of 2');
    await back(p);
    // Learn and Write ask only about the cards with words.
    for (const way of ['Learn', 'Write']) {
      await p.locator(`.st-mode:has(strong:text-is("${way}"))`).click();
      for (let n = 0; n < 4; n++) {
        const q = p.locator('.fl-card');
        if (!(await q.count())) break;
        assert.ok((await q.first().innerText()).trim().length > 0, `${way} asked about a card with nothing to show`);
        if (await p.getByRole('group', { name: 'Choose the answer' }).count()) await p.getByRole('group', { name: 'Choose the answer' }).getByRole('button').first().click();
        else { await p.getByLabel('Your answer').fill('x'); await p.getByRole('button', { name: 'Check', exact: true }).click(); }
        await p.getByRole('button', { name: 'Continue', exact: true }).click();
        if (await p.getByRole('button', { name: 'Next round' }).count()) break;
      }
      await back(p);
    }
    // Test asks about the two cards with words, and never shows an empty question.
    await p.locator('.st-mode:has(strong:text-is("Test"))').click();
    await p.getByRole('button', { name: 'Start the test', exact: true }).click();
    const qs = await p.locator('.st-tq').count();
    assert.ok(qs >= 1 && qs <= 2, `${qs} questions about 2 cards`);
    for (const txt of await p.locator('.st-tq').allInnerTexts()) assert.ok(txt.replace(/\d+ of \d+ · [A-Za-z ]+/, '').trim().length > 0, 'an empty question');
    await fits(p, 'a copy without media, in Test');
    await p.close();
    // The teacher's report counts the two cards, and says why the others are left out.
    await s.p.goto(`${base}/class/${s.demo.classId}/lesson/${itemId}`);
    await s.p.locator('.deck-table').waitFor();
    await s.p.getByText('2 cards are left out because one side is empty. The set is large, so its pictures and recordings weren’t copied. Open the set to check, then copy it again.').waitFor();
    assert.match((await s.p.locator('.deck-table tbody tr', { hasText: 'Mia' }).innerText()).replace(/\s+/g, ' '), /of 2\b/);
  },

  async '4 Long phrases fit every way to study, the set page and the teacher’s report, on a phone and a laptop'(s) {
    const long = 'to be at a loose end on a long wet Sunday afternoon when everybody else in the house has somewhere to be';
    const longer = 'to have nothing in particular to do and no plans at all, so that the hours feel slow and a little empty, and you wonder what to do next';
    const word = 'supercalifragilisticexpialidociously-unbelievable';
    const rows = [{ word: long, meaning: longer }, { word, meaning: 'a very long single word that has no spaces to break at' }, { word: 'take off', meaning: 'leave the ground' }, { word: 'give up', meaning: longer + ' ' + longer }];
    const deck = deckOf('Long phrases', rows);
    const itemId = await addDeckItem(s, 'Long phrases', deck, { ways: ['flashcards', 'learn', 'write', 'test', 'match', 'review'], who: 'individual', ask: 'back' });
    for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      const p = await as(s, 'Mia', null, `/learn/${itemId}`, vp);
      await p.locator('.st-mode').first().waitFor();
      await fits(p, `${vp.width} the ways to study`);
      const open = async (way) => { await p.locator(`.st-mode:has(strong:text-is("${way}"))`).click(); await p.waitForTimeout(300); };
      await open('Flashcards');
      await fits(p, `${vp.width} Flashcards, front`);
      if (shots && vp.width === 390) await p.screenshot({ path: `${shots}/release-long-phrase-flashcards-phone.png`, fullPage: true });
      await p.keyboard.press(' ');
      await p.waitForTimeout(500);
      await fits(p, `${vp.width} Flashcards, back`);
      await back(p);
      await open('Learn');
      await fits(p, `${vp.width} Learn, choices`);
      if (shots && vp.width === 390) await p.screenshot({ path: `${shots}/release-long-phrase-learn-phone.png`, fullPage: true });
      await p.getByRole('group', { name: 'Choose the answer' }).getByRole('button').first().click();
      await fits(p, `${vp.width} Learn, feedback`);
      await back(p);
      await open('Write');
      await p.getByLabel('Your answer').fill(long.slice(0, 60));
      await p.getByRole('button', { name: 'Check', exact: true }).click();
      await fits(p, `${vp.width} Write, feedback`);
      await back(p);
      await open('Test');
      await p.getByRole('button', { name: 'Start the test', exact: true }).click();
      await fits(p, `${vp.width} Test`);
      await p.getByRole('button', { name: 'Check my answers', exact: true }).click();
      await fits(p, `${vp.width} Test, marked`);
      await back(p);
      await open('Match');
      await p.getByRole('button', { name: 'Start', exact: true }).click();
      await fits(p, `${vp.width} Match`);
      if (shots && vp.width === 390) await p.screenshot({ path: `${shots}/release-long-phrase-match-phone.png`, fullPage: true });
      await back(p);
      await open('Review');
      // The card answered in Learn is due now; the others are new, offered apart.
      if (!(await p.getByRole('button', { name: 'Show the answer', exact: true }).count())) await p.getByRole('button', { name: /new card/ }).click();
      await p.getByRole('button', { name: 'Show the answer', exact: true }).click();
      await fits(p, `${vp.width} Review`);
      await p.close();
    }
    // The teacher's report and the class average for each word, with a long phrase in it.
    await s.p.setViewportSize({ width: 390, height: 844 });
    await s.p.goto(`${base}/class/${s.demo.classId}/lesson/${itemId}`);
    await s.p.locator('.deck-table').waitFor();
    await fits(s.p, 'the teacher’s report on a phone');
    await s.p.setViewportSize({ width: 1440, height: 900 });
  },
};

const server = await up();
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
const failed = [];
try {
  for (const [name, run] of Object.entries(cases)) {
    if (only && !name.toLowerCase().includes(only)) continue;
    const s = await teacher(browser);
    try {
      await run(s);
      if (s.errors.length) throw Error(s.errors.splice(0).join('\n'));
      console.log('ok   ' + name);
    } catch (e) {
      failed.push(name);
      console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n').slice(0, 3).join('\n     '));
      if (process.env.FLASH_DEBUG) for (const [i, pg] of s.ctx.pages().entries()) await pg.screenshot({ path: `${process.env.FLASH_DEBUG}/release-fail-${i}.png` }).catch(() => {});
    } finally {
      await s.ctx.close();
    }
  }
} finally {
  await browser.close();
  if (server) process.kill(-server.pid);
}
console.log(failed.length ? `\n${failed.length} failed` : '\nFlashcard release checks: every case passed.');
process.exit(failed.length ? 1 : 0);
