// A teacher's lesson on a phone: what the editor does on a computer, with a finger. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { phone, pic, until, wide } from './phone-files.mjs';

const docAt = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
/** One finger, held and moved as the test says. */
async function finger(p) { const cdp = await p.context().newCDPSession(p), send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); return { down: (x, y) => send('touchStart', x, y), move: (x, y) => send('touchMove', x, y), up: () => send('touchEnd') }; }
/** A class lesson, open on a phone. */
async function lesson(s, BASE, w = 390, h = 844) {
  const { demo: { classId, itemId } } = s, d = await phone(s, w, h), more = d.locator('.menu-anchor [aria-haspopup=menu]').first();
  await d.goto(`${BASE}/class/${classId}/lesson/${itemId}`); await d.locator('.task-more button').waitFor({ timeout: 60000 }); await d.locator('.wait-cover').waitFor({ state: 'detached' });
  return { d, at: `classes/${classId}/items/${itemId}`, C: `classes/${classId}`, act: async (name) => { await more.tap(); await d.getByRole('menuitem', { name, exact: typeof name === 'string' }).tap(); } };
}

// Its name, its groups and its notebook, and Back closes what is open.
async function about(s, BASE) {
  const { d, at, C, act } = await lesson(s, BASE), here = d.url();
  await act('Rename lesson'); const name = d.getByRole('dialog', { name: 'Name the lesson' }); await name.getByRole('textbox').fill('Places we know'); await name.getByRole('button', { name: 'Save' }).tap();
  await until(d, 'the lesson has its old name', async () => (await docAt(d, at)).title === 'Places we know'); await d.locator('.suite-topbar').getByText('Places we know').waitFor();
  await act('Notebook'); await d.locator('.task-frame .task-title').first().waitFor({ state: 'hidden' }); await d.waitForTimeout(400); await d.goBack(); await d.locator('.task-frame .task-title').first().waitFor(); assert.equal(d.url(), here, 'Back left the lesson with the notebook open');
  await act('Groups'); await d.getByText('I’ll choose the groups').tap(); await d.getByRole('button', { name: 'Make the groups' }).tap();
  const group = d.locator('.gd-group').first(), who = d.locator('.gd-loose .gd-chip').first(), said = (await who.innerText()).trim();
  await d.getByText('Tap a learner, then tap a group.').waitFor(); assert.ok((await who.boundingBox()).height >= 44, 'a learner is smaller than a finger'); await who.tap(); await d.getByText(`Now tap the group for ${said}.`).waitFor(); await group.tap();
  await group.getByRole('button', { name: said }).waitFor(); await wide(d, 'the groups'); await pic(d, 'lesson-groups');
  await until(d, 'the group isn’t saved', async () => Object.entries(JSON.parse(await d.evaluate(() => localStorage.mockfs))).some(([k, v]) => k.startsWith(C) && v?.groups?.[0]?.members?.length === 1));
  await d.goBack(); await d.locator('.gd-group').first().waitFor({ state: 'detached' }); assert.equal(d.url(), here); await d.context().close();
}

// An empty lesson offers the ways to begin. Tasks come from another lesson one list at a time, and Back goes through them.
async function empty(s, BASE) {
  await s.p.evaluate(async () => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'aiPilot', 'teacher1'), { enabled: true }); });
  const id = await s.p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'lesson', 'An empty one', '', { standaloneLesson: true })), d = await phone(s, 360, 740);
  await d.goto(`${BASE}/doc/${id}`); await d.getByRole('button', { name: 'Take a picture of a page' }).waitFor({ timeout: 60000 }); await d.getByRole('button', { name: 'Make a task with AI' }).waitFor(); await wide(d, 'an empty lesson');
  await d.getByRole('button', { name: 'From another lesson' }).tap(); const box = d.getByRole('dialog', { name: 'From another lesson' });
  await box.getByRole('button', { name: /^Demo class/ }).tap(); await box.getByRole('button', { name: /^Present perfect/ }).tap(); await box.getByText('Complete the email').waitFor();
  await d.goBack(); await box.getByRole('button', { name: /^Present perfect/ }).tap(); await box.getByText('Complete the email').tap(); await pic(d, 'lesson-from-another'); await box.getByRole('button', { name: /^Copy/ }).tap();
  await until(d, 'the task didn’t come', async () => (await d.locator('.task-frame .task-title').first().innerText().catch(() => '')) === 'Complete the email', 30000); await d.context().close();
}

// Edit writes the task with the phone's own writing bar, as a document. Done and Back put the pen down.
async function write(s, BASE) {
  const { d, at } = await lesson(s, BASE), here = d.url(), edit = d.getByRole('button', { name: 'Edit', exact: true }), done = d.getByRole('button', { name: 'Done', exact: true });
  await edit.tap(); await done.waitFor(); await d.locator('.wbar').waitFor(); assert.ok(await d.evaluate(() => !!document.activeElement?.closest('.lesson-task-surface__editor .ProseMirror')), 'Edit doesn’t put the cursor in the task');
  await d.keyboard.type('Zebras. '); await until(d, 'the words aren’t saved', async () => JSON.stringify(await d.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)), at)).includes('Zebras.')); await wide(d, 'writing a task'); await pic(d, 'lesson-writing');
  for (const b of await d.locator('.lop-bar button, .wbar button').all()) { const r = await b.boundingBox(); assert.ok(r.width >= 40 && r.height >= 44, `${await b.getAttribute('aria-label') ?? await b.innerText()} is smaller than a finger: ${r.width} × ${r.height}`); }
  await d.getByRole('button', { name: 'Text', exact: true }).tap(); await d.getByRole('dialog', { name: 'Text' }).getByRole('radio', { name: 'Heading' }).waitFor(); await d.goBack(); await d.getByRole('dialog', { name: 'Text' }).waitFor({ state: 'detached' }); await done.waitFor();
  // One button has all the menus, with the tasks, the settings and the notes first.
  await d.getByRole('button', { name: 'Menu', exact: true }).tap(); await d.getByRole('menuitem', { name: 'Task settings' }).tap(); await d.getByRole('dialog', { name: 'Task settings' }).getByText('Interaction').waitFor(); await wide(d, 'task settings'); await d.goBack();
  await d.getByRole('button', { name: 'Menu', exact: true }).tap(); await d.getByRole('menuitem', { name: 'Your notes' }).tap(); const notes = d.getByRole('dialog', { name: 'Your notes' }); await notes.locator('[contenteditable=true]').tap(); await d.keyboard.type('Pairs first.'); await notes.getByRole('button', { name: 'Done' }).tap(); await notes.waitFor({ state: 'detached' });
  await d.goBack(); await edit.waitFor(); assert.equal(d.url(), here, 'Back left the lesson instead of putting the pen down'); assert.equal(await d.locator('.wbar').count(), 0);
  await d.getByRole('button', { name: /^Your notes\. Pairs first/ }).tap(); await notes.getByText('Pairs first.').waitFor(); await d.context().close();
}

// The list of tasks is a sheet: go to one, add one where it is wanted, carry one with a finger, swipe one, choose several.
async function tasks(s, BASE) {
  const { d } = await lesson(s, BASE, 360, 740), place = d.locator('.lop-place'), sheet = d.locator('.lop-sheet'), row = (name) => sheet.locator('.lop-row').filter({ hasText: name });
  const names = () => sheet.locator('.lop-row.is-task .lop-go > span').allInnerTexts(), t = await finger(d);
  await place.tap(); await row('Practice').locator('.lop-go').tap(); await sheet.waitFor({ state: 'detached' }); await d.getByText('3 of 6').waitFor();
  await place.tap(); await sheet.getByRole('button', { name: 'More for Notice the rule' }).tap(); await d.getByRole('menuitem', { name: 'Add a task after this…' }).tap();
  const add = d.getByRole('dialog', { name: 'Add a task' }); await add.getByText('After “Notice the rule”').waitFor(); await d.waitForTimeout(500); assert.equal(await add.count(), 1, 'two windows add a task'); await pic(d, 'lesson-add-task'); await add.getByRole('button', { name: /^New task/ }).tap();
  await until(d, 'the new task’s name isn’t being written', () => d.evaluate(() => !!document.activeElement?.matches('.task-title'))); await d.keyboard.type('Warm up again'); await d.getByText('3 of 7').waitFor(); await d.getByRole('button', { name: 'Done', exact: true }).tap();
  // Held and carried to the top of the list.
  await place.tap(); await d.waitForTimeout(400); const a = await row('Your experiences').boundingBox(), z = await row('Talk about it').boundingBox();
  await t.down(120, a.y + 20); await d.waitForTimeout(500); for (let i = 1; i <= 10; i++) { await t.move(120, a.y + 20 + ((z.y + 6 - a.y - 20) * i) / 10); await d.waitForTimeout(25); } await pic(d, 'lesson-carry'); await t.up();
  await until(d, `carrying didn’t move the task: ${await names()}`, async () => (await names())[0] === 'Your experiences'); await d.getByRole('button', { name: 'Undo', exact: true }).tap(); await until(d, 'Undo didn’t take the task back', async () => (await names())[0] === 'Talk about it');
  // A swipe shows Hide and Delete.
  const r = await row('Talk about it').boundingBox(); await t.down(300, r.y + 20); for (let i = 1; i <= 7; i++) { await t.move(300 - 20 * i, r.y + 20); await d.waitForTimeout(16); } await t.up();
  await sheet.locator('.row-swipe').getByRole('button', { name: 'Hide' }).tap(); await row('Talk about it').getByText('Hidden').waitFor(); await wide(d, 'the tasks');
  await sheet.getByRole('button', { name: 'Choose several tasks' }).tap(); await sheet.getByRole('checkbox', { name: 'Practice' }).tap(); await sheet.getByRole('checkbox', { name: 'Look back' }).tap(); await sheet.getByText('2 chosen').waitFor(); await sheet.getByRole('button', { name: 'Actions' }).tap(); await d.getByRole('menuitem', { name: 'Delete' }).tap();
  await until(d, 'the chosen tasks are still there', async () => (await names()).length === 5); await d.context().close();
}

// On an upright tablet the list of tasks is a list, one under the other.
async function tablet(s, BASE) {
  const { demo: { classId, itemId } } = s, { p } = s; await p.setViewportSize({ width: 820, height: 1180 }); await p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
  await p.locator('.panel-toggles button').first().click(); const rows = p.locator('.task-list .task-row'); await rows.nth(1).waitFor(); await p.waitForTimeout(400);
  const at = await rows.evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; }));
  for (let i = 1; i < at.length; i++) assert.ok(at[i][0] === at[0][0] && at[i][1] > at[i - 1][1] && at[i][2] > 200, `the tasks aren’t under each other: ${JSON.stringify(at)}`);
}

// What is added has its settings at once, in one bar over the writing bar. A table's rows come from there. Paper is one page, and a tap on a task lays it out.
async function adding(s, BASE) {
  const { d, at } = await lesson(s, BASE), edit = d.getByRole('button', { name: 'Edit', exact: true }), bar = d.locator('body > .el-quick'), writing = d.locator('.wbar'), page = d.locator('.lesson-task-surface__editor');
  const add = async (name) => { await writing.getByRole('button', { name: /^Add/ }).tap(); const w = d.getByRole('dialog', { name: 'Add to task' }); await w.waitFor({ timeout: 30000 }); await d.waitForTimeout(500); await until(d, 'the keyboard comes up over the list', () => d.evaluate(() => !document.activeElement?.matches('input, [contenteditable=true]'))); await w.getByRole('searchbox').fill(name); await w.getByLabel(`Add ${name.toLowerCase()}`, { exact: true }).first().tap(); };
  await edit.tap(); await writing.waitFor(); await add('Categorise'); const settings = d.getByRole('dialog', { name: 'Categorise settings' }); await settings.waitFor(); await wide(d, 'an item’s settings'); await pic(d, 'lesson-item-settings');
  await settings.getByRole('button', { name: /^Close/ }).tap(); await settings.waitFor({ state: 'detached' });
  await bar.getByRole('button', { name: 'Settings' }).waitFor(); const r = await bar.boundingBox(), w = await writing.boundingBox(); assert.ok(Math.abs(r.y + r.height - w.y) <= 1 && r.x === 0 && r.width === 390, `the item’s bar isn’t on the writing bar: ${JSON.stringify([r, w])}`);
  await add('Table'); const cell = page.locator('td, th').nth(1); await cell.waitFor(); await cell.tap(); const n = await page.locator('tr').count();
  await bar.getByRole('button', { name: 'Rows and columns' }).tap(); await d.getByRole('menuitem', { name: 'Insert row below' }).tap(); await until(d, 'no row was added', async () => await page.locator('tr').count() === n + 1); await pic(d, 'lesson-table');
  await d.getByRole('button', { name: 'Menu', exact: true }).tap(); await d.getByRole('menuitem', { name: 'View', exact: true }).tap(); await d.getByText('Paper view', { exact: true }).tap();
  const task = d.locator('.sh-block.pick').nth(1); await task.waitFor({ timeout: 30000 }); await writing.waitFor({ state: 'detached' }); await wide(d, 'Paper view'); await d.waitForTimeout(900); await pic(d, 'lesson-paper'); await task.tap();
  await d.getByRole('menuitem', { name: 'Start on a new page' }).tap(); await until(d, 'the page break isn’t saved', async () => JSON.stringify(await d.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)), at)).includes('"breakBefore":"page"'));
  await d.goBack(); await writing.waitFor(); await d.context().close();
}

// A second version is made from the task's settings, stands under its task in the sheet, and an earlier version can be brought back. A picture is cropped with a finger.
async function versions(s, BASE) {
  const { d } = await lesson(s, BASE), place = d.locator('.lop-place'), menu = d.getByRole('button', { name: 'Menu', exact: true }), sheet = d.locator('.pho-sheet').last();
  await d.getByRole('button', { name: 'Edit', exact: true }).tap(); await d.locator('.wbar').waitFor(); await place.tap(); await sheet.getByText('Practice', { exact: true }).tap(); await d.locator('.lop-place[aria-label*="Practice"]').waitFor();
  await menu.tap(); await d.getByRole('menuitem', { name: 'Task settings' }).tap(); const box = d.getByRole('dialog', { name: 'Task settings' }); await box.getByRole('button', { name: 'Make Version B' }).tap(); await box.getByText('Who gets which').waitFor(); await wide(d, 'who gets which version');
  for (const b of await box.locator('button:visible').all()) { const r = await b.boundingBox(); assert.ok(!r || r.height >= 44, `${(await b.innerText()) || await b.getAttribute('aria-label')} is smaller than a finger: ${r?.height}`); }
  await d.goBack(); await box.waitFor({ state: 'detached' }); await place.tap(); await sheet.getByText('Version B', { exact: true }).waitFor(); await pic(d, 'lesson-versions'); await sheet.getByText('Practice', { exact: true }).tap(); await sheet.waitFor({ state: 'detached' });
  await d.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 600, height: 400 }), x = c.getContext('2d'); x.fillStyle = '#7aa'; x.fillRect(0, 0, 600, 400); document.querySelector('.lesson-task-surface__editor .ProseMirror').editor.commands.insertContentAt(0, { type: 'paragraph', content: [{ type: 'picture', attrs: { src: c.toDataURL(), alt: 'A box' } }] }); });
  await d.locator('.lesson-task-surface__editor .ProseMirror img').first().tap(); await d.locator('body > .el-quick').getByRole('button', { name: 'Settings' }).tap(); const settings = d.locator('.el-win'); await settings.getByText('More', { exact: true }).first().tap(); await settings.getByRole('button', { name: 'Crop and colour' }).tap();
  const crop = d.locator('.pe-crop'), stage = d.locator('.pe-stage'); await crop.waitFor(); await d.waitForTimeout(500); const was = await crop.boundingBox(), room = await stage.boundingBox(); assert.ok(was.x >= room.x && was.x + was.width <= room.x + room.width, 'the picture runs out of its window');
  const f = await finger(d), x = was.x + was.width - 4, y = was.y + was.height - 4; await f.down(x, y); for (let i = 1; i <= 6; i++) await f.move(x - i * 14, y - i * 10); await f.up(); await until(d, 'a finger doesn’t crop', async () => (await crop.boundingBox()).width < was.width - 40); await pic(d, 'lesson-crop'); await d.context().close();
}

// Taught from a phone, a lesson can be changed; Done goes back to teaching it.
async function whileTeaching(s, BASE) {
  const { d, C } = await lesson(s, BASE), { itemId } = s.demo;
  await d.evaluate(async ([c, itemId]) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, ...`${c}/live/state`.split('/')), { teaching: true, itemId, taskId: null, teacherName: 'Arda', teacherUid: 'teacher1' }, { merge: true }); }, [C, itemId]);
  await d.goto(`${BASE}/class/${s.demo.classId}/lesson/${itemId}?teach=1`); const back = d.getByRole('button', { name: 'Back to teaching live' }), tools = d.getByRole('button', { name: 'Tools', exact: true });
  await back.or(tools).first().waitFor({ timeout: 60000 }); await d.locator('.wait-cover').waitFor({ state: 'detached' }); if (await back.count()) await back.tap(); await tools.tap(); await d.locator('.pho-sheet').getByRole('button', { name: /^More/ }).tap(); await d.locator('.pho-sheet').getByRole('button', { name: /^Edit the lesson/ }).tap();
  await d.locator('.wbar').waitFor(); await pic(d, 'lesson-edit-live'); await d.keyboard.type('Zebras. '); await d.getByRole('button', { name: 'Done', exact: true }).tap(); await tools.waitFor(); await d.locator('.wbar').waitFor({ state: 'detached' }); await d.context().close();
}

export const phoneLessonEditorJourneys = {
  'A lesson on a teacher’s phone: rename it, put learners in groups by tapping, and Back closes the notebook': about,
  'A lesson on a teacher’s phone: an empty one offers ways to begin, and tasks come from another lesson': empty,
  'A lesson on a teacher’s phone: Edit writes the task, with its settings and notes a tap away': write,
  'A lesson on a teacher’s phone: the tasks are a sheet to go through, add to, carry, swipe and choose from': tasks,
  'A lesson on a teacher’s phone: what is added has its settings in one bar, a table its rows, and paper is one page': adding,
  'A lesson on a teacher’s phone: a second version is made and given out, and a picture is cropped with a finger': versions,
  'A lesson on a teacher’s phone: it can be changed while it is taught': whileTeaching,
  'A lesson on an upright tablet: its tasks are under each other': tablet,
};
