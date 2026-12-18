// Language mazes on screen, against the app with stand-ins for Firebase: a learner finds the way with the
// arrows and the arrow keys, a wrong turn says so and lets them try again, and a phone gets big buttons.
// MAZE_SHOTS=<folder> also saves screenshots. MAZE_PORT changes the port (5306).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const port = Number(process.env.MAZE_PORT || 5306), base = `http://127.0.0.1:${port}`;
const shots = process.env.MAZE_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe' });
let browser, step = 'setup';
const errors = [];
const shot = async (page, name, options = {}) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, ...options }); };
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

try {
  let ready = false;
  for (let attempt = 0; attempt < 240; attempt++) { if (await fetch(base).then(r => r.ok, () => false)) { ready = true; break; } await new Promise(r => setTimeout(r, 250)); }
  assert(ready, 'the test server must start');
  browser = await chromium.launch({ headless: true, executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const teacher = await ctx.newPage(), learner = await ctx.newPage();
  for (const p of [teacher, learner]) p.on('pageerror', e => errors.push(e.message));

  step = 'seed';
  await teacher.goto(`${base}/dev.html?seed&as=teacher`);
  await teacher.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await teacher.waitForLoadState('networkidle');
  const demo = await teacher.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts');
    const { addTask } = await import('/src/lib/tasks.ts'), { makeMaze, mazeSettingsOf } = await import('/src/communicative/maze.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const node = (id, title, kind, words, wrong, extra) => {
      const keys = [...words, ...wrong].map((_, n) => `${id}-${n}`), label = Object.fromEntries(keys.map((k, n) => [k, [...words, ...wrong][n]]));
      const layout = makeMaze({ kind, rows: extra.rows, cols: extra.cols, path: keys.slice(0, words.length), wrong: keys.slice(words.length), label: k => label[k], heading: extra.heading, sounds: extra.sounds }, extra.seed);
      const items = layout.cells.filter(Boolean).map(k => ({ type: 'pickCard', attrs: { activityItemId: k, title: label[k] }, content: [{ type: 'paragraph' }] }));
      return { content: { type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id, kind: 'languageMaze', instruction: title, settings: { mode: 'class', ...mazeSettingsOf(layout) } }, content: items }] }, route: layout.route.map(i => label[layout.cells[i]]), wrongWords: wrong };
    };
    const words = node('maze-words', 'Find the way from Start to Finish through past simple verbs.', 'words', ['went', 'bought', 'saw', 'ate', 'made', 'drank', 'ran'], ['go', 'eated', 'writed', 'swim', 'buyed', 'runned', 'see'], { rows: 4, cols: 5, seed: 7 });
    const sounds = node('maze-sounds', 'Say each phrase. Follow the linking sounds to Finish.', 'sounds', ['go on', 'see it', 'far away', 'do it', 'my uncle', 'four eggs', 'blue eyes'], ['say again', 'new idea', 'her arm', 'two apples'], { rows: 4, cols: 6, seed: 3, heading: 1, sounds: ['/w/', '/j/', '/r/', '/w/', '/j/', '/r/'] });
    await addTask(d.classId, d.itemId, 0, 'task', { title: 'Past simple maze', instructions: 'Work on your own.', content: words.content });
    await addTask(d.classId, d.itemId, 1, 'task', { title: 'Linking sounds maze', instructions: 'Say the phrases out loud.', content: sounds.content });
    return { ...d, words: words.route, wrong: words.wrongWords, sounds: sounds.route };
  });

  step = 'open as a learner';
  await Promise.all([teacher.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`), learner.goto(`${base}/learn/${demo.itemId}?as=Mia`)]);
  await teacher.locator('.mode-btn').click();
  await teacher.getByRole('menuitemradio', { name: /Teaching/ }).click();
  const open = async title => {
    for (const p of [teacher, learner]) await p.getByRole('button', { name: new RegExp(`${title}(?:$|\\s)`) }).first().click();
    await teacher.getByRole('button', { name: 'Start the activity', exact: true }).click();
    await learner.locator('.ca-mz-board').waitFor();
    await learner.locator('.ca-wait').waitFor({ state: 'hidden' });
    await learner.locator('.gb-is-opening').waitFor({ state: 'detached', timeout: 15000 });
    await learner.locator('.ca-mz').scrollIntoViewIfNeeded();
    await learner.waitForTimeout(400);
  };
  await open('Past simple maze');
  const maze = learner.locator('.ca-mz');
  const status = maze.locator('.ca-response-footer [role="status"]');
  const arrows = maze.locator('.ca-mz-way');
  await status.getByText('You are on ‘went’.', { exact: false }).waitFor();
  assert.match(await status.innerText(), /^You are on ‘went’\. You can go .+\.$/);
  const atStart = await arrows.count();
  assert.ok(atStart >= 1, 'Start shows an arrow for each open way');
  assert.equal(await maze.locator('.ca-mz-sq.here .ca-mz-way').count(), atStart, 'arrows only on the square you are on');

  step = 'arrows sit lightly on the maze';
  const words = await maze.locator('.ca-mz-word').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, text: e.textContent }; }));
  for (const box of await arrows.evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }))) {
    for (const w of words) assert.ok(!overlaps(box, w), `an arrow covers ‘${w.text}’`);
    const size = Math.round(box.width);
    assert.ok(size === 36 || size === 26, `arrows are 36 px (or 26 px for the way back), not ${size}`);
  }
  await shot(learner, '4.04-maze-arrows');

  step = 'a wrong turn';
  const route = demo.words;
  // Find a square where a wrong turn opens, walking the way out with the mouse.
  let at = 0, wrongArrow = null;
  for (; at < route.length - 1; at++) {
    const off = arrows.filter({ has: learner.locator('xpath=self::*[not(contains(@class,"back"))]') });
    const labels = await off.evaluateAll(els => els.map(e => e.getAttribute('aria-label')));
    const wrong = labels.find(l => !l.includes(`‘${route[at + 1]}’`) && !l.startsWith('Go back'));
    if (wrong) { wrongArrow = wrong; break; }
    await maze.getByRole('button', { name: new RegExp(`, to ‘${route[at + 1]}’$`) }).first().click();
    await status.getByText(`You are on ‘${route[at + 1]}’.`, { exact: false }).waitFor();
  }
  assert.ok(wrongArrow, 'the way out passes at least one wrong turn');
  await maze.getByRole('button', { name: wrongArrow, exact: true }).first().click();
  await status.getByText('Not that way. Try another way.', { exact: true }).waitFor();
  const tried = maze.locator('.ca-mz-way.tried');
  await tried.waitFor();
  assert.equal(await tried.getAttribute('aria-disabled'), 'true');
  assert.match(await tried.getAttribute('aria-label'), /\(not that way\)$/);
  assert.equal(await maze.locator('.ca-mz-sq.here .ca-mz-word').innerText(), route[at], 'a wrong turn keeps the learner where they were');
  await learner.waitForTimeout(400);
  await shot(learner, '4.04-maze-wrong-turn');
  await tried.click({ force: true });
  await status.getByText('You tried that way. Try another way.', { exact: true }).waitFor();

  step = 'arrow keys, then Enter';
  const board = maze.locator('.ca-mz-board');
  await board.focus();
  const next = route[at + 1];
  const way = await maze.getByRole('button', { name: new RegExp(`, to ‘${next}’$`) }).first().getAttribute('data-way');
  const key = { '0,-1': 'ArrowUp', '1,0': 'ArrowRight', '0,1': 'ArrowDown', '-1,0': 'ArrowLeft' }[way];
  const open4 = await maze.locator('.ca-mz-sq.here .ca-mz-way').evaluateAll(els => els.map(e => e.dataset.way));
  const wall = Object.entries({ ArrowUp: '0,-1', ArrowRight: '1,0', ArrowDown: '0,1', ArrowLeft: '-1,0' }).find(([, w]) => !open4.includes(w));
  if (wall) {
    await learner.keyboard.press(wall[0]);
    await status.getByText(/^There is a wall that way\. You can go .+\.$/).waitFor();
  }
  await learner.keyboard.press(key);
  assert.equal(await learner.evaluate(() => document.activeElement?.dataset.way), way, 'an arrow key picks the arrow that way');
  await learner.keyboard.press('Enter');
  await status.getByText(`You are on ‘${next}’.`, { exact: false }).waitFor();
  assert.ok(await board.evaluate(e => e === document.activeElement), 'the maze keeps the keyboard after a step');

  step = 'to Finish';
  for (at = at + 1; at < route.length - 1; at++) {
    await maze.getByRole('button', { name: new RegExp(`, to ‘${route[at + 1]}’$`) }).first().click();
    await learner.waitForTimeout(120);
  }
  await status.getByText('You reached Finish.', { exact: true }).waitFor();
  assert.equal(await arrows.count(), 0, 'no arrows once you reach Finish');
  assert.equal(await maze.locator('.ca-mz-sq.on').count(), route.length, 'the way you came stays visible');
  await shot(learner, '4.04-maze-finished');
  await maze.getByRole('button', { name: 'Start again', exact: true }).click();
  await status.getByText('You are on ‘went’.', { exact: false }).waitFor();

  step = 'on a phone';
  await learner.setViewportSize({ width: 390, height: 844 });
  await learner.waitForTimeout(300);
  const phoneWays = maze.locator('.ca-mz-ways button');
  assert.equal(await phoneWays.count(), atStart, 'a phone gets one big button for each way');
  assert.ok((await phoneWays.first().boundingBox()).height >= 48, 'phone buttons are big enough to tap');
  assert.equal(await learner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'the maze fits a phone without scrolling sideways');
  await maze.locator('.ca-mz-board').evaluate(e => e.scrollIntoView({ block: 'start' }));
  await learner.evaluate(() => scrollBy(0, -120));
  await learner.waitForTimeout(200);
  await shot(learner, '4.04-maze-phone');
  await phoneWays.filter({ hasText: `‘${route[1]}’` }).click();
  await status.getByText(`You are on ‘${route[1]}’.`, { exact: false }).waitFor();
  await learner.setViewportSize({ width: 1440, height: 900 });

  step = 'a sound maze';
  await teacher.getByRole('button', { name: /^End/ }).first().click().catch(() => {});
  await open('Linking sounds maze');
  const say = maze.locator('.ca-mz-say');
  await say.getByText(`‘${demo.sounds[0]}’`).waitFor();
  assert.equal(await maze.locator('.ca-mz-rules span').count(), 3, 'the three linking sounds and their turns');
  const turn = await maze.getByRole('button', { name: new RegExp(`, to ‘${demo.sounds[1]}’$`) }).first().getAttribute('aria-label');
  assert.match(turn, /^(Go straight on|Turn left|Turn right), to /, 'sound maze arrows say the turn');
  await shot(learner, '4.04-sound-maze');
  assert.deepEqual(errors, []);
  console.log('PASS maze arrows, wrong turn and retry, arrow keys, Finish and Start again, phone buttons, sound maze');
} catch (e) {
  console.error(`Failed at: ${step}`, errors);
  throw e;
} finally {
  await browser?.close();
  server.kill();
}
