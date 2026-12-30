// Language mazes on screen, against the app with stand-ins for Firebase: a learner finds the way with the
// arrows and the arrow keys, a wrong turn says so and lets them try again, and a phone gets big buttons.
// MAZE_SHOTS=<folder> also saves screenshots. MAZE_PORT changes the port (5306); BASE_URL uses a test server that is running already.
import assert from 'node:assert/strict';
import { onDevice } from './as-learner.mjs';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);

const port = Number(process.env.MAZE_PORT || 5306), base = process.env.BASE_URL ?? `http://127.0.0.1:${port}`;
const shots = process.env.MAZE_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const server = process.env.BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe' });
let browser, step = 'setup';
const errors = [];
const shot = async (page, name, options = {}) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png`, ...options }); };
// Accessibility (WCAG 2 A and AA) of one part of the page.
const axe = async (page, selector, where) => {
  if (!await page.evaluate(() => !!window.axe)) await page.addScriptTag({ content: readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8') });
  const found = await page.evaluate(async s => (await window.axe.run(s, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`), selector);
  assert.deepEqual(found, [], `accessibility problems ${where}`);
};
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
  await teacher.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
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
    await addTask(d.classId, d.itemId, 2, 'task', { title: 'Maze to make', instructions: 'Find the way out.', content: { type: 'doc', content: [{ type: 'paragraph' }] } });
    const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
    await addTask(d.classId, d.itemId, 4, 'task', { title: 'Blank maze', instructions: 'Find the way.', content: { type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id: 'maze-blank', kind: 'languageMaze', instruction: '', settings: { mode: 'class' } }, content: [{ type: 'pickCard', attrs: { activityItemId: 'blank-1', title: '' }, content: [{ type: 'paragraph' }] }] }] } });
    await addTask(d.classId, d.itemId, 3, 'task', { title: 'Older maze', instructions: 'Find the way.', content: { type: 'doc', content: [communicativeFixture('languageMaze')] } });
    return { ...d, words: words.route, wrong: words.wrongWords, sounds: sounds.route };
  });

  step = 'make a maze in three steps';
  await teacher.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
  await teacher.getByRole('button', { name: /Maze to make(?:$|\s)/ }).first().click();
  const editor = teacher.getByRole('textbox', { name: 'Task', exact: true });
  await editor.fill('/language maze');
  await teacher.getByRole('option', { name: /Language maze/ }).click();
  const maker = teacher.getByRole('dialog', { name: 'Make a maze' });
  await maker.waitFor();
  assert.equal(await maker.getByRole('radio', { name: /Word maze/ }).getAttribute('aria-checked'), 'true', 'a word maze to start with');
  assert.equal(await maker.getByRole('radio', { name: 'Medium · 4 × 6' }).getAttribute('aria-checked'), 'true', 'medium to start with');
  assert.ok(await maker.getByRole('button', { name: 'Add the maze', exact: true }).isDisabled(), 'nothing to add yet');
  await maker.getByText('Your maze will appear here.').waitFor();
  await shot(teacher, '4.05-make-maze-start');
  const wayIn = maker.getByRole('textbox', { name: 'Add to the way out' });
  for (const word of ['went', 'bought', 'saw', 'ate', 'made', 'drank', 'ran']) { await wayIn.fill(word); await wayIn.press('Enter'); }
  assert.equal(await maker.locator('.mm-chips.way .mm-chip').count(), 7, 'Enter adds each word to the way out, in order');
  await wayIn.fill('went'); await wayIn.press('Enter');
  await maker.getByText('‘went’ is already in the maze. Use each word once.').waitFor();
  await wayIn.fill('');
  const wrong = maker.getByRole('textbox', { name: 'Add a wrong turn' });
  await wrong.evaluate((el, text) => { const data = new DataTransfer(); data.setData('text/plain', text); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); }, 'go\neated\nwrited\nswim\nbuyed\nrunned\nsee');
  await maker.getByText('Add these 7 in this order?', { exact: false }).waitFor();
  await maker.getByRole('button', { name: 'Add as wrong turns', exact: true }).click();
  assert.equal(await maker.locator('.mm-chips.wrong .mm-chip').count(), 7, 'a pasted list is added only after the teacher says where');
  const checks = maker.getByRole('list', { name: 'Checks' });
  await checks.locator('li.ok').nth(3).waitFor();
  const said = await checks.locator('li').allInnerTexts();
  ['One way out, through all 7 words in order', 'All 7 wrong turns lead to dead ends', 'Every word is in the maze once', 'Fits on one A4 page with the instruction'].forEach((text, n) => assert.ok(said[n].startsWith(text), `check ${n + 1} says “${text}”`));
  const add = maker.getByRole('button', { name: 'Add the maze', exact: true });
  assert.ok(await add.isEnabled(), 'the maze can be added once every check passes');
  assert.equal(await maker.locator('.mm-grid .ca-mz-sq.on').count(), 7, 'the way out is marked, square by square');
  await shot(teacher, '4.05-make-maze-checked');
  await axe(teacher, '.mm-dialog', 'in Make a maze');

  step = 'a change that breaks the maze';
  const square = n => maker.locator('.mm-grid .ca-mz-sq.on').filter({ has: teacher.locator('.ca-mz-step', { hasText: new RegExp(`^${n}$`) }) });
  await square(2).click();
  const panel = maker.getByRole('group', { name: 'Change ‘bought’' });
  await panel.getByRole('button', { name: /^Close the way .*, to ‘saw’$/ }).click();
  await maker.getByRole('alert').getByText('The way out is blocked between ‘bought’ and ‘saw’. Open the wall between them.').waitFor();
  assert.ok(await add.isDisabled(), 'a maze that fails a check can’t be added');
  assert.equal(await checks.locator('li.no').count(), 1);
  await shot(teacher, '4.05-check-failed');
  await maker.getByRole('button', { name: 'Go back to the last working maze', exact: true }).click();
  await checks.locator('li.ok').nth(3).waitFor();
  assert.ok(await add.isEnabled(), 'going back keeps the last maze that worked');

  step = 'another layout, and try it as a learner';
  const before = await maker.locator('.mm-grid .ca-mz-sq').evaluateAll(els => els.map(e => e.textContent).join('|'));
  await maker.getByRole('button', { name: 'Another layout', exact: true }).click();
  await teacher.waitForFunction(was => [...document.querySelectorAll('.mm-grid .ca-mz-sq')].map(e => e.textContent).join('|') !== was, before);
  await checks.locator('li.ok').nth(3).waitFor();
  await maker.getByRole('button', { name: 'Try it as a learner', exact: true }).click();
  await maker.locator('.mm-try .ca-mz-way').first().waitFor();
  assert.equal(await maker.locator('.mm-try .ca-mz-step').count(), 0, 'as a learner, the way out is hidden');
  await maker.locator('.mm-try').getByRole('button', { name: /, to ‘bought’$/ }).first().click();
  await maker.locator('.mm-try [role="status"]').getByText('You are on ‘bought’.', { exact: false }).waitFor();
  await shot(teacher, '4.05-try-as-learner');
  await maker.getByRole('button', { name: 'Back to the maze', exact: true }).click();
  await add.click();
  await maker.waitFor({ state: 'detached' });
  // Its settings are in its tab at the right; the maze itself is drawn as learners get it.
  const tab = teacher.locator('.el-win'), choose = () => teacher.locator('.ca-editor-node .ca-typing').click({ position: { x: 3, y: 3 } });
  await choose();
  await tab.getByText('Word maze · 4 × 6 · 7 on the way out · 7 wrong turns').waitFor();
  await tab.getByRole('button', { name: /^The way out/ }).click();
  assert.equal(await tab.locator('.ca-pane-words li').count(), 7);
  assert.equal(await tab.getByRole('button', { name: /as a list$/ }).count(), 0, 'a made maze has no grid of cells to fill in');
  assert.equal(await teacher.locator('.ca-editor-node .ca-mz-sq .ca-mz-word').count(), 14, 'the maze is drawn with every word');
  await shot(teacher, '4.05-maze-added');
  await tab.getByRole('button', { name: 'Change the maze', exact: true }).first().click();
  const change = teacher.getByRole('dialog', { name: 'Change the maze' });
  await change.getByRole('button', { name: 'Save the maze', exact: true }).waitFor();
  assert.equal(await change.locator('.mm-chips.way .mm-chip').count(), 7, 'changing the maze starts from its words');
  await change.getByRole('button', { name: 'Cancel', exact: true }).click();

  step = 'an older maze';
  await teacher.getByRole('button', { name: /Older maze(?:$|\s)/ }).first().click();
  { const edit = teacher.getByRole('button', { name: 'Edit task', exact: true }); if (await edit.isVisible()) await edit.click(); }
  await choose();
  await teacher.getByRole('button', { name: 'Make a new maze in three steps', exact: true }).click();
  const older = teacher.getByRole('dialog', { name: 'Make a maze' });
  await older.waitFor();
  assert.equal(await older.locator('.mm-chips.way .mm-chip').count(), 8, 'an older maze’s way out becomes the way out');
  assert.equal(await older.locator('.mm-chips.wrong .mm-chip').count(), 12, 'and its other words become wrong turns');
  await older.getByRole('button', { name: 'Save the maze', exact: true }).waitFor();
  await older.getByRole('button', { name: 'Cancel', exact: true }).click();

  step = 'a sound maze in the maker';
  await teacher.getByRole('button', { name: /Linking sounds maze(?:$|\s)/ }).first().click();
  { const edit = teacher.getByRole('button', { name: 'Edit task', exact: true }); if (await edit.isVisible()) await edit.click(); }
  await choose();
  await tab.getByText('Sound maze · 4 × 6 · 7 on the way out · 4 wrong turns').waitFor();
  await tab.getByRole('button', { name: 'Change the maze', exact: true }).first().click();
  const sound = teacher.getByRole('dialog', { name: 'Change the maze' });
  await sound.locator('.mm-rows li').nth(6).waitFor();
  assert.equal(await sound.getByRole('radio', { name: /Sound maze/ }).getAttribute('aria-checked'), 'true');
  assert.equal(await sound.locator('.mm-rows .mm-sound').count(), 6, 'a linking sound for every phrase but the last');
  await sound.getByRole('list', { name: 'Checks' }).locator('li.ok').nth(3).waitFor();
  assert.ok(said.length === 4 && (await sound.getByRole('list', { name: 'Checks' }).innerText()).includes('each turn matches its sound'));
  await shot(teacher, '4.05-sound-maze-maker');
  await sound.getByRole('button', { name: 'Cancel', exact: true }).click();

  step = 'a maze not made yet';
  await teacher.getByRole('button', { name: /Blank maze(?:$|\s)/ }).first().click();
  await teacher.locator('.mode-btn').click();
  await teacher.getByRole('menuitemradio', { name: /As a learner/ }).click();
  const device = await onDevice(teacher);
  await device.getByText(/isn’t ready yet|Your activity will appear here|Waiting for your teacher|not ready yet/).first().waitFor();
  assert.equal(await device.locator('.ca-mz-sq').count(), 0, 'a maze that isn’t made shows no squares');
  await shot(teacher, '4.04-maze-not-made');

  step = 'open as a learner';
  await Promise.all([teacher.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`), learner.goto(`${base}/learn/${demo.itemId}?as=Mia`)]);
  await teacher.locator('.mode-btn').click();
  await teacher.getByRole('menuitemradio', { name: /Teaching/ }).click();
  const open = async title => {
    for (const p of [teacher, learner]) await p.getByRole('button', { name: new RegExp(`${title}(?:$|\\s)`) }).first().click();
    await teacher.locator('.ca-live-host .ca-stage-main, .ca-live-host .ca-inline').first().waitFor({timeout:60000});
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
  // Buttons are 36 px, or 30 px when small (the way back). A maze drawn a little smaller to fit its frame draws them smaller with it.
  for (const box of await arrows.evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, made: e.offsetWidth }; }))) {
    for (const w of words) assert.ok(!overlaps(box, w), `an arrow covers ‘${w.text}’`);
    assert.ok(box.made === 36 || box.made === 30, `arrows are 36 px (or 30 px for the way back), not ${box.made}`);
    assert.ok(box.width >= box.made * 0.875 - 0.5, `an arrow is drawn at ${box.width} px, smaller than fitting allows`);
  }
  await shot(learner, '4.04-maze-arrows');
  await axe(learner, '.ca-mz', 'in the learner’s maze');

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
  await axe(learner, '.ca-mz', 'after a wrong turn');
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
  await axe(learner, '.ca-mz', 'at Finish');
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
  await axe(learner, '.ca-mz', 'on a phone');
  await phoneWays.filter({ hasText: `‘${route[1]}’` }).click();
  await status.getByText(`You are on ‘${route[1]}’.`, { exact: false }).waitFor();
  await learner.setViewportSize({ width: 1440, height: 900 });

  step = 'a sound maze';
  await teacher.getByRole('button', { name: 'Activity commands' }).click().then(() => teacher.getByRole('menuitem', { name: 'End', exact: true }).click()).catch(() => {});
  await open('Linking sounds maze');
  const say = maze.locator('.ca-mz-say');
  await say.getByText(`‘${demo.sounds[0]}’`).waitFor();
  assert.equal(await maze.locator('.ca-mz-rules span').count(), 3, 'the three linking sounds and their turns');
  const turn = await maze.getByRole('button', { name: new RegExp(`, to ‘${demo.sounds[1]}’$`) }).first().getAttribute('aria-label');
  assert.match(turn, /^(Go straight on|Turn left|Turn right), to /, 'sound maze arrows say the turn');
  await shot(learner, '4.04-sound-maze');
  await axe(learner, '.ca-mz', 'in a sound maze');
  await learner.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await axe(learner, '.ca-mz', 'in a sound maze in dark mode');
  await learner.evaluate(() => { delete document.documentElement.dataset.theme; });
  assert.deepEqual(errors, []);
  console.log('PASS maze arrows, wrong turn and retry, arrow keys, Finish and Start again, phone buttons, sound maze');
} catch (e) {
  console.error(`Failed at: ${step}`, errors);
  if (shots) for (const [n, p] of browser?.contexts()[0]?.pages().entries() ?? []) await p.screenshot({ path: `${shots}/failure-${n}.png` }).catch(() => {});
  throw e;
} finally {
  await browser?.close();
  server?.kill();
}
