// The correction codes stay beside the writing while a teacher marks it: choose words, press a code.
// Journeys of test/smoke.mjs. CODE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.CODE_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.CODE_SHOTS}/codes-${name}.png` }); } };
const STORY = 'Last summer I have gone to Japan with my cousin. We wanted to visit Kyoto, but we took the wrong train. It surprised me because the trains was very quiet and nobody spoke to us. After two hours we arrived in a small town near the sea.';

async function codes(s, BASE, axe) {
  const { p: T, ctx, demo: d } = s, C = `classes/${d.classId}`;
  const write = (attrs) => ({ kind: 'task', title: 'A journey', instructions: 'Think of a journey you remember well.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w', minWords: 0, points: 10, rubric: 'none', criteria: [], ...attrs } }] } });
  // Two lessons of one task each: the first marked out of ten, the second with a mark for each criterion.
  await T.evaluate(({ C, of, all }) => { const fs = JSON.parse(localStorage.mockfs); for (const [id, title, t] of all) { const at = `${C}/items/${id}`; fs[at] = { ...fs[`${C}/items/${of}`], title, type: 'lesson', order: 97, hidden: false, locked: false, topicId: null, schedule: null, taskCount: 1, work: null }; fs[`${at}/tasks/${id}-t`] = t; fs[`${at}/tasks/${id}-t/private/key`] = {}; } localStorage.mockfs = JSON.stringify(fs); },
    { C, of: d.itemId, all: [['plain', 'A journey', write({})], ['scored', 'A second journey', write({ criteria: [{ name: 'Task', max: 5 }, { name: 'Language', max: 5 }], rubric: 'custom' })]] });
  const M = await ctx.newPage(); await M.goto(`${BASE}/dev.html?as=Mia`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  for (const id of ['plain', 'scored']) { await M.goto(`${BASE}/learn/${id}`); await M.locator('.writing-q textarea').fill(STORY); await M.getByRole('button', { name: 'Hand in', exact: true }).click(); await M.waitForTimeout(1500); }
  await M.close();
  // What the learner has, and what the teacher is still putting on (only teachers can read examMarks).
  const notes = (from) => T.evaluate(([C, from]) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(`${C}/${from}/`)).flatMap(([, a]) => (from === 'annotations' ? [a] : a.given?.['the notes']?.notes ?? [])).map((a) => `${a.kind}${a.code ? ' ' + a.code : ''}: ${a.quote}${a.replies?.[0]?.text ? ' (' + a.replies[0].text + ')' : ''}`).sort(), [C, from]);
  const has = (from, want) => until(T, `${from} ${want}`, async () => { const n = await notes(from); return JSON.stringify(n) === JSON.stringify([...want].sort()) || n; });
  // Until Done each one is kept as the teacher's own, and the learner has none of them.
  const kept = async (want) => { await has('examMarks', want); await has('annotations', []); };
  const open = async (title) => { await T.goto(`${BASE}/class/${d.classId}?tab=reports`); await T.getByRole('tab', { name: /^To mark/ }).click({ timeout: 60000 }); await T.locator('.rp-marks button').filter({ hasText: title }).first().click(); await T.locator('.wn .am-text').first().waitFor(); await T.waitForTimeout(700); };
  await T.setViewportSize({ width: 1280, height: 900 }); await open('A journey');

  const words = T.locator('.wn .am-text').first(), all = T.getByRole('group', { name: 'Correction codes' }), code = (name) => all.getByRole('button', { name, exact: true }), chosen = () => T.evaluate(() => getSelection().toString());
  // Dragged with the mouse, as a teacher does.
  const choose = async (quote) => {
    const [a, b] = await words.evaluate((el, quote) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const i = n.data.indexOf(quote); if (i < 0) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + quote.length); const all = [...r.getClientRects()], a = all[0], b = all.at(-1); return [[a.left + 1, a.top + a.height / 2], [b.right - 1, b.top + b.height / 2]]; } }, quote);
    await T.mouse.move(...a); await T.mouse.down(); await T.mouse.move(...b, { steps: 6 }); await T.mouse.up(); await until(T, `${quote} is chosen`, async () => (await chosen()).trim() === quote || chosen());
  };
  // The codes are there before anything is chosen, each with its meaning; a press then adds nothing and says what to do.
  await all.waitFor(); assert.equal(await all.getByRole('button').count(), 12); assert.match(await all.innerText(), /T\s*Tense[\s\S]*WW\s*Wrong word[\s\S]*Highlight/);
  const seen = await all.getByRole('button').evaluateAll((l) => l.every((b) => { const r = b.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.bottom < innerHeight && b.contains(t) && b.scrollWidth <= b.clientWidth + 1; })); assert.ok(seen, 'a code is out of sight, covered or cut');
  await pic(T, 'before'); await axe(T, 'Marking with the codes beside the writing');
  // They say they are off until words are chosen, so the press is forced.
  await code('Tense').click({ force: true }); await T.getByText('Select words first, then press a code.').waitFor(); await T.getByRole('button', { name: 'Comment on these words' }).click({ force: true }); assert.equal(await T.locator('.cx-foot, .cx-talk.is-new').count(), 0); await T.waitForTimeout(500); await kept([]);

  // Words, then a code: one press. Undo takes it back.
  await choose('have gone'); await pic(T, 'chosen'); await T.waitForTimeout(600); await kept([]); // choosing alone adds nothing
  await code('Tense').click(); await T.locator('.am-coded', { hasText: 'have gone' }).waitFor(); await kept(['code T: have gone']); await pic(T, 'given');
  const undo = T.locator('.undo-toast'); await undo.getByText('Put T on “have gone”.').waitFor(); await undo.getByRole('button', { name: 'Undo' }).click(); await kept([]); assert.equal(await T.locator('.am-coded').count(), 0);
  await choose('have gone'); await code('Tense').click(); await choose('was'); await code('Agreement (he goes, they go)').click(); await choose('nobody spoke to us'); await code('Highlight the words').click(); await kept(['code T: have gone', 'code Agr: was', 'highlight: nobody spoke to us']);
  // A comment on the words.
  await choose('wrong train'); await T.getByRole('button', { name: 'Comment on these words' }).click(); const box = T.getByRole('textbox', { name: 'Write a comment' }); await box.fill('Nice detail.'); await T.keyboard.press('Enter');
  const three = ['code T: have gone', 'code Agr: was', 'highlight: nobody spoke to us', 'comment: wrong train (Nice detail.)']; await kept(three);

  // The same with the keyboard alone: words with the arrows, Enter to the codes, the arrows between them, back to the words.
  await words.focus(); await T.keyboard.press('Home'); assert.equal(await chosen(), 'Last'); await T.keyboard.press('ArrowRight'); await T.keyboard.press('Shift+ArrowRight'); assert.equal(await chosen(), 'summer I');
  await T.keyboard.press('Enter'); const on = () => T.evaluate(() => document.activeElement.getAttribute('aria-label')); await until(T, 'Press Enter to go to the codes', async () => !!(await on()) && !!(await T.evaluate(() => !!document.activeElement.closest('.mk-codes-all'))));
  for (let n = 0; n < 12 && (await on()) !== 'Tense'; n++) await T.keyboard.press('ArrowLeft'); assert.equal(await on(), 'Tense'); assert.equal(await chosen(), 'summer I', 'the words stay chosen');
  await T.keyboard.press('ArrowDown'); assert.equal(await on(), 'Wrong word'); await T.keyboard.press('ArrowRight'); assert.equal(await on(), 'Spelling'); await T.waitForTimeout(400); await kept(three); await pic(T, 'keyboard');
  await T.keyboard.press('Enter'); await kept([...three, 'code Sp: summer I']); assert.equal(await T.evaluate(() => document.activeElement.classList.contains('am-text')), true, 'back at the words');
  // Escape lets the words go and leaves the window open.
  await T.keyboard.press('End'); assert.equal(await chosen(), 'sea'); await T.keyboard.press('Escape'); assert.equal(await chosen(), ''); assert.ok(await words.isVisible());

  // A learner's long writing: the codes stay in sight as the page moves. With a rubric there are only the codes themselves.
  const done = () => T.getByRole('dialog').getByRole('button', { name: /^(Next|Done)$/ }).click();
  await done(); await has('annotations', [...three, 'code Sp: summer I']); await has('examMarks', []);
  await T.setViewportSize({ width: 1280, height: 700 }); await open('A second journey'); await all.waitFor(); assert.doesNotMatch(await all.innerText(), /Tense/); await code('Tense').scrollIntoViewIfNeeded(); await pic(T, 'rubric');
  await choose('have gone'); await code('Tense').click(); await has('examMarks', ['code T: have gone']); await has('annotations', [...three, 'code Sp: summer I']); await done(); await has('annotations', [...three, 'code Sp: summer I', 'code T: have gone']);
}

export const markingCodeJourneys = { 'Marking codes: always beside the writing, one press after choosing words, with Undo and by keyboard': codes };
