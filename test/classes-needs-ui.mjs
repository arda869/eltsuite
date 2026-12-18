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
  const seeded = () => p.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return true; }, null, { timeout: 180000 });
  await seeded();
  await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await seeded();
};
const server = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser, teacher, learner;
// WCAG A and AA problems in the parts this change adds.
const OURS = /kind-tile|item-sub|item-state|state-chip|item-here|item-progress|th-need|rail-learners|rail-needs|online-dot/;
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
  const card = teacher.locator('.class-card').filter({ has: teacher.locator(`a[href="/class/${demo.classId}"]`) }).first();
  const waits = card.locator('.th-need.wait');
  await teacher.goto(base + '/classes');
  await card.waitFor();
  await card.locator('.th-need.calm').waitFor();
  assert.equal(await waits.count(), 0, 'a class with nothing waiting shows no count');

  // A learner hands in the homework. The teacher's list counts it without a reload.
  learner = await ctx.newPage();
  learner.setDefaultTimeout(30000);
  await learner.goto(base + '/dev.html?as=Mia');
  await ready(learner);
  await learner.waitForFunction(() => !!sessionStorage.getItem('mockuid') && sessionStorage.getItem('mockuid') !== 'teacher1');
  await learner.goto(`${base}/learn/${ITEM}`);
  await learner.getByPlaceholder('Write your answer here').fill('Dear Sam, we went to the coast and swam every morning. The town was quiet and the food was great.');
  await learner.getByRole('button', { name: 'Hand in', exact: true }).click();
  await teacher.waitForFunction((cid) => [...document.querySelectorAll('.class-card')].some((c) => c.querySelector(`a[href="/class/${cid}"]`) && c.querySelector('.th-need.wait[data-need="mark"]')?.textContent?.replace(/\s+/g, ' ').trim() === '1 to mark'), demo.classId);
  assert.equal(await card.locator('.th-need.calm').count(), 0, 'the calm line goes when something waits');
  assert.equal(await waits.first().getAttribute('href'), `/class/${demo.classId}`, 'the count opens the class');
  const stored = await teacher.evaluate(({ cid, uid, TASK }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${cid}/answers/${TASK}_${uid}`], { cid: demo.classId, uid: demo.miaUid, TASK });
  assert.deepEqual(stored.toMark, ['w1'], 'handing in records the long answer to read');
  assert.equal(stored.waiting, true);

  // Marking it clears the count, again without a reload.
  await teacher.evaluate(async ({ cid, uid, TASK }) => {
    const { saveMark } = await import('/src/lib/tasks.ts');
    await saveMark(cid, TASK, uid, 'w1', { score: 4, max: 5, comment: 'Lovely details.' });
  }, { cid: demo.classId, uid: demo.miaUid, TASK });
  await card.locator('.th-need.calm').waitFor();
  assert.equal(await waits.count(), 0, 'marked work leaves no count');

  // The teacher asks for a correction; the learner sends it back and the list counts it.
  await teacher.evaluate(async ({ cid, uid, TASK }) => {
    const { setCorrection } = await import('/src/lib/tasks.ts');
    await setCorrection(cid, TASK, uid, 'w1', { status: 'open', before: 'swam', at: Date.now() });
  }, { cid: demo.classId, uid: demo.miaUid, TASK });
  await learner.getByRole('button', { name: 'Send my corrections', exact: true }).click();
  await teacher.waitForFunction((cid) => [...document.querySelectorAll('.class-card')].some((c) => c.querySelector(`a[href="/class/${cid}"]`) && c.querySelector('.th-need.wait[data-need="corrections"]')?.textContent?.replace(/\s+/g, ' ').trim() === '1 correction'), demo.classId);
  await axeOurs(teacher, 'Classes list');
  if (shots) await teacher.screenshot({ path: `${shots}/3.08-classes-list-counts.png` });

  // The class page: each row's kind, progress, what to mark and who is here now.
  await teacher.goto(`${base}/class/${demo.classId}`);
  const row = teacher.locator(`#item-${ITEM}`);
  await row.waitFor();
  assert.equal(await row.locator('.kind-tile').getAttribute('data-type'), 'homework');
  assert.match((await row.locator('.item-sub').innerText()).replace(/\s+/g, ' '), /^Homework · 1 task$/);
  await row.locator('.state-chip[data-need="corrections"]').filter({ hasText: '1 correction' }).waitFor();
  assert.equal(await row.locator('.state-chip[data-need="corrections"]').getAttribute('href'), `/class/${demo.classId}/lesson/${ITEM}?task=${TASK}`, 'the chip opens the task that waits');
  await row.locator('.item-progress').filter({ hasText: 'Done 1 of 6' }).waitFor();
  await row.locator('.item-here').filter({ hasText: '1 here now' }).waitFor();
  assert.match(await row.locator('.item-here').textContent(), /Mia Chan/, 'who is here is named for screen readers');
  await teacher.locator('.class-rail .rail-learners li.is-online').filter({ hasText: 'Mia Chan' }).waitFor();
  await teacher.locator('.class-rail .rail-needs').filter({ hasText: 'correction waiting' }).waitFor();
  // The state sits next to the row's own buttons in every topic: nothing (such as the move
  // buttons that show on hover, whose width follows the topic's name) comes between them.
  const gaps = await teacher.locator('.item').evaluateAll((rows) => rows.filter((r) => r.querySelector('.item-state')?.childElementCount).map((r) => {
    const state = r.querySelector('.item-state').getBoundingClientRect();
    const status = r.querySelector('.status').getBoundingClientRect();
    return { id: r.id, gap: Math.round(status.left - state.right) };
  }));
  assert.ok(gaps.length >= 2, 'rows in more than one topic show a state: ' + JSON.stringify(gaps));
  assert.ok(gaps.every((g) => g.gap >= 0 && g.gap <= 16), 'each row’s state sits next to its own buttons: ' + JSON.stringify(gaps));
  await axeOurs(teacher, 'Class page');
  // The kind changes from the row's menu, not a dropdown on every row.
  assert.equal(await teacher.locator('.item .sel.type-pick').count(), 0);
  await row.getByRole('button', { name: 'More', exact: true }).click();
  assert.equal(await row.getByRole('menuitemradio', { name: 'Homework', exact: true }).getAttribute('aria-checked'), 'true');
  await row.getByRole('menuitemradio', { name: 'Exam', exact: true }).click();
  await teacher.waitForFunction((id) => document.querySelector(`#item-${id} .kind-tile`)?.getAttribute('data-type') === 'exam', ITEM);
  await row.getByRole('button', { name: 'More', exact: true }).click();
  await row.getByRole('menuitemradio', { name: 'Homework', exact: true }).click();
  await teacher.waitForFunction((id) => document.querySelector(`#item-${id} .kind-tile`)?.getAttribute('data-type') === 'homework', ITEM);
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
  await row.locator('.state-chip[data-need="mark"]').filter({ hasText: '1 to mark' }).waitFor();
  await teacher.waitForFunction(({ cid, TASK }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`classes/${cid}/answers/${TASK}_`) && v.responses?.w1 === 'An older postcard.' && v.waiting === true && v.toMark?.[0] === 'w1'), { cid: demo.classId, TASK });
  await teacher.goto(base + '/classes');
  await teacher.waitForFunction((cid) => [...document.querySelectorAll('.class-card')].some((c) => c.querySelector(`a[href="/class/${cid}"]`) && c.querySelector('.th-need.wait[data-need="mark"]')?.textContent?.replace(/\s+/g, ' ').trim() === '1 to mark'), demo.classId);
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
  await teacher.waitForFunction((cid) => [...document.querySelectorAll('.class-card')].some((c) => c.querySelector(`a[href="/class/${cid}"]`) && c.querySelector('.th-need.wait[data-need="mark"]')?.textContent?.replace(/\s+/g, ' ').trim() === '2 to mark'), demo.classId);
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
  await watch.locator(`#item-${fresh.itemId} .item-here`).filter({ hasText: '1 here now' }).waitFor();
  await watch.locator('.class-rail .rail-learners li.is-online').filter({ hasText: 'Mia Chan' }).waitFor();
  await watch.clock.fastForward(120000);
  await watch.locator('.item-here').waitFor({ state: 'detached', timeout: 15000 });
  assert.equal(await watch.locator('.class-rail .rail-learners li.is-online').count(), 0, 'the online dot goes too');
  await quiet.close();
  console.log('PASS: live counts of work to mark and corrections on the Classes list, none when nothing waits; class page rows show kind, progress, marking and who is here; older answers are counted, on the Classes list too; the state sits by each row’s buttons; who is here drops off when a learner goes. Firebase simulated.');
} catch (e) {
  console.log(await teacher?.locator('body').innerText().catch(() => ''));
  throw e;
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
