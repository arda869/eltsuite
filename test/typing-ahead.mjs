// Fast typing never loses a letter: Enter and Tab go on to the next box, or to a new row, and the very next letters go
// in it. The keys are sent at their own pace, as a person's are, without waiting for the page. Used by test/smoke.mjs.
import assert from 'node:assert/strict';

const GAP = 45;
/** Presses each key when its time comes, whether or not the page has dealt with the one before. */
export async function typeAhead(p, ...keys) {
  const all = [];
  for (const k of keys) { all.push(p.keyboard.press(k)); await new Promise((r) => setTimeout(r, GAP)); }
  await Promise.all(all);
}
const row = (...words) => words.flatMap((w) => [...w, 'Enter']);
const boxes = (p) => p.evaluate(() => [...document.querySelectorAll('.mini-words [data-part]')].map((x) => x.innerText.trim()));
async function same(p, read, want, say) {
  let got; for (let i = 0; i < 40; i++) { got = await read(); if (JSON.stringify(got) === JSON.stringify(want)) return; await p.waitForTimeout(250); }
  assert.deepEqual(got, want, say);
}

// A new game opens with sample words; the typing starts from empty boxes.
const fresh = async (p) => { await p.getByRole('button', { name: 'Clear the samples', exact: true }).click(); await p.locator('.mini-sample').waitFor({ state: 'detached' }); };

export async function typingAhead(s, base) {
  const { p } = s; await p.setViewportSize({ width: 1440, height: 900 });
  // A minigame's words and clues: more rows than it starts with.
  await p.goto(base + '/minigames'); await p.locator('.mk-cards').getByRole('button', { name: /^Maze run/ }).click(); await p.waitForURL('**/doc/*');
  await fresh(p);
  await p.getByRole('button', { name: 'Add words', exact: true }).click(); await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Word 1');
  const words = ['lamp', 'light', 'desk', 'work', 'shelf', 'books', 'rug', 'floor', 'mirror', 'face', 'sofa', 'sit', 'bed', 'sleep'];
  await typeAhead(p, ...row(...words)); await same(p, () => boxes(p), [...words, '', ''], 'every letter of the words and clues is there');
  // Questions with four answers each.
  await p.goto(base + '/minigames'); await p.getByRole('button', { name: '+ New minigame', exact: true }).click(); await p.getByRole('menuitem', { name: /^Top prize/ }).click(); await p.waitForURL('**/doc/*');
  await fresh(p);
  await p.locator('.mini-quiz-rows [data-part]').first().click(); await p.waitForFunction(() => document.activeElement?.closest('.mini-quiz-rows .instr-editor:not(.cf-still)'));
  const quiz = ['ask', 'right', 'one', 'two', 'three']; for (let i = 0; i < 4; i++) await typeAhead(p, ...row(...quiz));
  await same(p, () => boxes(p), [...quiz, ...quiz, ...quiz, ...quiz, '', '', '', '', ''], 'every letter of the questions is there');
  // A new set of flashcards: Tab goes to the new card's meaning and example, whatever the card's saving takes.
  await p.goto(base + '/flashcards'); await p.getByRole('button', { name: /^Blank set/ }).click(); await p.waitForURL('**/doc/*');
  const id = p.url().split('/doc/')[1].split(/[?#]/)[0];
  const cards = () => p.evaluate((id) => { const fs = JSON.parse(localStorage.getItem('mockfs')), at = `sharedDocs/${id}/cards/`, plain = (v) => v ?? ''; return Object.entries(fs).filter(([k]) => k.startsWith(at)).map(([, c]) => c).sort((a, b) => a.order - b.order).map((c) => Object.values(c.f).map(plain).filter((x) => /^[a-z]+$/.test(x) && !['noun', 'verb'].includes(x)).join(' ')); }, id);
  await p.getByLabel('Type a word').first().click();
  await typeAhead(p, ...row('lamp', 'desk'), ...'mirror', 'Tab', ...'see', 'Tab', ...'look', 'Enter', ...row('next'));
  await same(p, async () => (await cards()).map((x) => x.split(' ')[0]), ['lamp', 'desk', 'mirror', 'next'], 'each word is a card, with none of its letters gone');
  const mirror = p.locator('.fl-row', { hasText: 'mirror' }); await mirror.getByText('see', { exact: true }).waitFor(); await mirror.getByText('look', { exact: true }).waitFor();
  // From word to word in cards that are there already.
  await p.locator('.fl-row .fl-t.is-word').first().click(); await p.waitForFunction(() => document.activeElement?.closest('.fl-row .instr-editor'));
  await typeAhead(p, 'End', ...'s', 'Enter', ...'tops', 'Enter', ...'es', 'Tab', ...'n', 'Enter', ...'x');
  await same(p, () => p.locator('.fl-row .is-word').evaluateAll((l) => l.map((e) => (e.matches("input") ? e.value : e.innerText).trim())), ['lamps', 'desktops', 'mirrores', 'nextx', ''], 'the letters go on the word the cursor went to');
  return s;
}
