// SOW-008 4.16, the clock: a teacher adds the answer key in the lesson editor, a learner on a phone moves
// the hands and checks the time, and the clocks print. Against the Firebase stand-ins.
// Uses the test server on port 5197 and starts it when it is not running.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE_URL ?? 'http://localhost:5197';
const SHOTS = process.env.SHOTS_DIR ?? 'outputs/clock';
mkdirSync(SHOTS, { recursive: true });
const up = () => fetch(BASE).then(r => r.ok, () => false);
let server;
if (!await up()) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', new URL(BASE).port], { stdio: 'ignore' });
  for (let n = 0; n < 120 && !await up(); n++) await new Promise(r => setTimeout(r, 500));
  if (!await up()) { server.kill(); throw Error('The test server did not start.'); }
}
const browser = await chromium.launch({ headless: true, executablePath: process.env.SMOKE_BROWSER_PATH || undefined, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
ctx.setDefaultTimeout(90000);
const t = await ctx.newPage(), a = await ctx.newPage(), errors = [];
for (const p of [t, a]) p.on('pageerror', e => errors.push(e.message));
await a.setViewportSize({ width: 390, height: 844 });
let current = 'setup', checks = 0;
const pass = label => { assert.deepEqual(errors, []); checks++; console.log('PASS', label); };
const shot = (p, name, options = {}) => p.screenshot({ path: `${SHOTS}/${name}.png`, ...options });
const TITLE = 'What time is it?';
const para = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const clock = attrs => ({ type: 'clock', attrs: { step: 5, numbers: true, digital: false, time: '12:00', prompt: '', answer: '', ...attrs } });
const CONTENT = [
  para('Sam gets up at this time every day.'),
  clock({ id: 'ck-read', mode: 'show', time: '7:30', digital: true }),
  clock({ id: 'ck-half', mode: 'set', prompt: 'Sam has breakfast at half past seven. Show the time.', answer: '7:30' }),
  // The teacher adds this one's answer in the editor.
  clock({ id: 'ck-quarter', mode: 'set', prompt: 'The bus leaves at quarter to nine. Show the time.', digital: true }),
  { type: 'paragraph' },
];
// Where a hand points, in degrees clockwise from twelve, read from what is drawn.
const angle = (p, id, hand) => p.locator(`[data-qid="${id}"] .ck-${hand} .ck-stick`).evaluate(l => { const x = Number(l.getAttribute('x2')) - 100, y = Number(l.getAttribute('y2')) - 100; return Math.round(((Math.atan2(x, -y) * 180 / Math.PI + 360) % 360) * 10) / 10; });
// Press on a hand's knob and drag it to an hour mark on the face (12 is the top).
async function drag(p, id, hand, toHour) {
  const face = p.locator(`[data-qid="${id}"] .ck-face`); await face.scrollIntoViewIfNeeded();
  const box = await face.boundingBox(), knob = await p.locator(`[data-qid="${id}"] .ck-${hand} .ck-knob`).boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2, r = box.width * (hand === 'hour' ? 0.22 : 0.33), rad = toHour * 30 * Math.PI / 180;
  await p.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2); await p.mouse.down();
  // Go round the face the way a finger would, not straight across the middle.
  const from = Math.atan2(knob.x + knob.width / 2 - cx, -(knob.y + knob.height / 2 - cy));
  for (let n = 1; n <= 12; n++) { const at = from + ((rad - from + Math.PI * 2) % (Math.PI * 2)) * n / 12; await p.mouse.move(cx + Math.sin(at) * r, cy - Math.cos(at) * r); }
  await p.mouse.up();
}

try {
  await t.goto(BASE + '/dev.html?seed&as=teacher');
  await t.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await t.waitForLoadState('networkidle');
  const d = await t.evaluate(async ({ content, title }) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    d.taskId = await addTask(d.classId, d.itemId, 0, 'task', { title, instructions: 'Read the clock. Then move the hands to show each time.', content: { type: 'doc', content } });
    return d;
  }, { content: CONTENT, title: TITLE });
  const stored = () => t.evaluate(({ classId, itemId, taskId }) => { const s = JSON.parse(localStorage.getItem('mockfs')), base = `classes/${classId}/items/${itemId}/tasks/${taskId}`; return { task: s[base], key: s[base + '/private/key'] }; }, d);
  const seeded = await stored();
  assert.deepEqual(seeded.key['ck-half'], { kind: 'clock', answer: '7:30' }, 'the answer is kept in the answer key');
  assert.ok(!JSON.stringify(seeded.task).includes('7:30"') || JSON.stringify(seeded.task.content).match(/"answer":"7:30"/) === null, 'the task learners load carries no answer');
  assert.equal(seeded.key['ck-read'], undefined, 'a clock that only shows a time is not a question');

  // The teacher opens the task and adds the answer for the second question.
  current = 'editor';
  await t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  await t.getByRole('button', { name: new RegExp('What time is it\\?(?:$|\\s)') }).first().click();
  // The task opens as learners see it; “Edit task” opens it for editing.
  await t.getByRole('button', { name: 'Edit task', exact: true }).click();
  // Away from the cursor each clock shows as learners see it; clicking the third opens its form.
  await t.getByRole('button', { name: 'Clock. Click to choose it', exact: true }).nth(2).click();
  const open = t.locator('.ck-node').first();
  await open.waitFor();
  const answer = open.getByLabel('Answer time', { exact: true });
  assert.equal(await answer.inputValue(), '', 'no answer yet');
  await open.getByText('No answer yet. Learners’ times won’t be marked.').waitFor();
  await answer.fill('8:40');
  await open.getByText('twenty to nine', { exact: true }).waitFor();
  // The answer clock's hands can be moved too: one step on with the keyboard makes quarter to nine.
  await open.getByRole('slider', { name: 'Answer clock: minute hand' }).focus();
  await t.keyboard.press('ArrowRight');
  await open.getByText('quarter to nine', { exact: true }).waitFor();
  // The typed time follows the hands (it updates just after the words, so wait for it).
  await answer.evaluate(el => new Promise((done, fail) => { const end = Date.now() + 10000; const poll = () => el.value === '8:45' ? done() : Date.now() > end ? fail(new Error(`The answer box shows ${el.value}`)) : setTimeout(poll, 50); poll(); }));
  assert.equal(await answer.inputValue(), '8:45');
  await t.waitForFunction(({ classId, itemId, taskId }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}/private/key`]?.['ck-quarter']?.answer === '8:45', d);
  const saved = await stored();
  assert.deepEqual(saved.key['ck-quarter'], { kind: 'clock', answer: '8:45' });
  assert.equal(/"answer":"\d/.test(JSON.stringify(saved.task.content)), false, 'the saved task carries no answer for learners');
  await open.scrollIntoViewIfNeeded(); await t.waitForTimeout(300);
  await shot(t, '4.16-clock-editor');
  pass('4.16 the teacher adds an answer key, by typing the time or moving the hands');

  // The Add window has one Clock; Set the time is a way to start it, which search still finds.
  current = 'gallery';
  await t.locator('.task-editor .ProseMirror > p').last().click();
  await t.locator('.lesson-tools-row .tb-add').first().click();
  const gallery = t.getByRole('dialog', { name: 'Add to the task', exact: true });
  await gallery.getByRole('tab', { name: 'Pictures and diagrams', exact: true }).click();
  await gallery.locator('.gallery-card:has([data-preview="clock-show"])').waitFor();
  if (await gallery.locator('.gallery-card:has([data-preview="clock"])').count()) throw Error('Set the time is still its own entry in the Add window.');
  await t.waitForTimeout(300);
  await shot(t, '4.16-clock-gallery');
  await gallery.getByRole('searchbox', { name: 'Search what you can add' }).fill('clock');
  await gallery.getByRole('option', { name: 'Add clock', exact: true }).waitFor();
  await gallery.getByRole('searchbox', { name: 'Search what you can add' }).fill('set the time');
  await gallery.getByRole('option', { name: /^Add clock · set the time/ }).first().click();
  await gallery.waitFor({ state: 'detached' });
  // Its name is on its settings and Delete in its small bar's ⋯ menu.
  await t.locator('.ck-node').last().getByText('No answer yet. Learners’ times won’t be marked.').waitFor();
  await t.locator('.ck-node').last().click({ position: { x: 4, y: 4 } });
  // Its settings are a tab of the pane, or open from the small bar's “Settings” where the pane is closed.
  { const win = t.locator('.el-win'), button = t.locator('.el-quick').getByRole('button', { name: 'Settings', exact: true }); await win.or(button).first().waitFor(); if (!await win.count()) await button.click(); await win.first().waitFor(); }
  await t.locator('.el-tabs [role="tab"][aria-selected="true"], .el-win .el-name').getByText('Set the time', { exact: true }).waitFor();
  await t.locator('.el-quick .el-more').click();
  await t.locator('.block-menu:not(.is-inline)').getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await t.locator('.task-editor .ck-node, .task-editor .ar-rest').nth(3).waitFor({ state: 'detached' });
  await t.waitForFunction(({ classId, itemId, taskId }) => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}`].content).split('"type":"clock"').length === 4, d);
  pass('4.16 the Add window has the clock and Set the time, and adds one to the task');

  // A learner on a phone.
  current = 'learner';
  await a.goto(`${BASE}/learn/${d.itemId}?as=Mia`);
  const toggle = a.locator('.mobile-task-toggle[aria-expanded="false"]');
  await a.locator('.mobile-task-toggle, .ck-q').first().waitFor();
  if (await toggle.isVisible()) { await toggle.click(); await a.getByRole('button', { name: new RegExp('What time is it\\?(?:$|\\s)') }).first().click(); }
  await a.locator('.ck-q').nth(2).waitFor();
  await a.getByRole('img', { name: 'Clock: half past seven' }).waitFor();
  assert.equal(await a.locator('.ck-mode-show [role="slider"]').count(), 0, 'a clock to read cannot be moved');
  assert.equal(await a.getByText('Move the hands to set the time.').count(), 2);
  // Minute hand to the 6: the hour hand moves on with it, half way to one.
  await drag(a, 'ck-half', 'minute', 6);
  assert.equal(await angle(a, 'ck-half', 'minute'), 180); assert.equal(await angle(a, 'ck-half', 'hour'), 15, 'the hour hand moves with the minutes');
  // Hour hand to between 7 and 8: the minutes stay.
  await drag(a, 'ck-half', 'hour', 7.5);
  assert.equal(await angle(a, 'ck-half', 'minute'), 180); assert.equal(await angle(a, 'ck-half', 'hour'), 225, 'half past seven: the hour hand is half way from 7 to 8');
  // The other clock, from the keyboard: nine hours on, then back three steps of five minutes. The hour follows.
  await a.locator('[data-qid="ck-quarter"]').getByRole('slider', { name: 'Your clock: hour hand' }).focus();
  for (let n = 0; n < 9; n++) await a.keyboard.press('ArrowUp');
  assert.equal(await angle(a, 'ck-quarter', 'hour'), 270);
  await a.locator('[data-qid="ck-quarter"]').getByRole('slider', { name: 'Your clock: minute hand' }).focus();
  for (let n = 0; n < 3; n++) await a.keyboard.press('ArrowLeft');
  assert.equal(await angle(a, 'ck-quarter', 'minute'), 270); assert.equal(await angle(a, 'ck-quarter', 'hour'), 262.5, 'quarter to nine: the hour hand has gone back with the minutes');
  await a.locator('[data-qid="ck-quarter"] .ck-digital').getByText('8:45', { exact: true }).waitFor();
  const wide = await a.evaluate(() => [...document.querySelectorAll('.ck-q, .ck-q *')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1); }).length);
  assert.equal(wide, 0, 'the clocks fit a 390 px phone screen');
  await a.locator('[data-qid="ck-half"]').evaluate(x => x.scrollIntoView({ block: 'start' })); await a.waitForTimeout(200);
  await shot(a, '4.16-clock-learner');
  pass('4.16 a learner moves the hands by touch and by keyboard, and the hour hand moves with the minutes');

  current = 'check';
  await a.getByRole('button', { name: /^Check/ }).first().click();
  await a.getByText('That’s right: half past seven.', { exact: true }).waitFor();
  await a.getByText('That’s right: quarter to nine.', { exact: true }).waitFor();
  const answers = await t.evaluate(({ classId, taskId }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k]) => k.startsWith(`classes/${classId}/answers/${taskId}_`))?.[1], d);
  assert.deepEqual(answers.responses, { 'ck-half': '7:30', 'ck-quarter': '8:45' }, 'the times the learner set are saved as their answers');
  assert.deepEqual([answers.score, answers.total, answers.checked], [2, 2, true], 'two questions, two marks: the clock to read is not marked');
  await a.locator('[data-qid="ck-half"]').evaluate(x => x.scrollIntoView({ block: 'start' })); await a.waitForTimeout(200);
  await shot(a, '4.16-clock-learner-checked');
  pass('4.16 the learner submits the times and each is checked against the answer key');

  // Paper: a clock to read keeps its hands, a question prints an empty face to draw on, and the key gives the times.
  current = 'paper';
  const html = await t.evaluate(async ({ content, title }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const full = content.map(n => n.attrs?.id === 'ck-quarter' ? { ...n, attrs: { ...n.attrs, answer: '8:45' } } : n);
    return worksheetHtml('Telling the time', [{ kind: 'task', task: flattenTask({ title, instructions: 'Read the clock. Then draw the hands to show each time.', content: { type: 'doc', content: full } }) }], { header: true, key: true, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Demo class', level: 'A2' });
  }, { content: CONTENT, title: TITLE });
  const out = await ctx.newPage();
  await out.setContent(html, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, null, { timeout: 30000 });
  const paper = await out.evaluate(() => ({ faces: document.querySelectorAll('.page .ck-p-face').length, withHands: document.querySelectorAll('.page .ck-p-face .ck-p-h').length, first: document.querySelector('.page').innerText, all: document.body.innerText }));
  assert.equal(paper.faces, 3); assert.equal(paper.withHands, 1, 'only the clock to read has its hands drawn');
  assert.equal((paper.first.match(/Draw the hands\./g) ?? []).length, 2, 'both questions ask learners to draw the hands');
  assert.equal(/8:45|quarter to nine \(/.test(paper.first), false, 'the answers are not on the learners’ page');
  assert.match(paper.all, /7:30 \(half past seven\)/); assert.match(paper.all, /8:45 \(quarter to nine\)/);
  await out.locator('.page').first().screenshot({ path: `${SHOTS}/4.16-clock-paper.png` });
  // A task with one Set the time question has no number for it, on paper as on screen.
  const lone = await t.evaluate(async ({ content }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    const one = content.filter(n => n.type === 'clock' && n.attrs?.mode !== 'show').slice(0, 1).map(n => ({ ...n, attrs: { ...n.attrs, answer: '8:45' } }));
    return worksheetHtml('One clock', [{ kind: 'task', task: flattenTask({ title: 'One clock', instructions: 'Draw the hands.', content: { type: 'doc', content: one } }) }], { header: true, key: true, paper: 'A4', columns: 1 });
  }, { content: CONTENT });
  await out.setContent(lone, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, null, { timeout: 30000 });
  assert.equal(await out.locator('.page .ck-p-prompt .qn').count(), 0, 'a lone Set the time question has no number');
  assert.match(await out.evaluate(() => document.body.innerText), /8:45 \(quarter to nine\)/);
  await out.close();
  pass('4.16 the clocks print, with the times in the answer key');

  console.log(`${checks} clock screen checks passed.`);
} catch (error) {
  for (const [n, p] of ctx.pages().entries()) await shot(p, `FAIL-clock-${current}-${['teacher', 'learner'][n] ?? 'page-' + n}`).catch(() => {});
  throw error;
} finally { await browser.close(); server?.kill(); }
