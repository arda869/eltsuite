// View › Lesson plan, as a teacher uses it: the plan is the lesson, its Procedure is the task's own teacher's notes,
// what is written saves by itself, print and Word have it, and learners never see any of it.
// Run with the test dev server: BASE_URL=http://localhost:5197 node test/lesson-plan-ui.mjs (SHOTS=<folder> for pictures).
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { AIMS, FACTS, MINUTES, NOTES, PLAN, WAYS } from './lesson-plan-example.mjs';
const BASE = process.env.BASE_URL ?? 'http://localhost:5197', SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ headless: true }), ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1, acceptDownloads: true }), p = await ctx.newPage(), errors = [];
p.setDefaultNavigationTimeout(180000);
p.on('pageerror', (e) => errors.push(e.message));
const say = (m) => console.log('ok  ' + m);
const shot = async (name, page = p) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
const until = async (f, m) => { for (let i = 0; i < 60; i++) { if (await f()) return; await p.waitForTimeout(100); } assert.fail(m); };
const menu = async (...rows) => {
  await p.getByRole('menuitem', { name: rows[0], exact: true }).first().click();
  for (const r of rows.slice(1)) await p.locator('[role=menuitem], [role=menuitemcheckbox], [role=menuitemradio]').filter({ hasText: r }).last().click();
};
const plan = p.locator('.lplan'), field = (name) => plan.getByRole('textbox', { name, exact: true });

await p.goto(BASE + '/dev.html?seed&as=teacher');
await p.waitForFunction(() => window.__mockDone && !!localStorage.mockdemo, null, { timeout: 180000 });
const ids = await p.evaluate(async () => {
  const d = JSON.parse(localStorage.mockdemo), fs = await import('/test/mock/firestore.ts');
  await fs.updateDoc(fs.doc({}, 'classes', d.classId), { name: 'B1 Evening' });
  const at = `classes/${d.classId}/items/${d.itemId}/tasks/`, all = JSON.parse(localStorage.getItem('mockfs'));
  const rows = Object.entries(all).filter(([k]) => k.startsWith(at) && !k.slice(at.length).includes('/')).map(([k, v]) => ({ id: k.slice(at.length), ...v })).sort((a, b) => a.order - b.order);
  return { ...d, sections: rows.filter((r) => r.kind === 'section').map((r) => ({ id: r.id, title: r.title })), tasks: rows.filter((r) => r.kind !== 'section').map((r) => r.id) };
});
const planPath = `classes/${ids.classId}/items/${ids.itemId}/private/plan`, notePath = (i) => `classes/${ids.classId}/items/${ids.itemId}/tasks/${ids.tasks[i]}/private/notes`;
await p.goto(`${BASE}/class/${ids.classId}/lesson/${ids.itemId}?as=teacher`);
await p.locator('.task-row').first().click();
await p.locator('.task-frame .ProseMirror').first().waitFor();

// In from the View menu, and nothing is saved by looking.
await menu('View', 'Lesson plan');
await field('Main aim').waitFor();
assert.ok(await plan.getByRole('button', { name: /Fill in what’s missing/ }).isDisabled(), 'the AI button waits for AI to be switched on');
assert.equal((await db())[planPath], undefined, 'opening the plan writes nothing');
const stageNames = await plan.locator('.lplan-stage').allTextContents();
assert.deepEqual(stageNames, ['Warm-up', 'Grammar', 'Speaking and writing'], 'the lesson’s sections are its stages');
assert.equal(await plan.locator('.lplan-steps [data-row]').count(), 6, 'and each task is a row in its stage');
assert.equal(await p.locator('.pn').count(), 0, 'the notes under the task are not shown twice');
assert.match(await plan.locator('[data-row]').nth(1).locator('.lplan-notes').innerText(), /finished time \(yesterday, last year\)/, 'the Procedure is the task’s own notes');
assert.match(await plan.locator('[data-row]').nth(0).locator('.is-editor-empty').first().getAttribute('data-placeholder'), /Work in pairs/, 'a task with no notes starts from its instruction, not saved');
say('the plan opens from View, made from the lesson');

// Writing on the page.
await field('Main aim').fill(PLAN.aim);
await plan.getByRole('button', { name: 'Grammar', exact: true }).first().click();
await field('Problem 1').fill(PLAN.problems[0].p); await field('Solution 1').fill(PLAN.problems[0].s);
await field('Problem 2').waitFor();
await plan.getByRole('textbox', { name: /^Minutes for/ }).first().fill('8');
await plan.getByRole('textbox', { name: 'Length, in minutes' }).fill('60');
await until(async () => { const d = (await db())[planPath]; return d?.aim === PLAN.aim && d.problems?.length === 1 && d.focus?.[0] === 'Grammar' && d.stages?.[ids.tasks[0]]?.minutes === 8 && d.facts?.length === '60'; }, 'the plan saves by itself');
assert.match(await plan.getByRole('status').last().innerText(), /adds up to 8 minutes/i);
assert.equal(await plan.locator('.lplan-lang').count(), 1, 'a grammar lesson has a language analysis to fill in');
say('what is written saves by itself');

// The Procedure and the teacher's notes are one text.
const first = plan.locator('[data-row]').first().locator('.ProseMirror');
await first.click(); await p.keyboard.type('Pairs take turns to draw a card and ask.');
await until(async () => /draw a card and ask/.test((await db())[notePath(0)]?.text ?? ''), 'the notes are saved from the plan');
assert.ok(!JSON.stringify((await db())[planPath]).includes('draw a card'), 'and not kept a second time in the plan');
assert.equal(await p.locator('.lesson-tools-row').count(), 0, 'no row of tools that do nothing here');
await p.keyboard.press('Control+a'); await plan.getByRole('toolbar', { name: 'Notes formatting' }).getByRole('button', { name: 'Bold' }).click();
await until(async () => /"bold"/.test(JSON.stringify((await db())[notePath(0)]?.doc ?? '')), 'the notes have their own tools while they are written');
await plan.getByRole('button', { name: 'Back to the task' }).click();
await p.locator('.pn .ProseMirror').waitFor();
await until(async () => /draw a card and ask/.test(await p.locator('.pn .ProseMirror').innerText()), 'the same words are under the task');
await p.locator('.pn .ProseMirror').click(); await p.keyboard.press('Control+End'); await p.keyboard.type(' Then swap.');
await menu('View', 'Lesson plan');
await until(async () => /ask\. Then swap\./.test(await plan.locator('[data-row]').first().innerText()), 'and written there, they are in the plan');
say('the Procedure and the teacher’s notes are the same text');

// The full example.
await p.evaluate(async ([ids, PLAN, AIMS, MINUTES, WAYS, NOTES, FACTS]) => {
  const fs = await import('/test/mock/firestore.ts'), at = ['classes', ids.classId, 'items', ids.itemId];
  const stages = {};
  for (const s of ids.sections) stages[s.id] = { aim: AIMS[s.title] };
  ids.tasks.forEach((id, i) => { stages[id] = { minutes: MINUTES[i], ...(WAYS[i] ? { interaction: WAYS[i] } : {}) }; });
  await fs.setDoc(fs.doc({}, ...at, 'private', 'plan'), { ...PLAN, stages, facts: FACTS });
  for (const [i, id] of ids.tasks.entries()) await fs.setDoc(fs.doc({}, ...at, 'tasks', id, 'private', 'notes'), NOTES[i]);
}, [ids, PLAN, AIMS, MINUTES, WAYS, NOTES, FACTS]);
await until(async () => (await field('Personal aim').inputValue()).startsWith('To give shorter'), 'the plan follows changes made elsewhere');
assert.match(await plan.locator('.lplan-total').innerText(), /60 minutes/);
assert.equal(await plan.locator('.lplan-clock').first().innerText(), '18:30');
assert.equal(await plan.locator('.lplan-clock').nth(1).innerText(), '18:38', 'the clock runs on');
const desk = plan.locator('.lplan-desk'), scrollTo = (sel) => desk.evaluate((d, sel) => { d.scrollTop += d.querySelector(sel).getBoundingClientRect().top - d.getBoundingClientRect().top - 16; }, sel);
await p.evaluate(() => document.activeElement?.blur());
await p.waitForTimeout(500); await desk.evaluate((d) => { d.scrollTop = 0; }); await p.waitForTimeout(200); await shot('first-1-front-page-on-screen');
await scrollTo('.lplan-part[aria-label="Language analysis"]'); await p.waitForTimeout(200); await shot('first-2-language-analysis-on-screen');
await scrollTo('.lplan-part[aria-label="Procedure"]'); await p.waitForTimeout(200); await shot('first-3-procedure-on-screen');
const wide = await desk.evaluate((d) => ({ over: d.scrollWidth - d.clientWidth, cut: [...d.querySelectorAll('textarea')].filter((t) => t.scrollHeight > t.clientHeight + 2).map((t) => t.getAttribute('aria-label')) }));
assert.ok(wide.over <= 0, 'nothing runs off the side'); assert.deepEqual(wide.cut, [], 'every field is as tall as its words');
say('a full plan reads well on screen');

// Interaction: the task's own, changed only here, and back again.
const way = plan.locator('[data-row]').nth(3).locator('.lplan-way');
const own = await way.innerText();
await way.click(); await p.getByRole('menuitemradio', { name: /In groups/ }).click();
await until(async () => /L–L–L/.test(await way.innerText()), 'interaction can be changed in the plan');
await way.click(); await p.getByRole('menuitem', { name: 'As the task is set' }).click();
await until(async () => (await way.innerText()) === own, 'and set back to the task’s own');
say('interaction comes from the task');

// The list of tasks goes to the stage; the stage's task opens it.
await p.locator('.task-row .task-pick').nth(4).click();
await until(() => plan.locator('[data-row].on').count().then((n) => n === 1), 'the task chosen in the list is marked');
await plan.locator('.lplan-task').nth(4).click();
await p.locator('.task-frame .frame-inner').first().waitFor();
assert.equal(await plan.count(), 0, 'a task opened from the plan closes it');
say('the list and the plan lead to each other');

// The same words, under the task.
await p.locator('.task-row .task-pick').first().click(); await p.locator('.pn .ProseMirror').waitFor(); await p.waitForTimeout(700); await shot('same-notes-under-the-task');

// Print, PDF and Word.
await menu('File', 'Print', 'Lesson plan…');
const win = p.locator('.ws-dialog');
await win.getByRole('button', { name: 'Print', exact: true }).waitFor();
await p.waitForTimeout(2500); await shot('print-window');
// Something missing is seen here first: the way to the plan itself, and back to the same window.
await win.getByRole('button', { name: 'Edit the plan' }).click(); await plan.waitFor(); assert.equal(await win.count(), 0, 'the window closes as the plan opens');
await menu('File', 'Print', 'Lesson plan…'); await win.getByRole('button', { name: 'Print', exact: true }).waitFor();
assert.equal(await win.getByRole('button', { name: 'Edit the plan' }).count(), 0, 'not offered while the plan is open');
const [paper] = await Promise.all([ctx.waitForEvent('page'), win.getByRole('button', { name: 'Print', exact: true }).click()]);
await paper.waitForFunction(() => window.__laidOut, null, { timeout: 20000 });
const pages = await paper.evaluate(() => ({ n: document.querySelectorAll('.page').length, wide: document.querySelectorAll('.page.land').length, text: document.querySelector('#pages').innerText, over: [...document.querySelectorAll('.page .body')].map((b) => b.scrollHeight - b.clientHeight) }));
assert.ok(pages.wide >= 1 && pages.n > pages.wide, 'the front stands up and the procedure lies on its side');
assert.ok(pages.over.every((x) => x <= 1), 'no page holds more than it can show: ' + pages.over);
for (const words of ['learners will be better able to', 'Marker sentence', 'Has she (ever) been', 'Pairs take turns to draw a card', 'Total: 60 minutes', 'Point out that a finished time']) assert.ok(pages.text.includes(words), 'printed: ' + words);
assert.ok(!/Tutor’s comments/.test(pages.text), 'the tutor’s column is off to begin with');
if (SHOTS) writeFileSync(`${SHOTS}/plan.pdf`, await paper.pdf({ preferCSSPageSize: true, printBackground: true }));
await paper.close();
await win.getByRole('checkbox', { name: /Tutor’s comments/ }).check();
const [paper2] = await Promise.all([ctx.waitForEvent('page'), win.getByRole('button', { name: 'Print', exact: true }).click()]);
await paper2.waitForFunction(() => window.__laidOut, null, { timeout: 20000 });
assert.ok(await paper2.locator('.page.land .steps-h', { hasText: 'Tutor’s comments' }).count(), 'and prints when ticked');
if (SHOTS) writeFileSync(`${SHOTS}/plan-comments.pdf`, await paper2.pdf({ preferCSSPageSize: true, printBackground: true }));
await paper2.close();
const [file] = await Promise.all([p.waitForEvent('download'), win.getByRole('button', { name: /Word file/ }).click()]);
assert.match(file.suggestedFilename(), /Lesson plan\.docx$/);
const word = readFileSync(await file.path()); assert.equal(word.subarray(0, 2).toString(), 'PK');
if (SHOTS) writeFileSync(`${SHOTS}/plan.docx`, word);
await win.getByRole('button', { name: 'PDF', exact: true }).click();
await p.locator('.pv').waitFor({ timeout: 60000 });
say('it prints, and makes a PDF and a Word file');

// AI fills only what is empty, never the notes, and one Undo takes it back.
await p.evaluate(async (ids) => {
  const fs = await import('/test/mock/firestore.ts');
  await fs.setDoc(fs.doc({}, 'aiPilot', 'teacher1'), { enabled: true });
  await fs.setDoc(fs.doc({}, 'classes', ids.classId, 'items', ids.itemId, 'private', 'plan'), { aim: 'my own aim', profile: 'Ana needs help with reading', focus: ['Grammar'], stages: { [ids.tasks[0]]: { minutes: 5 } } });
}, ids);
await p.goto(`${BASE}/class/${ids.classId}/lesson/${ids.itemId}?as=teacher`); await p.locator('.task-frame .ProseMirror').first().waitFor();
await menu('View', 'Lesson plan'); await field('Main aim').waitFor();
const notesBefore = (await db())[notePath(1)];
const ai = plan.getByRole('button', { name: /Fill in what’s missing/ });
await p.evaluate(() => sessionStorage.setItem('mockLessonPlanFails', '1'));
await ai.click(); await plan.locator('.ai-steps[data-state=error]').waitFor(); await p.evaluate(() => sessionStorage.removeItem('mockLessonPlanFails'));
await plan.locator('.ai-steps').getByRole('button', { name: 'Try again' }).click();
await plan.getByText('Check these before you teach. AI can be wrong.').waitFor(); await p.waitForTimeout(400); await shot('ai-filled');
await until(async () => (await db())[planPath]?.assumptions === 'Learners know the past simple', 'the empty places are filled');
let now = (await db())[planPath];
assert.equal(now.aim, 'my own aim', 'what the teacher wrote stays'); assert.equal(now.stages[ids.tasks[0]].minutes, 5); assert.equal(now.stages[ids.tasks[1]].minutes, 9); assert.equal(now.language[0].sentence, 'I have been to Tokyo twice.');
assert.deepEqual((await db())[notePath(1)], notesBefore, 'the notes are not touched');
const sent = await p.evaluate(() => localStorage.getItem('mockLessonPlanDraft'));
assert.ok(!/needs help with reading/.test(sent), 'the class profile is never sent'); assert.match(sent, /finished time/, 'the notes are');
await p.getByRole('button', { name: 'Undo', exact: true }).last().click();
await until(async () => { now = (await db())[planPath]; return !now.assumptions && !now.language?.length && !now.stages[ids.tasks[1]]?.minutes && now.stages[ids.tasks[0]].minutes === 5 && now.aim === 'my own aim'; }, 'one Undo takes it all back');
say('AI fills only the empty places, with one Undo');

// Copies: the plan goes with the lesson, its stages on the copy's own tasks. A lesson in My Files has one too.
const copies = await p.evaluate(async (ids) => {
  const { db: d } = await import('/src/lib/firebase.ts'), fs = await import('/test/mock/firestore.ts');
  const { copyLesson, copyTask } = await import('/src/lib/copy.ts');
  const here = await copyLesson(ids.classId, ids.itemId, ids.classId, { title: 'Copy' });
  await copyTask(ids.classId, ids.itemId, ids.tasks[0], ids.classId, ids.itemId);
  await fs.setDoc(fs.doc(d, 'sharedDocs', 'plan-file'), { owner: 'teacher1', ownerName: 'Teacher', title: 'Going places', kind: 'lesson', standaloneLesson: true, docKey: 'k', members: {}, memberIds: [], level: 'A2' });
  await fs.setDoc(fs.doc(d, 'sharedDocs', 'plan-file', 'tasks', 't1'), { order: 0, kind: 'task', title: 'Plan a trip', instructions: 'Work in groups. Plan a weekend.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Where will you go?' }] }] } });
  return { here: typeof here === 'string' ? here : here?.id };
}, ids);
{
  const all = await db(), to = `classes/${ids.classId}/items/${copies.here}/`, made = all[to + 'private/plan'];
  assert.equal(made?.aim, 'my own aim', 'the copied lesson has the plan');
  const [stage] = Object.keys(made.stages).filter((id) => made.stages[id].minutes === 5);
  assert.ok(stage && stage !== ids.tasks[0] && all[to + 'tasks/' + stage], 'its minutes are on the copy’s own task');
}
await p.goto(`${BASE}/doc/plan-file`); await p.locator('.task-frame .ProseMirror').first().waitFor();
await menu('View', 'Lesson plan'); await field('Main aim').waitFor();
assert.deepEqual(await plan.locator('.lplan-stage').allTextContents(), ['Plan a trip']);
await field('Main aim').fill('plan a weekend together'); await plan.getByRole('textbox', { name: /^Minutes for/ }).fill('20');
await plan.locator('.lplan-steps .ProseMirror').first().click(); await p.keyboard.type('Show two photos first.');
await until(async () => { const all = await db(); return all['sharedDocs/plan-file/private/plan']?.aim === 'plan a weekend together' && all['sharedDocs/plan-file/private/plan'].stages.t1.minutes === 20 && /two photos/.test(all['sharedDocs/plan-file/taskNotes/t1']?.text ?? ''); }, 'a lesson file saves its plan, and the Procedure as its notes');
await shot('lesson-file');
{
  const id = await p.evaluate(async () => {
    const { db: d } = await import('/src/lib/firebase.ts'), fs = await import('/test/mock/firestore.ts'), { copyFile } = await import('/src/lib/copyFile.ts');
    const s = await fs.getDoc(fs.doc(d, 'sharedDocs', 'plan-file')); return copyFile({ id: 'plan-file', ...s.data() }, { uid: 'teacher1', name: 'Teacher' }, null, 'Copy');
  });
  const all = await db(); assert.equal(all[`sharedDocs/${id}/private/plan`]?.stages.t1.minutes, 20, 'a copy of the file has the plan'); assert.match(all[`sharedDocs/${id}/taskNotes/t1`]?.text ?? '', /two photos/, 'and the notes it is made of');
}
say('copies take the plan, and a lesson file has one');

// A learner has no plan to open, and nothing of it on the page.
const learner = await ctx.newPage(); learner.on('pageerror', (e) => errors.push(e.message));
await learner.goto(`${BASE}/dev.html?as=Mia`); await learner.waitForFunction(() => window.__mockDone);
await learner.goto(`${BASE}/class/${ids.classId}/lesson/${ids.itemId}`); await learner.waitForTimeout(2500);
assert.ok(!/my own aim|Lesson plan/.test(await learner.locator('body').innerText()), 'learners see nothing of the plan'); await learner.close();
say('learners see none of it');

// On a phone the stages stand one under another, and everything can be written.
await p.evaluate(async ([ids, PLAN, AIMS, MINUTES, FACTS]) => {
  const fs = await import('/test/mock/firestore.ts'), stages = {};
  for (const s of ids.sections) stages[s.id] = { aim: AIMS[s.title] }; ids.tasks.forEach((id, i) => { stages[id] = { minutes: MINUTES[i] }; });
  await fs.setDoc(fs.doc({}, 'classes', ids.classId, 'items', ids.itemId, 'private', 'plan'), { ...PLAN, stages, facts: FACTS });
}, [ids, PLAN, AIMS, MINUTES, FACTS]);
const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true, storageState: await ctx.storageState() }), ph = await phoneCtx.newPage();
ph.on('pageerror', (e) => errors.push(e.message));
await ph.goto(`${BASE}/dev.html?as=teacher`); await ph.waitForFunction(() => window.__mockDone);
await ph.goto(`${BASE}/class/${ids.classId}/lesson/${ids.itemId}`); await ph.getByRole('button', { name: /^More/ }).first().click(); await ph.getByRole('menuitem', { name: /^Lesson plan/ }).click();
await ph.locator('.lplan-steps').waitFor(); await ph.waitForTimeout(600);
assert.ok(await ph.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off the side of a phone');
await ph.mouse.move(5, 800); await ph.locator('.lplan-sheet').first().evaluate(() => document.activeElement?.blur()); await ph.waitForTimeout(500); await shot('phone-1-front', ph);
await ph.locator('.lplan-part[aria-label="Language analysis"]').evaluate((x) => x.scrollIntoView()); await ph.waitForTimeout(200); await shot('phone-2-language', ph);
await ph.locator('.lplan-steps').evaluate((x) => x.scrollIntoView()); await ph.waitForTimeout(200); await shot('phone-3-procedure', ph);
await ph.getByRole('textbox', { name: /^Minutes for/ }).first().fill('11');
await until(async () => (await ph.evaluate((k) => JSON.parse(localStorage.getItem('mockfs'))[k], planPath)).stages[ids.tasks[0]].minutes === 11, 'a phone saves what is written');
say('it reads and writes on a phone');

assert.deepEqual(errors, []);
await browser.close();
