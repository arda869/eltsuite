// Faults a teacher met while making her own materials: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { lesson } from './interaction-live.mjs';
import { agree, whole } from './task-line-ui.mjs';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const pic = async (p, name) => { if (process.env.SMOKE_SHOTS) { await p.waitForTimeout(600); await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${name}.png` }); } };
const read = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
const under = (p, start) => p.evaluate((start) => Object.fromEntries(Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(start))), start);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 };
const device = async (s, BASE, kind, as) => {
  const ctx = await s.ctx.browser().newContext({ storageState: await s.ctx.storageState(), ...kind }), p = await ctx.newPage(); p.setDefaultTimeout(30000);
  await p.goto(`${BASE}/dev.html?as=${as}`); await p.waitForFunction(() => window.__mockDone && !!sessionStorage.getItem('mockuid')); await p.evaluate(() => sessionStorage.setItem(`ll.pictureLater:${sessionStorage.mockuid}`, '1'));
  return p;
};
const rowOf = (p, title) => p.locator('.task-list .task-row').filter({ hasText: title });
const openLesson = async (p, url) => { await p.goto(url); await p.locator('.task-list .task-row').first().waitFor({ timeout: 60000 }).catch(async (e) => { await pic(p, 'failed-' + url.split('/').pop()); throw Error(`${e.message} ${url}: ${(await p.locator('body').innerText()).slice(0, 400)}`); }); };

// A deleted task waits in Recently deleted: there after the page is opened again, and back with its notes, key and answers.
async function taskBack(s, BASE, axe) {
  const { p: first, demo: d } = s, C = `classes/${d.classId}`, I = `${C}/items/${d.itemId}`, T = `${I}/tasks/gone-1`, url = `${BASE}/class/${d.classId}/lesson/${d.itemId}`;
  await first.evaluate(({ C, I, T, d }) => {
    const fs = JSON.parse(localStorage.mockfs); fs[C].name = 'B1 Evening';
    const gap = (id, text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }, { type: 'gap', attrs: { id, answers: [] } }] }] });
    fs[T] = { kind: 'task', title: 'Plans for Saturday', instructions: 'Complete the sentence.', order: 40, hidden: false, locked: false, content: gap('g1', 'We meet at the ') };
    fs[`${T}/private/key`] = { g1: { kind: 'gap', answers: ['station'] } }; fs[`${T}/private/notes`] = { text: 'Ask what they do on Saturdays first.' };
    const [path, mia] = Object.entries(fs).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.role === 'learner' && v.displayName === 'Mia Chan'), uid = path.slice(6);
    fs[`${C}/answers/gone-1_${uid}`] = { itemId: d.itemId, taskId: 'gone-1', learnerUid: uid, learnerId: mia.learnerId, name: 'Mia Chan', responses: { g1: 'station' }, done: true };
    fs['sharedDocs/mine-1'] = { owner: 'teacher1', ownerName: 'Teacher', title: 'My own lesson', kind: 'lesson', standaloneLesson: true, docKey: 'k', members: {}, memberIds: [] };
    for (const [n, t] of ['Words first', 'Then a story'].entries()) { fs[`sharedDocs/mine-1/tasks/m${n}`] = { kind: 'task', title: t, instructions: '', order: n, hidden: false, locked: false, content: gap('m' + n, 'One ') }; fs[`sharedDocs/mine-1/taskNotes/m${n}`] = { text: 'Notes ' + n }; }
    localStorage.mockfs = JSON.stringify(fs);
  }, { C, I, T, d });
  const p = await device(s, BASE, DESK, 'teacher'), had = await under(p, T), answers = await under(p, `${C}/answers/gone-1`);
  assert.equal(Object.keys(had).length, 3); assert.equal(Object.keys(answers).length, 1);
  const del = async (title) => { await rowOf(p, title).click({ button: 'right' }); await p.getByRole('menuitem', { name: /^Delete/ }).first().click(); const sure = p.getByRole('dialog').getByRole('button', { name: /^Delete/ }); if (await sure.waitFor({ timeout: 3000 }).then(() => true, () => false)) await sure.click(); await rowOf(p, title).waitFor({ state: 'detached' }); };
  await openLesson(p, url); await del('Plans for Saturday'); await pic(p, 'F1-1-deleted');
  await until(p, 'the task is still in the lesson', async () => !(await read(p, T)));
  await p.waitForTimeout(1500); assert.deepEqual(Object.keys(await under(p, T)), [], 'nothing of the task is left in the lesson');
  // Undo takes it out of the bin again.
  await p.locator('.undo-toast').getByRole('button', { name: 'Undo' }).click(); await rowOf(p, 'Plans for Saturday').waitFor(); await until(p, 'Undo left the task in Recently deleted', async () => !Object.keys(await under(p, `${C}/deletedTasks/`)).length);
  await del('Plans for Saturday'); await until(p, 'the task isn’t in Recently deleted', async () => Object.keys(await under(p, `${C}/deletedTasks/`)).length > 2);
  // The page is opened again: Undo has nothing left, and the class's list has the task.
  await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: 'Recently deleted' }).click();
  const bin = p.getByRole('dialog', { name: 'Recently deleted' }), line = bin.getByRole('listitem').filter({ hasText: 'Plans for Saturday' });
  await line.getByText('Task in “Present perfect: experiences” · Deleted for good in 30 days').waitFor(); await axe(p, 'Recently deleted with a task'); await pic(p, 'F1-2-class-recently-deleted');
  await line.getByRole('button', { name: /^Restore/ }).click(); await line.waitFor({ state: 'detached' });
  const back = await under(p, T); assert.deepEqual(Object.keys(back).sort(), Object.keys(had).sort()); assert.deepEqual(back[`${T}/private/key`], had[`${T}/private/key`]); assert.equal(back[`${T}/private/notes`].text, 'Ask what they do on Saturdays first.');
  assert.deepEqual(await under(p, `${C}/answers/gone-1`), answers, 'the learner’s answers'); assert.deepEqual(await under(p, `${C}/deletedTasks/`), {});
  // From the lesson's own menu, and for good.
  await openLesson(p, url); await rowOf(p, 'Plans for Saturday').waitFor(); await del('Plans for Saturday'); await openLesson(p, url);
  const file = () => p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click();
  await file(); await p.getByRole('menuitem', { name: /^Recently deleted/ }).click(); await line.waitFor(); await pic(p, 'F1-3-lesson-recently-deleted');
  await line.getByRole('button', { name: /for good$/ }).click(); await p.getByText('Your learners’ answers to the task go too. You can’t undo this.').waitFor(); await p.getByRole('dialog').last().getByRole('button', { name: 'Delete for good' }).click();
  await bin.getByText(/^Nothing here/).waitFor(); await p.waitForTimeout(1500); const left = Object.keys({ ...(await under(p, `${C}/deletedTasks/`)), ...(await under(p, `${C}/answers/gone-1`)), ...(await under(p, T)) }); await until(p, 'something of the task is left: ' + left, async () => !Object.keys({  ...(await under(p, `${C}/deletedTasks/`)), ...(await under(p, `${C}/answers/gone-1`)) }).length);
  // A lesson in My Files, and on a phone.
  await openLesson(p, `${BASE}/doc/mine-1`); await del('Then a story'); const f = await device({ ctx: p.context() }, BASE, PHONE, 'teacher'); await p.context().close();
  await f.goto(`${BASE}/doc/mine-1`); const one = f.locator('.document-menu-one'), write = f.getByRole('button', { name: 'Edit', exact: true }); await one.or(write).first().waitFor({ timeout: 60000 }); if (await write.isVisible()) await write.tap();
  await one.tap(); const sheet = f.locator('.ctx-sheet'), more = sheet.getByRole('menuitem', { name: 'More', exact: true }); await sheet.waitFor(); await f.waitForTimeout(500); if (await more.count()) await more.tap(); await sheet.getByRole('menuitem', { name: 'File', exact: true }).tap(); await f.getByRole('menuitem', { name: /^Recently deleted/ }).tap();
  const fl = f.getByRole('dialog', { name: 'Recently deleted' }).getByRole('listitem').filter({ hasText: 'Then a story' }); await fl.waitFor(); await pic(f, 'F1-4-phone-my-files');
  assert.ok(await f.evaluate(() => document.documentElement.scrollWidth) <= 391, 'too wide for a phone');
  await fl.getByRole('button', { name: /^Restore/ }).tap(); await fl.waitFor({ state: 'detached' }); assert.equal((await read(f, 'sharedDocs/mine-1/tasks/m1')).title, 'Then a story'); assert.equal((await read(f, 'sharedDocs/mine-1/taskNotes/m1')).text, 'Notes 1');
  await f.context().close();
}

// A task brought in by import waits, hidden: the notice says so and shows it, and so does showing the lesson. Its notes come too.
async function importedTask(s, BASE, axe) {
  const { p, demo: d } = s, C = `classes/${d.classId}`, I = `${C}/items/${d.itemId}`; await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate((C) => { const fs = JSON.parse(localStorage.mockfs); fs[C].name = 'B1 Evening'; fs['aiPilot/teacher1'] = { enabled: true }; localStorage.mockfs = JSON.stringify(fs); }, C);
  const bring = async () => {
    await openLesson(p, `${BASE}/class/${d.classId}/lesson/${d.itemId}`); await p.locator('.task-insert').last().locator('summary').click(); await p.getByRole('tab', { name: 'Import a task' }).click();
    const w = p.getByRole('dialog', { name: 'Import a task' }); await w.getByLabel('Upload existing materials').setInputFiles({ name: 'worksheet.txt', mimeType: 'text/plain', buffer: Buffer.from('Alex writes an email. Which day?') });
    await w.getByRole('button', { name: 'Next: mark the part' }).click(); await w.getByLabel('I have permission to use and adapt these materials.').check(); await w.getByRole('button', { name: 'Make the task', exact: true }).click();
    await w.getByRole('region', { name: 'Answer key', exact: true }).waitFor({ timeout: 30000 }); await w.getByText('Learners won’t see the task until you show it.').waitFor(); await pic(p, 'W1-import-check'); await axe(p, 'The import window’s check'); await w.getByRole('button', { name: 'Add to the lesson', exact: true }).click(); await w.waitFor({ state: 'detached' });
    const id = Object.keys(await under(p, `${I}/tasks/import-task-`)).filter((k) => !k.includes('/private/')).at(-1); return id;
  };
  const one = await bring(), said = p.locator('.undo-toast'); await said.getByText('The task is in your lesson, hidden from learners.').waitFor(); await pic(p, 'F4-1-imported');
  const notes = (await read(p, `${one}/private/notes`))?.text ?? ''; assert.match(notes, /^About \d+ minutes?/); assert.doesNotMatch(notes, /Stage|\bq\d/); await p.getByText(/^About \d+ minutes?/).first().waitFor(); await pic(p, 'F6-F9-notes');
  assert.equal((await read(p, one)).hidden, true); await said.getByRole('button', { name: 'Show the task' }).click(); await until(p, 'the task stays hidden', async () => (await read(p, one)).hidden === false);
  // A second one left hidden: showing the lesson says so.
  await p.evaluate(() => localStorage.removeItem('mockMaterialJobs')); await p.evaluate((I) => { const fs = JSON.parse(localStorage.mockfs); fs[I].hidden = true; localStorage.mockfs = JSON.stringify(fs); }, I);
  const two = await bring(); await p.goto(`${BASE}/class/${d.classId}`); const row = p.locator('#item-' + d.itemId); await row.getByRole('button', { name: /^More/ }).first().click(); await p.getByRole('menuitem', { name: /^Show/ }).first().click();
  await said.getByText('“Present perfect: experiences” is shown to learners. 1 task in this lesson is still hidden.').waitFor(); await pic(p, 'F4-2-lesson-shown'); await said.getByRole('button', { name: 'Show the task too' }).click();
  await said.getByText('The task is shown to learners too.').waitFor(); assert.equal((await read(p, two)).hidden, false); assert.equal((await read(p, I)).taskCount, Object.entries(await under(p, `${I}/tasks/`)).filter(([k, t]) => !k.includes('/private/') && t.kind !== 'section' && !t.hidden && !(t.family && !k.endsWith('/' + t.family))).length);
}

// A chart's questions keep to its figures, a new multiple choice says where its question goes, an email without a sender
// shows no “From”, and a kept easier version opens the list of who gets it.
async function inTheTask(s, BASE, axe) {
  const { p: first, demo: d } = s, I = `classes/${d.classId}/items/${d.itemId}`;
  const figure = { kind: 'chart', chart: 'bars', title: 'Cups of tea', categories: ['Ana', 'Ken', 'Mia'], series: [{ name: 'Tea', values: [2, 5, 9], color: '#b5651d' }] };
  await lesson(first, d, [{ id: 'chart', title: 'Who drinks tea?', instructions: 'Look at the chart.', content: [{ type: 'chart', attrs: { figure } }, { type: 'paragraph' }] },
    { id: 'mail', title: 'An email', instructions: 'Read the email.', content: [{ type: 'textBox', attrs: { style: 'email', label: 'See you soon' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'We arrive at six.' }] }] }, { type: 'paragraph' }] },
    { id: 'pick', title: 'A new question', instructions: 'Choose.', content: [{ type: 'paragraph' }] }, whole]);
  await agree(first, { mockLive: 'auto', mockLiveSpeed: '20' });
  const p = await device(s, BASE, DESK, 'teacher'), open = async (id) => { await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?task=${id}`); await p.locator('.frame-body .ProseMirror').first().waitFor({ timeout: 60000 }); };
  const text = (id) => p.evaluate(async ({ d, id }) => JSON.stringify(await (await import('/test/task-whole.ts')).readTaskWhole(d.classId, d.itemId, id)), { d, id });
  await open('chart'); await p.locator('.fig-node').first().click(); let edit = p.getByRole('dialog', { name: 'Edit chart' }); await edit.getByRole('button', { name: 'Done', exact: true }).click(); await edit.waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Add questions', exact: true }).click(); await until(p, 'the questions aren’t in the task', async () => /highest/.test(await text('chart')));
  const right = async () => { const all = []; const go = (n) => { if (n?.type === 'mcq' && /highest/.test(n.attrs.prompt)) all.push(n.attrs); (n?.content ?? []).forEach(go); }; const t = JSON.parse(await text('chart')); go(t.content); const q = all[0], c = t.key?.[q.id]?.correct ?? q.correct; return q.options[c]; };
  await until(p, 'Mia isn’t the answer', async () => (await right()) === 'Mia');
  await p.locator('.fig-node .fig-preview').click(); edit = p.getByRole('dialog', { name: 'Edit chart' }); await edit.getByRole('textbox', { name: 'Ana, Tea' }).fill('20'); await edit.getByRole('button', { name: 'Done', exact: true }).click();
  await p.locator('.undo-toast').getByText(/changed with the chart/).waitFor(); await pic(p, 'F7-chart-answers'); await until(p, 'the old answer stays', async () => (await right()) === 'Ana');
  // The email: its subject, with no empty “From” before it, until the box is chosen.
  await open('mail'); const head = p.locator('.tbox-mailhead').first(); await head.waitFor(); await p.mouse.move(0, 0);
  assert.equal(await head.locator('.k', { hasText: 'From' }).isVisible(), false); assert.equal(await head.locator('.k', { hasText: 'Subject' }).isVisible(), true); await pic(p, 'F10-email');
  // A new multiple choice says where its question goes, until there is one.
  await open('pick'); await p.locator('.frame-body .ProseMirror').first().click(); await p.keyboard.type('/multiple'); await p.getByRole('option', { name: /Multiple choice/ }).or(p.getByRole('menuitem', { name: /Multiple choice/ })).first().waitFor(); await p.keyboard.press('Enter');
  const line = p.locator('.frame-body .ProseMirror p.ask-here'); await line.waitFor(); assert.match(await line.evaluate((x) => getComputedStyle(x, '::before').content), /Type the question here/); await pic(p, 'I11-question-here'); await axe(p, 'A new multiple choice');
  // An easier version, kept: who gets it is asked at once, by name, and nobody has it yet.
  await open('whole'); await p.getByRole('button', { name: 'Make an easier or harder version', exact: true }).click(); await p.getByRole('button', { name: 'Make an easier version', exact: true }).click(); await p.getByRole('button', { name: 'Keep this version', exact: true }).click({ timeout: 60000 });
  await p.getByText('Who gets which').waitFor({ timeout: 30000 }); await until(p, 'the lesson doesn’t say who chooses', async () => (await read(p, `${I}/tasks/whole`)).dist?.mode === 'pick');
  const ana = p.locator('.tp-who').getByRole('button', { name: /^Ana/ }).first(); assert.match(await ana.innerText(), /^Standard$/); await p.getByText(/Nobody has .*Supported/).first().waitFor(); await pic(p, 'I4-W5-who-gets-which');
  await ana.click(); await until(p, 'Ana hasn’t the easier one', async () => /Supported/.test(await ana.innerText())); const easier = (await read(p, `${I}/tasks/whole`)).variants[0]; await until(p, 'the easier one isn’t open to her', async () => (await read(p, `${I}/tasks/${easier}`)).allowed?.length === 1); await axe(p, 'Who gets which version');
  // Her lesson has the easier task, and no word about which one it is.
  const her = await device({ ctx: p.context() }, BASE, PHONE, 'Ana'); await her.goto(`${BASE}/learn/${d.itemId}`); await her.getByText('Who drinks tea?').first().waitFor({ timeout: 60000 }); for (let i = 0; i < 3; i++) { await her.getByRole('button', { name: /^Next/ }).first().tap(); await her.waitForTimeout(700); } await her.getByText('A stall of her own').first().waitFor({ timeout: 60000 }).catch(async (e) => { await pic(her, 'failed-her'); throw Error(e.message + (await her.locator('body').innerText()).slice(0, 400)); }); await her.waitForTimeout(800); assert.doesNotMatch(await her.locator('body').innerText(), /supported|standard|challenge/i); await pic(her, 'F5-learner-phone'); await her.context().close();
}

export const materialFaultJourneys = {
  'A chart’s questions change with it, and an easier version asks at once who gets it': inTheTask,
  'A deleted task waits in Recently deleted after the page is opened again, and comes back with its notes and answers': taskBack,
  'An imported task brings its notes, and its notice and the lesson say that it is hidden from learners': importedTask,
};
