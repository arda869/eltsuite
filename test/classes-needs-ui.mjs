// SOW-004 (3.08, 3.09): the Classes list counts work to mark and corrections, live, and shows no
// count when nothing waits; each item on the class page shows its kind, the learners' progress,
// what needs marking and who has it open. Firebase is simulated (test/mock); no AI calls.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const port = process.env.NEEDS_UI_PORT || '5246';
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
// WCAG A and AA problems in the parts this change adds.
const OURS = /kind-tile|cw-|ch-card|online-dot/;
async function axeOurs(p, name) {
  await p.addScriptTag({ content: readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8') });
  const found = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations
    .flatMap((v) => v.nodes.map((n) => ({ id: v.id, target: n.target.join(' '), html: n.html.slice(0, 160) }))));
  const ours = found.filter((v) => OURS.test(v.target) || OURS.test(v.html));
  assert.deepEqual(ours, [], `${name}: accessibility problems in the new parts`);
}
const ITEM = 'needs-lesson', TASK = 'needs-write';
try {
  for (let i = 0; i < 120 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
  teacher = await ctx.newPage();
  teacher.setDefaultTimeout(30000);
  await teacher.goto(base + '/dev.html?seed');
  await ready(teacher);
  await teacher.waitForFunction(() => !!localStorage.getItem('mockdemo'));
  // A homework with one long answer to write, shown to the class.
  const demo = await teacher.evaluate(async ({ ITEM, TASK }) => {
    const demo = JSON.parse(localStorage.getItem('mockdemo'));
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    const base = fs[`classes/${demo.classId}/items/${demo.itemId}`];
    fs[`classes/${demo.classId}/items/${ITEM}`] = { ...base, type: 'homework', title: 'Postcards from a trip', order: 90, hidden: false, locked: false, taskCount: 1, schedule: null };
    fs[`classes/${demo.classId}/items/${ITEM}/tasks/${TASK}`] = { kind: 'task', title: 'Write a postcard', instructions: 'Write to a friend about a trip.', order: 0, hidden: false, locked: false,
      content: { type: 'doc', content: [{ type: 'writing', attrs: { id: 'w1', minWords: 0 } }] } };
    fs[`classes/${demo.classId}/items/${ITEM}/tasks/${TASK}/private/key`] = { w1: { kind: 'writing', model: '' } };
    // Another homework, in no topic, so rows in two topics show a state.
    fs[`classes/${demo.classId}/items/needs-diary`] = { ...base, topicId: null, type: 'homework', title: 'A diary for a week', order: 91, hidden: false, locked: false, taskCount: 1, schedule: null, due: null };
    localStorage.setItem('mockfs', JSON.stringify(fs));
    const mia = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${demo.classId}/members/`) && v.displayName === 'Mia Chan');
    return { ...demo, miaUid: mia[0].split('/').pop() };
  }, { ITEM, TASK });
  const card = teacher.locator('.ch-card').filter({ has: teacher.locator(`a[href="/class/${demo.classId}"]`) }).first();
  const waits = card.locator('.cw-note.wait');
  await teacher.goto(base + '/classes');
  await card.waitFor();
  await teacher.waitForTimeout(1500); // the counts load after the card
  assert.equal(await waits.count(), 0, 'a class with nothing waiting shows no count');
  assert.doesNotMatch(await card.innerText(), /Nothing needs you/, 'and says nothing about it');

  // A learner hands in the homework. The teacher's list counts it without a reload.
  learner = await ctx.newPage();
  learner.setDefaultTimeout(30000);
  await learner.goto(base + '/dev.html?as=Mia');
  await ready(learner);
  await learner.waitForFunction(() => !!sessionStorage.getItem('mockuid') && sessionStorage.getItem('mockuid') !== 'teacher1');
  await learner.goto(`${base}/learn/${ITEM}`);
  await learner.getByPlaceholder('Write your answer here').fill('Dear Sam, we went to the coast and swam every morning. The town was quiet and the food was great.');
  await learner.getByRole('button', { name: 'Hand in', exact: true }).click();
  await teacher.waitForFunction((cid) => [...document.querySelectorAll('.ch-card')].some((c) => c.querySelector(`a[href="/class/${cid}"]`) && c.querySelector('.cw-note.wait[data-need="mark"]')?.textContent?.replace(/\s+/g, ' ').trim() === '1 to mark'), demo.classId);
  assert.equal(await waits.count(), 1, 'one count shows when something waits');
  assert.equal(await waits.first().getAttribute('href'), `/class/${demo.classId}?tab=reports&view=mark`, 'the count opens the class at its work to mark');
  const stored = await teacher.evaluate(({ cid, uid, TASK }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${cid}/answers/${TASK}_${uid}`], { cid: demo.classId, uid: demo.miaUid, TASK });
  assert.deepEqual(stored.toMark, ['w1'], 'handing in records the long answer to read');
  assert.equal(stored.waiting, true);

  // Marking it clears the count, again without a reload.
  await teacher.evaluate(async ({ cid, uid, TASK }) => {
    const { saveMark } = await import('/src/lib/tasks.ts');
    await saveMark(cid, TASK, uid, 'w1', { score: 4, max: 5, comment: 'Lovely details.' });
  }, { cid: demo.classId, uid: demo.miaUid, TASK });
  await waits.first().waitFor({ state: 'detached' });
  assert.equal(await waits.count(), 0, 'marked work leaves no count');

  // The teacher asks for a correction; the learner sends it back and the list counts it.
  await teacher.evaluate(async ({ cid, uid, TASK }) => {
    const { setCorrection } = await import('/src/lib/tasks.ts');
    await setCorrection(cid, TASK, uid, 'w1', { status: 'open', before: 'swam', at: Date.now() });
  }, { cid: demo.classId, uid: demo.miaUid, TASK });
  await learner.getByRole('button', { name: 'Send my corrections', exact: true }).click();
  await teacher.waitForFunction((cid) => [...document.querySelectorAll('.ch-card')].some((c) => c.querySelector(`a[href="/class/${cid}"]`) && c.querySelector('.cw-note.wait[data-need="corrections"]')?.textContent?.replace(/\s+/g, ' ').trim() === '1 correction'), demo.classId);
  await axeOurs(teacher, 'Classes list');
  if (shots) await teacher.screenshot({ path: `${shots}/3.08-classes-list-counts.png` });

  // The count opens the class with its work to mark in front.
  await waits.first().click();
  await teacher.locator('.rp-views').getByRole('tab', { name: /^To mark/, selected: true }).waitFor();
  await teacher.locator('.rp-marks button').filter({ hasText: 'Mia Chan' }).waitFor();

  // The class page: each row's kind, progress, what to mark and who is here now.
  await teacher.goto(`${base}/class/${demo.classId}`);
  const row = teacher.locator(`#item-${ITEM}`);
  await row.waitFor();
  assert.equal(await row.locator('.kind-tile').getAttribute('data-kind'), 'self', 'homework set before is self-practice');
  // One short note a row, the one that matters most: who is in it now, by name for screen readers.
  await row.locator('.cw-note[data-note="here"]').filter({ hasText: '1 in it now' }).waitFor();
  assert.match(await row.locator('.cw-note').textContent(), /Mia Chan/, 'who is here is named for screen readers');
  assert.equal(await row.locator('.cw-note').count(), 1, 'a row has one note');
  // What waits for the teacher is in one line above the list, and opens the work itself, ready to look at.
  const needs = teacher.locator('.cw-needs');
  await needs.filter({ hasText: 'correction' }).waitFor();
  await needs.click();
  const work = teacher.getByRole('dialog', { name: 'Mia Chan', exact: true });
  await work.getByText('Before', { exact: true }).waitFor();
  await work.getByRole('button', { name: 'Approve', exact: true }).waitFor();
  assert.equal((await work.innerText()).split('The town was quiet').length - 1, 1, 'the learner’s writing is there to look at, once');
  assert.equal(await work.getByLabel('A comment for the learner').inputValue(), 'Lovely details.', 'the comment already given is there');
  await axeOurs(teacher, 'Marking window');
  if (shots) await teacher.screenshot({ path: `${shots}/mark-window.png` });
  // A mark is kept when the teacher goes on: there is no Save to forget.
  await work.locator('.mark-score input').fill('5');
  await work.getByRole('button', { name: 'Done', exact: true }).click();
  await work.waitFor({ state: 'detached' });
  await teacher.waitForFunction(([cid, uid, task]) => { const fs = JSON.parse(localStorage.mockfs || '{}'); return Object.entries(fs).some(([k, v]) => k.startsWith(`classes/${cid}/answers/`) && v.learnerUid === uid && v.taskId === task && v.marks?.w1?.score === 5); }, [demo.classId, demo.miaUid, TASK]);
  // Reports lists the same work, and opens it in the same window.
  await teacher.getByRole('button', { name: 'Reports', exact: true }).click();
  await teacher.getByRole('tab', { name: /^To mark ?1$/ }).click();
  await teacher.locator('.rp-marks button').filter({ hasText: 'Mia Chan' }).click();
  await work.getByRole('button', { name: 'Approve', exact: true }).waitFor();
  await teacher.keyboard.press('Escape');
  await work.waitFor({ state: 'detached' });
  await teacher.getByRole('button', { name: 'Lessons', exact: true }).click();
  // The other row, with nothing waiting, says how far learners are.
  await teacher.locator('#item-needs-diary .cw-note[data-note="done"]').filter({ hasText: '0 of 6 done' }).waitFor();
  await axeOurs(teacher, 'Class page');
  // The type changes from the row's menu, and Undo puts back what was stored.
  await row.getByRole('button', { name: /^More for / }).click();
  await teacher.getByRole('menuitem', { name: 'Change type…', exact: true }).click();
  assert.equal(await teacher.getByRole('menuitemradio', { name: 'Self-practice', exact: true }).getAttribute('aria-checked'), 'true');
  assert.equal(await teacher.getByRole('menuitemradio', { name: 'Exam', exact: true }).count(), 0, 'new exams can’t be made');
  await teacher.getByRole('menuitemradio', { name: 'Online lesson', exact: true }).click();
  await teacher.waitForFunction((id) => document.querySelector(`#item-${id} .kind-tile`)?.getAttribute('data-kind') === 'online', ITEM);
  await teacher.locator('.undo-toast-btn').click();
  await teacher.waitForFunction((id) => document.querySelector(`#item-${id}`)?.getAttribute('data-type') === 'homework', ITEM);
  if (shots) {
    await row.scrollIntoViewIfNeeded();
    await teacher.screenshot({ path: `${shots}/3.09-class-page-rows.png` });
  }

  // An answer from before the flag existed is counted once a teacher opens the class.
  await teacher.evaluate(async ({ cid, ITEM, TASK }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    const leo = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${cid}/members/`) && v.displayName === 'Leo Wong');
    const uid = leo[0].split('/').pop();
    const { setDoc, doc } = await import('/test/mock/firestore.ts');
    await setDoc(doc({}, 'classes', cid, 'answers', `${TASK}_${uid}`), { learnerUid: uid, learnerId: leo[1].learnerId, itemId: ITEM, taskId: TASK, responses: { w1: 'An older postcard.' }, checked: true, score: 0, total: 0 });
  }, { cid: demo.classId, ITEM, TASK });
  await needs.filter({ hasText: '1 answer to mark' }).filter({ hasText: 'correction' }).waitFor(); // both wait: the line says both
  await teacher.waitForFunction(({ cid, TASK }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`classes/${cid}/answers/${TASK}_`) && v.responses?.w1 === 'An older postcard.' && v.waiting === true && v.toMark?.[0] === 'w1'), { cid: demo.classId, TASK });
  await teacher.goto(base + '/classes');
  await teacher.waitForFunction((cid) => [...document.querySelectorAll('.ch-card')].some((c) => c.querySelector(`a[href="/class/${cid}"]`) && c.querySelector('.cw-note.wait[data-need="mark"]')?.textContent?.replace(/\s+/g, ' ').trim() === '1 to mark'), demo.classId);
  // The first time the Classes list shows a class in a browser, work from before the counts began
  // is counted there too, without opening the class. Older answers with nothing to mark stay as
  // they were.
  const older = await teacher.evaluate(async ({ cid, ITEM, TASK }) => {
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    const who = (name) => { const [k, v] = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${cid}/members/`) && v.displayName === name); return { uid: k.split('/').pop(), learnerId: v.learnerId }; };
    const sara = who('Sara Lee'), ken = who('Ken Ho');
    fs[`classes/${cid}/answers/${TASK}_${sara.uid}`] = { learnerUid: sara.uid, learnerId: sara.learnerId, itemId: ITEM, taskId: TASK, responses: { w1: 'A postcard from last year.' }, checked: true, score: 0, total: 0 };
    fs[`classes/${cid}/answers/${TASK}_${ken.uid}`] = { learnerUid: ken.uid, learnerId: ken.learnerId, itemId: ITEM, taskId: TASK, responses: {}, checked: true, score: 0, total: 0 };
    localStorage.setItem('mockfs', JSON.stringify(fs));
    Object.keys(localStorage).filter((k) => k.startsWith('ll.waitingSettled:')).forEach((k) => localStorage.removeItem(k));
    return { sara: `classes/${cid}/answers/${TASK}_${sara.uid}`, ken: `classes/${cid}/answers/${TASK}_${ken.uid}` };
  }, { cid: demo.classId, ITEM, TASK });
  await teacher.goto(base + '/classes');
  await teacher.waitForFunction((cid) => [...document.querySelectorAll('.ch-card')].some((c) => c.querySelector(`a[href="/class/${cid}"]`) && c.querySelector('.cw-note.wait[data-need="mark"]')?.textContent?.replace(/\s+/g, ' ').trim() === '2 to mark'), demo.classId);
  const [saraNow, kenNow] = await teacher.evaluate(({ sara, ken }) => { const fs = JSON.parse(localStorage.getItem('mockfs')); return [fs[sara], fs[ken]]; }, older);
  assert.equal(saraNow.waiting, true, 'older work to mark is flagged from the Classes list');
  assert.deepEqual(saraNow.toMark, ['w1']);
  assert.equal(kenNow.waiting, undefined, 'an older answer with nothing to mark is left as it was');
  assert.equal(kenNow.toMark, undefined);

  // Who is here drops off when a learner goes, without a reload: no heartbeat for over a minute.
  const quiet = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const watch = await quiet.newPage();
  watch.setDefaultTimeout(30000);
  await watch.clock.install();
  await watch.goto(base + '/dev.html?seed');
  await ready(watch);
  await watch.waitForFunction(() => !!localStorage.getItem('mockdemo'));
  const fresh = await watch.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem('mockdemo'));
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    const [k, v] = Object.entries(fs).find(([k, v]) => k.startsWith(`classes/${d.classId}/members/`) && v.displayName === 'Mia Chan');
    const { setDoc, doc, serverTimestamp } = await import('/test/mock/firestore.ts');
    await setDoc(doc({}, 'classes', d.classId, 'presence', k.split('/').pop()), { name: 'Mia Chan', learnerId: v.learnerId, itemId: d.itemId, taskId: '', avatar: '', at: serverTimestamp() });
    return d;
  });
  await watch.goto(`${base}/class/${fresh.classId}`);
  await watch.locator(`#item-${fresh.itemId} .cw-note[data-note="here"]`).filter({ hasText: '1 in it now' }).waitFor();
  await watch.clock.fastForward(120000);
  await watch.locator('.cw-note[data-note="here"]').waitFor({ state: 'detached', timeout: 15000 });
  assert.equal(await watch.locator('.online-dot').count(), 0, 'the online dot goes too');
  await quiet.close();
  console.log('PASS: live counts of work to mark and corrections on the Classes list, none when nothing waits; class page rows show their type, progress and who is here; one line says what waits; older answers are counted, on the Classes list too; who is here drops off when a learner goes. Firebase simulated.');
} catch (e) {
  console.log(await teacher?.locator('body').innerText().catch(() => ''));
  throw e;
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
