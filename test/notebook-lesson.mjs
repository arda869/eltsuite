// The class notebook inside a lesson, in a real browser against stand-ins for Firebase: the button, learners
// following the teacher there and back, the teacher's pointer, and others' cursors and selected text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { demoReady } from './demo-ready.mjs';

const BASE = process.env.SMOKE_BASE_URL || 'http://localhost:5980', SHOTS = process.env.SHOTS;
const browser = await chromium.launch({ args: ['--process-per-site'] }); // see notebook.mjs
const errors = [];
async function open(context, path) {
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(String(e.stack || e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|collab Error: PERMISSION_DENIED/.test(m.text())) errors.push(m.text()); });
  if (path.includes('seed')) { await demoReady(p, BASE + path); return p; }
  await p.goto(BASE + path);
  await p.waitForFunction(() => window.__mockDone, null, { timeout: 60000 });
  return p;
}
const axeJs = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const axe = async (p, name) => {
  await p.addScriptTag({ content: axeJs });
  await p.waitForTimeout(400);
  const bad = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(', ')}`));
  assert.deepEqual(bad, [], name);
};
const shot = async (p, name) => { if (SHOTS) { await p.bringToFront(); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  context.setDefaultTimeout(30000);
  const t = await open(context, '/?seed');
  const { classId, itemId } = await t.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await t.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
  const button = (p) => p.getByRole('button', { name: /^Notebook/ }).first();
  await button(t).waitFor({ timeout: 60000 });
  await t.evaluate(() => { document.querySelector('main.task-frame').dataset.same = 'yes'; });

  // Editing: the lesson's own section, in the place of the task, and back.
  await button(t).click();
  await t.locator('.cnb-lesson .cnb-sheet').waitFor({ timeout: 60000 });
  assert.equal(await t.locator('.cnb-section').count(), 0, 'only this lesson’s pages');
  assert.equal(await t.locator('main.task-frame').isVisible(), false);
  const box = await t.locator('.cnb-sheet').boundingBox();
  await t.mouse.click(box.x + 80, box.y + 160);
  await t.keyboard.type('Have you ever been to Rome?');
  if (SHOTS) for (const [x, y, lines] of [[80, 220, ['Use it for things that happened at some time before now.', 'Never say when: I’ve been there last year.']], [80, 330, ['a stopover', 'to miss a connection', 'jet lag']]]) {
    await t.mouse.click(box.x + x, box.y + y); for (const l of lines) { await t.keyboard.type(l); if (l !== lines.at(-1)) await t.keyboard.press('Enter'); }
  }
  await t.getByRole('button', { name: 'Add a page' }).click();
  await t.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 2);
  await t.locator('.cnb-page').first().click();
  await t.locator('.cnb-note', { hasText: 'Rome' }).waitFor();
  // The pane at the right has the page's settings, not the task's, and no task looks open.
  const pane = t.getByRole('complementary', { name: 'Page settings' });
  await pane.getByRole('heading', { name: 'Who can write' }).waitFor();
  assert.equal(await t.getByText('Interaction', { exact: true }).count(), 0);
  assert.equal(await t.locator('.task-list .task-row.on').count(), 0);
  await pane.getByRole('button', { name: 'Ruled lines' }).click();
  await t.locator('.cnb-sheet.is-ruled').waitFor();
  await pane.getByRole('button', { name: 'Who can write: Everyone' }).click();
  await t.getByRole('option', { name: /Only teachers/ }).click();
  await t.locator('.cnb-page', { hasText: 'Learners can only read' }).waitFor();
  await pane.getByRole('button', { name: 'Who can write: Only teachers' }).click();
  await t.getByRole('option', { name: /Everyone/ }).click();
  await t.locator('.cnb-page', { hasText: 'Learners can only read' }).waitFor({ state: 'detached' });
  await axe(t, 'The notebook in a lesson, teacher');
  await shot(t, 'lesson-editing');
  await t.getByRole('button', { name: 'Back to the task' }).last().click();
  assert.equal(await t.locator('main.task-frame').getAttribute('data-same'), 'yes', 'the task was never taken away');
  assert.ok(await t.locator('main.task-frame').isVisible());
  await t.waitForFunction(() => document.activeElement?.classList.contains('cnb-open'));
  assert.equal(await t.locator('.task-list .task-row.on').count(), 1);

  // A learner opens it from their lesson.
  const m = await open(context, `/learn/${itemId}?as=Mia`);
  await m.goto(`${BASE}/learn/${itemId}`);
  await button(m).waitFor({ timeout: 60000 });
  await button(m).click();
  await m.locator('.cnb-note', { hasText: 'Rome' }).waitFor({ timeout: 60000 });
  await button(m).click();
  await m.locator('.cnb-lesson').waitFor({ state: 'detached' });

  // While teaching, the notebook is with the other tools, in the pane's Tools tab.
  const notebookTool = async () => { await t.locator('.live-panel').getByRole('tab', { name: 'Tools', exact: true }).click(); await button(t).click(); };

  // Teaching, not syncing: the learner isn't moved, and sees that the teacher is there.
  await t.bringToFront();
  await t.getByRole('button', { name: 'Teach live', exact: true }).first().click();
  const sync = t.locator('.tb-sync');
  // Follow me is on at the start of a lesson.
  await t.locator('.tb-sync[aria-pressed="true"]').click();
  await t.locator('.tb-sync[aria-pressed="false"]').waitFor();
  await notebookTool();
  await t.locator('.cnb-lesson .cnb-sheet').waitFor();
  await m.getByRole('button', { name: 'Notebook. Your teacher has it open' }).waitFor();
  assert.equal(await m.locator('.cnb-lesson').count(), 0);
  await m.mouse.move(600, 840);
  // Syncing: they come to the same page, go from page to page with the teacher, and back to the task.
  await sync.click();
  await m.locator('.cnb-note', { hasText: 'Rome' }).waitFor();
  await t.locator('.live-panel').getByRole('tab', { name: 'Page', exact: true }).click();
  await t.getByRole('heading', { name: 'This page' }).waitFor();
  assert.equal(await t.getByText('This task has no questions.').count(), 0);
  await m.getByText(/^Your teacher moved the class to the page/).waitFor({ state: 'attached' });
  await axe(m, 'The notebook in a lesson, learner');
  await shot(t, 'follow-teacher'); await shot(m, 'follow-learner');
  await t.bringToFront(); await t.locator('.cnb-page').nth(1).click();
  await m.waitForFunction(() => document.querySelectorAll('.cnb-page')[1]?.classList.contains('on') && !document.querySelector('.cnb-note'));
  assert.ok(await m.locator('.cnb-page').first().isDisabled());
  await t.locator('.cnb-page').first().click();
  await m.locator('.cnb-note', { hasText: 'Rome' }).waitFor();
  await notebookTool();
  await m.locator('.cnb-lesson').waitFor({ state: 'detached' });
  assert.ok(await m.locator('main.task-frame').isVisible());
  await notebookTool();
  await m.locator('.cnb-note', { hasText: 'Rome' }).waitFor();

  // The pointer: seen in the same place on the page, away again with Escape, and nothing kept.
  await t.bringToFront();
  await t.getByRole('button', { name: 'Pointer', exact: true }).click();
  const note = await t.locator('.cnb-note').first().boundingBox();
  const pinks = (p) => p.evaluate(() => {
    const c = document.querySelector('canvas.cnb-laser'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, k = c.width / c.clientWidth;
    let n = 0, x = 0, y = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] > 100 && d[i + 3] > 240) { n++; x += (i / 4) % c.width; y += Math.floor(i / 4 / c.width); }
    if (!n) return null;
    const s = document.querySelector('.cnb-sheet').getBoundingClientRect(), r = c.getBoundingClientRect(), w = document.querySelector('.cnb-note').offsetWidth / document.querySelector('.cnb-note').getBoundingClientRect().width;
    return { x: (r.x + x / n / k - s.x) * w, y: (r.y + y / n / k - s.y) * w };
  });
  await t.mouse.move(note.x + 20, note.y + 90);
  await t.mouse.move(note.x + 200, note.y + 30, { steps: 14 });
  await m.bringToFront(); await t.waitForTimeout(500);
  const there = await pinks(m);
  assert.ok(there, 'the learner sees the dot');
  const s = await t.locator('.cnb-sheet').boundingBox();
  assert.ok(Math.abs(there.x - (note.x + 200 - s.x)) < 4 && Math.abs(there.y - (note.y + 30 - s.y)) < 4, `the same place: ${JSON.stringify(there)} and ${note.x + 200 - s.x}, ${note.y + 30 - s.y}`);
  if (SHOTS) {
    for (const [p, name] of [[t, 'pointer-teacher'], [m, 'pointer-learner']]) {
      await p.bringToFront();
      await t.mouse.move(note.x + 60, note.y + 120); await t.mouse.move(note.x + 230, note.y + 34, { steps: 10 });
      const wag = (async () => { for (let i = 0; i < 40; i++) { await t.mouse.move(note.x + 150 + Math.cos(i / 4) * 90, note.y + 60 + Math.sin(i / 4) * 30); await t.waitForTimeout(25); } })();
      await p.waitForTimeout(600); await p.screenshot({ path: `${SHOTS}/${name}.png` }); await wag;
    }
  }
  // It fades when it stops.
  await m.bringToFront(); await m.waitForTimeout(3400);
  assert.equal(await pinks(m), null, 'it fades when it stops');
  // Where a learner's screen doesn't reach, an arrow says where it is.
  await m.setViewportSize({ width: 1360, height: 420 });
  await t.bringToFront(); await t.mouse.move(note.x + 200, note.y + 420, { steps: 4 });
  await m.bringToFront();
  await m.getByRole('button', { name: /is pointing here$/ }).waitFor();
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/pointer-off-screen.png` });
  await m.setViewportSize({ width: 1360, height: 860 });
  await t.bringToFront(); await t.keyboard.press('Escape');
  assert.equal(await t.getByRole('button', { name: 'Pointer', exact: true }).getAttribute('aria-pressed'), 'false');
  assert.ok(await t.locator('.cnb-lesson').isVisible(), 'Escape only puts the pointer away');
  assert.equal(await t.evaluate(() => /notebookPoint[^}]*"p":/.test(JSON.stringify({ ...localStorage }).replaceAll('\\', ''))), false, 'nothing is kept');
  assert.equal(await m.getByRole('button', { name: 'Pointer', exact: true }).count(), 0);

  // Selected text, in the learner's colour, and their first name for a moment.
  await m.bringToFront();
  await m.locator('.cnb-note .ProseMirror').first().click();
  await m.keyboard.press('Control+End'); await m.keyboard.type(' Yes');
  await t.bringToFront();
  const label = t.locator('.cnb-caret .collaboration-cursor__label');
  await label.waitFor({ state: 'attached' });
  assert.doesNotMatch((await label.textContent()), /\s/);
  await t.waitForTimeout(200);
  await shot(t, 'name-writing');
  await t.waitForTimeout(2900);
  assert.equal(await label.evaluate((el) => getComputedStyle(el).opacity), '0');
  await m.bringToFront(); await m.keyboard.press('Control+Shift+ArrowLeft'); await m.keyboard.press('Control+Shift+ArrowLeft'); await m.keyboard.press('Control+Shift+ArrowLeft');
  await t.bringToFront();
  const theirs = t.locator('.cnb-theirs').first(); await theirs.waitFor();
  assert.notEqual(await theirs.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  await shot(t, 'selected-text');
  if (SHOTS) { await t.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await shot(t, 'selected-text-dark'); await t.evaluate(() => { document.documentElement.dataset.theme = 'light'; }); }

  // Sync goes off: the learner stays, and may go back. The lesson ends: nothing is left saying the teacher is there.
  await sync.click();
  await m.bringToFront(); await m.waitForTimeout(300);
  assert.equal(await m.locator('.cnb-lesson').count(), 1);
  await button(m).click();
  await m.locator('.cnb-lesson').waitFor({ state: 'detached' });

  // The bin, from inside the lesson: only what was deleted from its own section, for teachers.
  assert.equal(await m.getByRole('button', { name: 'Bin', exact: true }).count(), 0);
  await t.bringToFront();
  await t.locator('.cnb-pages li').nth(1).hover(); await t.locator('.cnb-pages .cnb-more').nth(1).click();
  await t.getByRole('menuitem', { name: 'Delete page' }).click();
  await t.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 1);
  await t.locator('.cnb-pages').getByRole('button', { name: 'Bin', exact: true }).click();
  await t.getByRole('heading', { name: 'Notebook bin' }).waitFor();
  assert.equal(await t.locator('.file-bin-list li').count(), 1);
  await shot(t, 'lesson-bin');
  await t.getByRole('button', { name: /^Restore/ }).click();
  await t.waitForFunction(() => document.querySelectorAll('.cnb-page').length === 2);

  // The lesson copied to another class, by the app's own copying: its section there starts empty.
  const copy = await t.evaluate(async ({ classId, itemId }) => {
    const { doc, getDoc, setDoc } = await import('/test/mock/firestore.ts'), { db } = await import('/src/lib/firebase.ts'), { copyLesson } = await import('/src/lib/copy.ts');
    await setDoc(doc(db, 'classes', 'copied'), { ...(await getDoc(doc(db, 'classes', classId))).data(), name: 'The other class' });
    return copyLesson(classId, itemId, 'copied');
  }, { classId, itemId });
  const c = t; await c.goto(`${BASE}/class/copied/lesson/${copy}`);
  await button(c).waitFor({ timeout: 60000 }); await button(c).click();
  await c.locator('.cnb-lesson .cnb-sheet').waitFor({ timeout: 60000 });
  assert.deepEqual(await c.locator('.cnb-page-name').allTextContents(), ['Class notes']);
  await c.waitForTimeout(800);
  assert.equal(await c.locator('.cnb-note, .cnb-pic, .cnb-ink path').count(), 0, 'nothing of the first class’s notes');

  assert.deepEqual(errors, []);
  console.log('Class notebook in a lesson: passed');
} catch (e) {
  console.error(e); console.error(errors.slice(0, 6).join('\n').slice(0, 3000));
  let i = 0;
  for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${SHOTS || '.'}/fail-${i++}.png` }).catch(() => {});
  process.exitCode = 1;
} finally { await browser.close(); }
