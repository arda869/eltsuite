// SOW-004 (Arda's note): a teacher lets the class print lessons, and the answer key, in Class
// settings → Printing. A learner then prints a lesson as a worksheet, the same dialog teachers use,
// with or without their own answers, and gets the key only when the class allows it.
// Firebase is simulated (test/mock), so the rules are not checked here: the emulator test
// test/security-phase2-firestore.mjs checks that a learner can't read the key when it's off.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const port = process.env.PRINT_UI_PORT || '5248';
const base = `http://127.0.0.1:${port}`;
const shots = process.env.SHOTS_DIR || '';
if (shots) mkdirSync(shots, { recursive: true });
const up = () => fetch(base + '/dev.html').then((r) => r.ok, () => false);
// The mock is seeded and the page has settled. On a cold start Vite reloads the page once while it
// prepares its modules, which would cut off a seeding step that started too early.
const ready = async (p) => {
  const seeded = () => p.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 180000 });
  await seeded();
  await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await seeded();
};
const server = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser, teacher, learner;
const OURS = /ws-dialog|cs-panel-printing|switch-row/;
async function axeOurs(p, name) {
  await p.addScriptTag({ content: readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') });
  const found = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations
    .flatMap((v) => v.nodes.map((n) => ({ id: v.id, target: n.target.join(' '), html: n.html.slice(0, 160) }))));
  const ours = found.filter((v) => OURS.test(v.target) || OURS.test(v.html));
  assert.deepEqual(ours, [], `${name}: accessibility problems in the new parts`);
}
const ITEM = 'print-lesson', TASK = 'print-task';
const stored = (p, path) => p.evaluate((path) => JSON.parse(localStorage.getItem('mockfs'))[path], path);
try {
  for (let i = 0; i < 120 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
  teacher = await ctx.newPage();
  teacher.setDefaultTimeout(30000);
  await teacher.goto(base + '/dev.html?seed');
  await ready(teacher);
  await teacher.waitForFunction(() => !!localStorage.getItem('mockdemo'));
  // A lesson shown to the class, saved the way the editor saves it (answers split into the key),
  // and Mia's answers to it from an earlier visit.
  const demo = await teacher.evaluate(async ({ ITEM, TASK }) => {
    const demo = JSON.parse(localStorage.getItem('mockdemo'));
    const { splitKey } = await import('/src/lib/questions.ts');
    const { content, key } = splitKey({ type: 'doc', content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'I have never ' }, { type: 'gap', attrs: { id: 'g1', answers: ['been'] } }, { type: 'text', text: ' to Rome.' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'choice', attrs: { id: 'c1', options: ['go', 'went', 'gone'], correct: 1 } }, { type: 'text', text: ' home early.' }] },
      { type: 'mcq', attrs: { id: 'q1', prompt: 'Where did Sam go?', options: ['Rome', 'Lisbon', 'Oslo'], correct: 1 } },
      { type: 'match', attrs: { id: 'm1', pairs: [{ left: 'hot', right: 'cold' }, { left: 'big', right: 'small' }, { left: 'fast', right: 'slow' }], extras: ['wet'] } },
      { type: 'order', attrs: { id: 'o1', sentence: 'We went to the beach' } },
      { type: 'writing', attrs: { id: 'w1', minWords: 10, model: 'I went to Lisbon last summer.' } },
    ] });
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    const cid = demo.classId;
    const item = fs[`classes/${cid}/items/${demo.itemId}`];
    // A face-to-face lesson: the teacher's Worksheet… is for lessons that are printed (src/lib/lessonMode.ts).
    fs[`classes/${cid}/items/${ITEM}`] = { ...item, type: 'lesson', mode: 'printouts', title: 'Holiday stories', order: 95, hidden: false, locked: false, taskCount: 1, schedule: null };
    fs[`classes/${cid}/items/${ITEM}/tasks/${TASK}`] = { kind: 'task', title: 'Past simple', instructions: 'Complete the sentences.', order: 0, hidden: false, locked: false, content };
    fs[`classes/${cid}/items/${ITEM}/tasks/${TASK}/private/key`] = key;
    const [path, mia] = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${cid}/members/`) && v.displayName === 'Mia Chan');
    const uid = path.split('/').pop();
    const right = content.content.find((n) => n.type === 'match').attrs.right;
    fs[`classes/${cid}/answers/${TASK}_${uid}`] = { learnerUid: uid, learnerId: mia.learnerId, itemId: ITEM, taskId: TASK,
      responses: { g1: 'gone', c1: 1, q1: 1, m1: ['cold', 'small', 'slow'].map((w) => right.indexOf(w)), o1: 'We went to the beach', w1: 'My best holiday was in Lisbon. We walked every day and ate a lot of fish by the sea.' } };
    localStorage.setItem('mockfs', JSON.stringify(fs));
    return { ...demo, uid };
  }, { ITEM, TASK });
  const classPath = `classes/${demo.classId}`;
  assert.equal((await stored(teacher, classPath)).printing, undefined, 'older classes have no printing setting');

  // Mia opens the lesson. Printing is off, so there's no Print button.
  learner = await ctx.newPage();
  learner.setDefaultTimeout(30000);
  await learner.goto(base + '/dev.html?as=Mia');
  await ready(learner);
  await learner.waitForFunction(() => !!sessionStorage.getItem('mockuid') && sessionStorage.getItem('mockuid') !== 'teacher1');
  await learner.goto(`${base}/learn/${ITEM}`);
  const gap = learner.locator('input[aria-label^="Question"]').first();
  await gap.waitFor();
  await learner.waitForFunction(() => document.querySelector('input[aria-label^="Question"]')?.value === 'gone');
  const printBtn = learner.getByRole('button', { name: 'Print this lesson' });
  assert.equal(await printBtn.count(), 0, 'no Print button while the class does not allow it');

  // The teacher lets the class print lessons. The key switch waits until printing is on.
  const settings = async (change) => {
    await teacher.goto(`${base}/class/${demo.classId}`);
    await teacher.getByRole('button', { name: 'Class actions' }).click();
    await teacher.getByRole('menuitem', { name: 'Class settings' }).click();
    const dialog = teacher.getByRole('dialog', { name: 'Class settings' });
    await dialog.getByRole('tab', { name: 'Printing' }).click();
    const panel = dialog.locator('#cs-panel-printing');
    await panel.waitFor();
    await change(panel, dialog);
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await dialog.waitFor({ state: 'detached' });
  };
  await settings(async (panel) => {
    const lessons = panel.getByRole('checkbox', { name: /Learners can print lessons/ });
    const key = panel.getByRole('checkbox', { name: /Learners can print the answer key/ });
    assert.equal(await lessons.isChecked(), false, 'printing starts off');
    assert.equal(await key.isDisabled(), true, 'the key waits for printing');
    assert.equal(Math.round((await lessons.boundingBox()).width), 42, 'a switch keeps its own size in the dialog');
    await lessons.check();
    assert.equal(await key.isDisabled(), false);
    assert.equal(await key.isChecked(), false, 'the key stays off until the teacher turns it on');
    await axeOurs(teacher, 'class settings, printing');
    if (shots) await teacher.screenshot({ path: `${shots}/note2-class-settings-printing.png` });
  });
  await teacher.waitForFunction((p) => { const saved = JSON.parse(localStorage.getItem('mockfs'))[p].printing; return saved?.learners === true && !saved.key; }, classPath); // only what changed is saved, so the key may not be there

  // Mia gets the Print button without reloading, changes an answer, and prints.
  await printBtn.waitFor();
  if (shots) {
    await learner.waitForTimeout(500);
    await learner.screenshot({ path: `${shots}/note2-learner-print-button.png` });
    await learner.setViewportSize({ width: 390, height: 844 });
    await printBtn.scrollIntoViewIfNeeded();
    await learner.waitForTimeout(500);
    await learner.screenshot({ path: `${shots}/note2-learner-print-button-phone.png` });
    await learner.setViewportSize({ width: 1440, height: 900 });
  }
  await gap.fill('been');
  await learner.evaluate(() => {
    window.__printed = [];
    window.open = () => ({ document: { write: (h) => window.__printed.push(h), close() {} }, focus() {} });
  });
  const printOnce = async () => {
    const n = await learner.evaluate(() => window.__printed.length);
    await learner.getByRole('dialog', { name: 'Worksheet' }).getByRole('button', { name: 'Print', exact: true }).click();
    await learner.waitForFunction((n) => window.__printed.length > n, n);
    return learner.evaluate(() => window.__printed[window.__printed.length - 1]);
  };
  await printBtn.click();
  const dialog = learner.getByRole('dialog', { name: 'Worksheet' });
  await dialog.getByRole('checkbox', { name: 'My answers' }).waitFor();
  assert.equal(await dialog.getByRole('checkbox', { name: 'My answers' }).isChecked(), false, 'a clean copy unless the learner chooses');
  assert.equal(await dialog.getByRole('checkbox', { name: 'Answer key on a separate page' }).count(), 0, 'no key while the class does not allow it');
  assert.equal(await dialog.getByText(/Teacher’s notes/).count(), 0, 'no teacher’s notes for learners');
  assert.equal(await dialog.getByRole('button', { name: /Word file/ }).count(), 0);
  assert.equal(await dialog.getByRole('button', { name: 'PDF', exact: true }).count(), 1, 'learners can make a PDF, as teachers do');
  assert.equal(await dialog.getByRole('checkbox', { name: 'Past simple' }).count(), 0, 'every task that shows is printed: nothing to choose');
  await axeOurs(learner, 'learner worksheet dialog');

  const clean = await printOnce();
  assert.match(clean, /Holiday stories/);
  assert.match(clean, /I have never/);
  for (const own of ['class="ex-ans">been', 'class="pick"', 'class="m-mine"', 'class="mine-text"', 'Lisbon. We walked'])
    assert.ok(!clean.includes(own), `without my answers, the copy has none (${own})`);
  assert.ok(!clean.includes('<div class="unit key">'), 'no answer key');

  await dialog.getByRole('checkbox', { name: 'My answers' }).check();
  if (shots) await learner.screenshot({ path: `${shots}/note2-learner-print-dialog.png` });
  const mine = await printOnce();
  assert.ok(mine.includes('<span class="ex-ans">been</span>'), 'the gap has what Mia wrote just now, not the older answer');
  assert.ok(!mine.includes('>gone<'));
  assert.ok(mine.includes('<span class="pick">went</span>'), 'the chosen option is ringed');
  assert.ok(mine.includes('<span class="pick">Lisbon</span>'), 'the chosen quiz answer is ringed');
  // Right-hand items print in a, b, c order: cold, slow, small, wet.
  assert.deepEqual([...mine.matchAll(/class="m-mine">(\w)</g)].map((m) => m[1]), ['a', 'c', 'b'], 'matching rows have the letters Mia chose');
  assert.match(mine, /class="mine-text">We went to the beach</);
  assert.match(mine, /class="mine-text">My best holiday was in Lisbon\. We walked every day/);
  assert.ok(!mine.includes('<div class="unit key">'), 'still no answer key');
  assert.ok(!mine.includes('I went to Lisbon last summer'), 'the model answer stays in the key');
  if (shots) {
    const sheet = await ctx.newPage();
    await sheet.setViewportSize({ width: 900, height: 1270 });
    // As the print window shows it: the page alone, without the app's own styles.
    // On the app's own address, as the print window is, so the worksheet's fonts load.
    await sheet.route(base + '/__printed-sheet', (r) => r.fulfill({ contentType: 'text/html', body: mine }));
    await sheet.goto(base + '/__printed-sheet', { waitUntil: 'networkidle' });
    await sheet.waitForTimeout(800);
    await sheet.screenshot({ path: `${shots}/note2-printed-with-my-answers.png` });
    await sheet.close();
  }
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  // The teacher lets the class print the answer key too.
  await settings(async (panel) => {
    await panel.getByRole('checkbox', { name: /Learners can print the answer key/ }).check();
  });
  await teacher.waitForFunction((p) => JSON.parse(localStorage.getItem('mockfs'))[p].printing?.key === true, classPath);
  await printBtn.click();
  const keyBox = dialog.getByRole('checkbox', { name: 'Answer key on a separate page' });
  await keyBox.waitFor();
  assert.equal(await keyBox.isChecked(), false, 'the learner chooses the key');
  await keyBox.check();
  const keyed = await printOnce();
  assert.ok(keyed.includes('<div class="unit key">'), 'the answer key prints on its own page');
  assert.match(keyed, /Model: I went to Lisbon last summer\./);
  assert.ok(!keyed.includes('class="mine-text"'), 'a clean copy with the key');
  // A learner's key pages are their answer key, not pages "for the teacher".
  assert.ok(keyed.includes('"Key "') && keyed.includes('" for the answer key"'), 'the key pages are named for the learner');
  assert.ok(!keyed.includes('"Teacher "') && !keyed.includes('" for the teacher"'), 'no “Teacher” pages on a learner’s copy');
  await dialog.getByRole('checkbox', { name: 'My answers' }).check();
  const both = await printOnce();
  assert.ok(both.includes('<div class="unit key">') && both.includes('<span class="ex-ans">been</span>'), 'my answers and the key together');
  if (shots) {
    const sheet = await ctx.newPage();
    await sheet.setViewportSize({ width: 900, height: 1270 });
    // On the app's own address, as the print window is, so the worksheet's fonts load.
    await sheet.route(base + '/__printed-sheet', (r) => r.fulfill({ contentType: 'text/html', body: both }));
    await sheet.goto(base + '/__printed-sheet', { waitUntil: 'networkidle' });
    await sheet.waitForTimeout(800);
    await sheet.screenshot({ path: `${shots}/note2-printed-with-my-answers-and-key.png`, fullPage: true });
    await sheet.close();
  }
  await dialog.getByRole('checkbox', { name: 'My answers' }).uncheck();
  // A PDF opens in the viewer to download. Learners have no My Files, so it isn't offered, and
  // closing the viewer doesn't ask about saving there.
  await dialog.getByRole('button', { name: 'PDF', exact: true }).click();
  const viewer = learner.locator('.pv[role="dialog"]');
  await viewer.waitFor({ timeout: 60000 });
  assert.match(await viewer.getAttribute('aria-label'), /Holiday stories · Demo class · Worksheet · with the answer key/, 'the file name says the key is in it');
  await viewer.getByRole('button', { name: 'Download', exact: true }).waitFor();
  assert.equal(await viewer.getByRole('button', { name: /Save in My Files/ }).count(), 0, 'no My Files for learners');
  if (shots) {
    await learner.waitForTimeout(800);
    await learner.screenshot({ path: `${shots}/note2-learner-pdf-download.png` });
  }
  await viewer.getByRole('button', { name: 'Close', exact: true }).click();
  await viewer.waitFor({ state: 'detached' });
  assert.equal(await learner.getByRole('dialog', { name: /isn’t saved in My Files/ }).count(), 0);
  if (shots) {
    await learner.setViewportSize({ width: 390, height: 844 });
    await learner.waitForTimeout(300);
    await learner.screenshot({ path: `${shots}/note2-learner-print-dialog-phone.png` });
    // The viewer as it opens on a phone.
    await dialog.getByRole('button', { name: 'PDF', exact: true }).click();
    await viewer.waitFor({ timeout: 60000 });
    await learner.waitForTimeout(800);
    await learner.screenshot({ path: `${shots}/note2-learner-pdf-download-phone.png` });
    await viewer.getByRole('button', { name: 'Close', exact: true }).click();
    await viewer.waitFor({ state: 'detached' });
    await learner.setViewportSize({ width: 1440, height: 900 });
  }
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  // An exam never prints, and turning printing off takes the button away at once.
  const set = (path, patch) => teacher.evaluate(async ({ path, patch }) => {
    const { updateDoc, doc } = await import('/test/mock/firestore.ts');
    await updateDoc(doc({}, ...path.split('/')), patch);
  }, { path, patch });
  await set(`${classPath}/items/${ITEM}`, { type: 'exam' });
  await printBtn.waitFor({ state: 'detached' });
  await set(`${classPath}/items/${ITEM}`, { type: 'lesson' });
  await printBtn.waitFor();
  await set(classPath, { printing: { learners: false, key: false } });
  await printBtn.waitFor({ state: 'detached' });
  // The teacher's worksheet is as before: the key on by default, teacher's notes and a Word file.
  await teacher.goto(`${base}/class/${demo.classId}/lesson/${ITEM}`);
  await teacher.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click();
  await teacher.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Print', exact: true }).click();
  await teacher.getByRole('menu', { name: 'Print', exact: true }).getByRole('menuitem', { name: /^Worksheet/ }).click();
  const own = teacher.getByRole('dialog', { name: 'Worksheet' });
  await own.getByRole('checkbox', { name: 'Answer key on a separate page' }).waitFor();
  assert.equal(await own.getByRole('checkbox', { name: 'Answer key on a separate page' }).isChecked(), true);
  assert.equal(await own.getByText(/Teacher’s notes/).count(), 1);
  assert.equal(await own.getByRole('button', { name: 'Word file (.docx)' }).count(), 1);
  assert.equal(await own.getByRole('checkbox', { name: 'My answers' }).count(), 0, 'teachers have no learner answers to add');
  await teacher.evaluate(() => {
    window.__printed = [];
    window.open = () => ({ document: { write: (h) => window.__printed.push(h), close() {} }, focus() {} });
  });
  await own.getByRole('button', { name: 'Print', exact: true }).click();
  await teacher.waitForFunction(() => window.__printed.length === 1);
  const teacherSheet = await teacher.evaluate(() => window.__printed[0]);
  assert.ok(teacherSheet.includes('<div class="unit key">') && teacherSheet.includes('Model: I went to Lisbon last summer.'), 'the teacher’s key is complete');
  assert.ok(!teacherSheet.includes('class="mine-text"') && !teacherSheet.includes('class="pick"'), 'no learner’s answers on the teacher’s copy');
  assert.ok(teacherSheet.includes('"Teacher "') && teacherSheet.includes('" for the teacher"'), 'the teacher’s key pages are still the teacher’s');
  console.log('PASS: Class settings → Printing turns learner printing and the key on and off; a learner prints a lesson with or without their own answers (gaps written in, choices ringed, matching letters, sentences on the lines), gets the key only when allowed, and never for an exam. Firebase simulated.');
} catch (e) {
  console.log(await learner?.locator('body').innerText().catch(() => ''));
  throw e;
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
