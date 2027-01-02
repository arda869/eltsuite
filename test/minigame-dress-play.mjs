// Formatting and pictures in a minigame's words: typed and added by a teacher in a lesson, never printed, and seen by a learner who plays it.
// A journey of test/smoke.mjs. On its own, with the test dev server running:
//   BASE_URL=http://localhost:5197 node test/minigame-dress-play.mjs
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { learner, lesson, runJourneys, until } from './minigame-play.mjs';

const ATTRS = (p) => p.locator('.task-editor .ProseMirror').first().evaluate((el) => { let out = null; el.editor.state.doc.descendants((n) => { if (n.type.name === 'miniGame') out = n.attrs.mini; }); return JSON.parse(JSON.stringify(out)); });
/** A simple drawing of a house, as a file. */
const house = async (p) => Buffer.from((await p.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 480; c.height = 360; const g = c.getContext('2d'), box = (f, ...r) => { g.fillStyle = f; g.fillRect(...r); };
  box('#cfe6f2', 0, 0, 480, 360); box('#8fbf7f', 0, 280, 480, 80); box('#f2d9a6', 140, 150, 200, 150); g.fillStyle = '#b4532f'; g.beginPath(); g.moveTo(110, 155); g.lineTo(240, 60); g.lineTo(370, 155); g.fill(); box('#7a4a2b', 220, 215, 44, 85); box('#6fa8c9', 160, 180, 40, 40); box('#6fa8c9', 282, 180, 40, 40);
  return c.toDataURL('image/png').split(',')[1];
})), 'base64');

export async function dressed({ ctx, p: T, demo: d }, BASE, { shots } = {}) {
  const snap = (p, name) => (shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null);
  await lesson(T, d, BASE, [{ id: 'dash', title: 'Going home', game: 'track', way: 'individual', words: [['saw | seed', 'We … a film last night.'], ['', '']] }], { teach: false });
  await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Editing/ }).click();
  await T.locator('.lesson-task-surface').first().waitFor();
  if (await T.locator('.lesson-task-surface:not(.is-editing)').count()) await T.getByRole('button', { name: 'Edit task', exact: true }).click();
  await T.locator('.lesson-task-surface.is-editing .task-editor .mini').first().click();
  const side = T.locator('.mini-words'); await side.waitFor();
  // Typed as before, one row for each line. A click only puts the cursor there: nothing moves.
  const field = (n) => side.getByLabel(n, { exact: true }), top = (n) => field(n).evaluate((e) => Math.round(e.getBoundingClientRect().top));
  // Measured once the fields are drawn: until then the one found may be the one the editor is about to put its own in place of.
  await until(T, 'the fields are not drawn', async () => (await top('Answer 2')) > 0);
  // The words are under the games to choose from: the row is brought into view first, as the teacher does.
  await field('Answer 2').scrollIntoViewIfNeeded(); await T.waitForTimeout(300);
  const was = await top('Answer 2'); await field('Answer 2').click(); assert.equal(await top('Answer 2'), was, 'a click moves the row');
  await T.keyboard.type('went | goed'); await T.keyboard.press('Enter'); await T.keyboard.type('She … home early.');
  await until(T, 'the words are not kept', async () => { const i = (await ATTRS(T)).items[1]; return i.w === 'went | goed' && i.c === 'She … home early.' && !i.rich; });
  // “early” in bold, from the same row of tools the lesson has.
  await field('Question or clue 2').press('End'); await T.keyboard.press('ArrowLeft'); for (let i = 0; i < 5; i++) await T.keyboard.press('Shift+ArrowLeft'); await T.waitForTimeout(200);
  await T.locator('.lesson-tools-row').first().getByRole('button', { name: 'Bold', exact: true }).click();
  await until(T, 'the formatting is not kept beside the words', async () => { const i = (await ATTRS(T)).items[1]; return i.c === 'She … home early.' && JSON.stringify(i.rich?.c ?? '').includes('"bold"'); });
  await snap(T, 'dress-fields');
  // A picture for the question, from the one picture window, with what it shows.
  await side.getByRole('button', { name: 'Add a picture of question or clue 2', exact: true }).click();
  const win = T.getByRole('dialog', { name: 'Picture of question or clue 2' }); await win.waitFor(); await win.getByLabel('What the picture shows').fill('A small house with a red roof');
  await win.getByRole('tab', { name: 'Upload' }).or(win.getByRole('button', { name: 'Upload', exact: true })).first().click();
  await win.locator('input[type=file]').setInputFiles({ name: 'house.png', mimeType: 'image/png', buffer: await house(T) }); await win.waitFor({ state: 'detached' });
  await until(T, 'the picture is not kept', async () => { const i = (await ATTRS(T)).items[1]; return /^media:/.test(i.cp?.[0] ?? '') && i.about?.c0?.alt === 'A small house with a red roof' && i.rich?.c; });
  await side.getByRole('button', { name: 'Change the picture of question or clue 2', exact: true }).locator('img').waitFor(); await snap(T, 'dress-picture');
  // Bold on one answer only would point at it, so the teacher is told.
  // The field is written in once it has its editor: only then is Home for it, and four letters are marked, not all of them.
  await field('Answer 2').click(); await until(T, 'the answer has no editor', () => field('Answer 2').evaluate((e) => !e.classList.contains('cf-still') && e.contains(document.activeElement)));
  await T.keyboard.press('Home'); for (let i = 0; i < 4; i++) await T.keyboard.press('Shift+ArrowRight');
  assert.equal(await T.evaluate(() => String(getSelection()).length), 4, 'the four letters are not the ones marked');
  await T.waitForTimeout(200); // The browser tells the editor of a new selection a moment later; nobody presses Ctrl+B sooner.
  await T.keyboard.press('Control+b'); await side.getByText('Format every answer here', { exact: false }).waitFor(); await T.keyboard.press('Control+b'); await side.getByText('Format every answer here', { exact: false }).waitFor({ state: 'detached' });
  await until(T, 'the task is not saved', () => T.evaluate((k) => { const t = JSON.parse(localStorage.mockfs)[k]; return /"cp"/.test(JSON.stringify(t.content)) && /"bold"/.test(JSON.stringify(t.content)); }, `classes/${d.classId}/items/${d.itemId}/tasks/dash`));
  // A minigame doesn't print: the sheet says Game 1, and the lesson's QR code opens it.
  await T.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click(); await T.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Print…', exact: true }).click();
  await T.getByRole('dialog', { name: 'Worksheet' }).waitFor();
  const sheet = async () => { for (const f of T.frames().slice(1)) { const got = await f.evaluate(() => { const text = document.body.innerText; return /Game 1/.test(text) && { text, pictures: document.querySelectorAll('img[alt="A small house with a red roof"]').length }; }).catch(() => null); if (got) return got; } return null; };
  let paper; await until(T, 'the sheet does not say Game 1', async () => { paper = await sheet(); return !!paper; });
  assert.equal(paper.pictures, 0, 'the game’s picture is on paper'); assert.doesNotMatch(paper.text, /went|home early/, 'the game’s words are on paper'); await snap(T, 'dress-paper');
  await T.keyboard.press('Escape'); await T.getByRole('dialog', { name: 'Worksheet' }).waitFor({ state: 'detached' });
  // A learner sees both, and their answer is the plain word.
  await T.locator('.mode-btn').click(); await T.getByRole('menuitemradio', { name: /Teaching/ }).click(); await T.locator('.live-panel').waitFor();
  const L = await learner(ctx, BASE, d, 'Mia', 'dash', { width: 390, height: 844 }), plate = L.locator('.mini-plate');
  await L.locator('.mini-go').click(); await plate.getByText('We', { exact: false }).waitFor();
  assert.equal(await plate.locator('img').count(), 0, 'the plain question has no picture'); await L.locator('.mini-choices button', { hasText: 'saw' }).click();
  await plate.locator('img').waitFor({ timeout: 60000 }); assert.equal(await plate.locator('strong, b:not(.mini-said)').innerText(), 'early'); assert.equal(await plate.getByRole('button', { name: /A small house with a red roof/ }).count(), 1, 'the picture is not described');
  await snap(L, 'dress-learner'); await L.locator('.mini-choices button', { hasText: 'goed' }).click();
  await until(T, 'the answer is not there for the teacher', () => T.evaluate((c) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.startsWith(c) && JSON.stringify(v).includes('goed')), `classes/${d.classId}/`)); await L.close();
}

export const dressJourneys = { 'Minigames: a formatted word and a picture, made in a lesson, played by a learner and never printed': dressed };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await runJourneys(dressJourneys);
