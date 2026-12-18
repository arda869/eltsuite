// SOW-004 (Arda's note): a learner who goes back to an earlier lesson, or to a class the teacher
// has since archived, finds their answers still there. Answers are saved per task per learner in
// classes/{class}/answers/{task}_{learner}; a local draft covers the moments before a save lands.
// Firebase is simulated (test/mock); no AI calls.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const port = process.env.RETURN_UI_PORT || '5247';
const shots = process.env.SHOTS_DIR || '';
const base = `http://127.0.0.1:${port}`;
const up = () => fetch(base + '/dev.html').then((r) => r.ok, () => false);
// The mock is seeded and the page has settled. On a cold start Vite reloads the page once while it
// prepares its modules, which would cut off a seeding step that started too early.
const ready = async (p) => {
  const seeded = () => p.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return true; }, null, { timeout: 180000 });
  await seeded();
  await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await seeded();
};
const server = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser, teacher, learner;
const gaps = (p) => p.locator('.frame-body input[aria-label^="Question"], .task-body input[aria-label^="Question"], main input[aria-label^="Question"]');
const values = (p) => gaps(p).evaluateAll((els) => els.map((e) => e.value));
try {
  for (let i = 0; i < 120 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext(shots ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 860 } });
  teacher = await ctx.newPage();
  teacher.setDefaultTimeout(30000);
  await teacher.goto(base + '/dev.html?seed');
  await ready(teacher);
  await teacher.waitForFunction(() => !!localStorage.getItem('mockdemo'));
  // Two lessons shown to the class, each with one gap fill.
  const ids = await teacher.evaluate(async () => {
    const demo = JSON.parse(localStorage.getItem('mockdemo'));
    const { importLesson } = await import('/src/lib/textformat.ts');
    const { createLessonFromImport } = await import('/src/lib/transfer.ts');
    const { updateDoc, doc } = await import('/test/mock/firestore.ts');
    const make = async (title, body) => {
      const pk = importLesson(`# ${title}\n\n## Task 1: Gaps\n${body}\n`);
      const id = await createLessonFromImport(demo.classId, null, pk.title, pk.tasks);
      await updateDoc(doc({}, 'classes', demo.classId, 'items', id), { hidden: false, order: title === 'Trips we remember' ? 80 : 81 });
      return id;
    };
    const a = await make('Trips we remember', 'I have never {{been}} to Rome.\n\nShe {{went}} home early.');
    const b = await make('Weekend plans', 'We are {{going}} to the beach.\n\nThey {{will}} call you later.');
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    const mia = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${demo.classId}/members/`) && v.displayName === 'Mia Chan');
    const task = (item) => Object.keys(fs).find((k) => k.startsWith(`classes/${demo.classId}/items/${item}/tasks/`) && k.split('/').length === 6).split('/').pop();
    return { classId: demo.classId, a, b, taskA: task(a), taskB: task(b), uid: mia[0].split('/').pop() };
  });

  learner = await ctx.newPage();
  learner.setDefaultTimeout(30000);
  await learner.goto(base + '/dev.html?as=Mia');
  await ready(learner);
  await learner.waitForFunction(() => !!sessionStorage.getItem('mockuid') && sessionStorage.getItem('mockuid') !== 'teacher1');
  const home = async () => {
    // Leave through the app, as a learner does, not by reloading the page.
    await learner.evaluate(() => { history.pushState({}, '', '/'); dispatchEvent(new PopStateEvent('popstate')); });
    await learner.getByText('Weekend plans', { exact: true }).first().waitFor();
  };
  const open = async (title, id) => {
    // A learner without a picture is asked to choose one first.
    const picker = learner.getByRole('dialog', { name: 'Choose a profile picture' });
    if (await picker.isVisible().catch(() => false)) { await picker.getByRole('radio', { name: 'Fox' }).click(); await picker.waitFor({ state: 'detached' }); }
    await learner.getByText(title, { exact: true }).first().click();
    await learner.waitForURL(`**/learn/${id}`);
    await gaps(learner).first().waitFor();
  };

  // Lesson A: answer and leave straight away, before the autosave would run.
  await learner.goto(`${base}/learn/${ids.a}`);
  await gaps(learner).first().waitFor();
  await gaps(learner).nth(0).fill('been');
  await gaps(learner).nth(1).fill('went');
  await home();
  // Leaving the lesson saves the answers with the class straight away.
  await learner.waitForFunction(({ cid, t, u }) => Object.values(JSON.parse(localStorage.getItem('mockfs'))[`classes/${cid}/answers/${t}_${u}`]?.responses ?? {}).sort().join() === 'been,went', { cid: ids.classId, t: ids.taskA, u: ids.uid }, { timeout: 5000 });

  // Lesson B: answer and check.
  await open('Weekend plans', ids.b);
  await gaps(learner).nth(0).fill('going');
  await gaps(learner).nth(1).fill('will');
  await learner.getByRole('button', { name: /^Check/ }).click();
  await learner.waitForFunction(({ cid, t, u }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${cid}/answers/${t}_${u}`]?.checked === true, { cid: ids.classId, t: ids.taskB, u: ids.uid });
  await home();

  // Back to lesson A: the answers are there.
  await open('Trips we remember', ids.a);
  await learner.waitForFunction(() => [...document.querySelectorAll('input[aria-label^="Question"]')].map((e) => e.value).join() === 'been,went');
  // They are saved with the class, not only in this browser: without the local draft they still load.
  await learner.waitForFunction(({ cid, t, u }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${cid}/answers/${t}_${u}`]?.responses && Object.values(JSON.parse(localStorage.getItem('mockfs'))[`classes/${cid}/answers/${t}_${u}`].responses).sort().join() === 'been,went', { cid: ids.classId, t: ids.taskA, u: ids.uid });
  await learner.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ll.answerDraft:')).forEach((k) => localStorage.removeItem(k)));
  await learner.reload();
  await gaps(learner).first().waitFor();
  await learner.waitForFunction(() => [...document.querySelectorAll('input[aria-label^="Question"]')].map((e) => e.value).join() === 'been,went');

  // Lesson B keeps its answers and that it was checked: the result shows, not empty gaps.
  await learner.goto(`${base}/learn/${ids.b}`);
  await learner.getByText('2 of 2 correct', { exact: true }).waitFor();
  const shown = await learner.locator('main').innerText();
  assert.match(shown, /going/);
  assert.match(shown, /will/);
  assert.equal(await gaps(learner).count(), 0, 'a checked task shows the answers, not empty gaps');
  assert.equal(await learner.getByRole('button', { name: /^Check/ }).count(), 0, 'a checked task does not ask to be checked again');

  // The teacher archives the class. Going back to it, the learner still finds every answer.
  await teacher.evaluate(async (cid) => {
    const { updateDoc, doc } = await import('/test/mock/firestore.ts');
    await updateDoc(doc({}, 'classes', cid), { status: 'archived' });
  }, ids.classId);
  await learner.goto(base + '/');
  await learner.getByText('Trips we remember', { exact: true }).first().waitFor();
  await open('Trips we remember', ids.a);
  await learner.waitForFunction(() => [...document.querySelectorAll('input[aria-label^="Question"]')].map((e) => e.value).join() === 'been,went');
  assert.deepEqual(await values(learner), ['been', 'went']);
  if (shots) {
    await learner.waitForTimeout(500);
    await learner.screenshot({ path: `${shots}/note1-answers-return.png` });
    await learner.setViewportSize({ width: 390, height: 844 });
    await learner.waitForTimeout(500);
    await learner.screenshot({ path: `${shots}/note1-answers-return-phone.png` });
  }
  console.log('PASS: answers stay when a learner goes back to an earlier lesson (saved with the class, not only in the browser), a checked task stays checked, and an archived class keeps every answer. Firebase simulated.');
} catch (e) {
  console.log(await learner?.locator('body').innerText().catch(() => ''));
  throw e;
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
