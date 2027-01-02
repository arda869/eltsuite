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
  await act('Rename'); const name = d.getByRole('dialog', { name: 'Name the lesson' }); await name.getByRole('textbox').fill('Places we know'); await name.getByRole('button', { name: 'Save' }).tap();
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
  // The list is at rest first: what Undo put back is still moving to its place, and a list that scrolls puts an open row away.
  let r = null, still = 0; await until(d, 'the list never came to rest', async () => { const now = await row('Talk about it').boundingBox(); still = r && now && now.y === r.y ? still + 1 : 0; r = now; return still > 3; });
  await t.down(300, r.y + 20); for (let i = 1; i <= 7; i++) { await t.move(300 - 20 * i, r.y + 20); await d.waitForTimeout(16); } await t.up();
  await sheet.locator('.row-swipe').getByRole('button', { name: 'Hide' }).tap(); await row('Talk about it').getByText('Hidden').waitFor(); await wide(d, 'the tasks');
  // A quick flick that a slow phone gives as one step does the same.
  await until(d, 'the row didn’t go back', () => d.evaluate(() => !document.querySelector('.lop-sheet [data-moved]'))); const q = await row('Your experiences').boundingBox(); await Promise.all([t.down(300, q.y + 20), t.move(170, q.y + 20), t.up()]); await sheet.locator('.row-swipe').getByRole('button', { name: 'Hide' }).waitFor(); await d.touchscreen.tap(60, r.y + 20); await until(d, 'a touch elsewhere didn’t put the row back', () => d.evaluate(() => !document.querySelector('.lop-sheet [data-moved]')));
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
  const corners = await d.locator('.pe-handle').evaluateAll((all) => all.flatMap((h) => { const r = h.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, s = h.closest('.pe-stage').getBoundingClientRect(); const whole = r.left >= s.left && r.right <= s.right && r.top >= s.top && r.bottom <= s.bottom, room = [[-21, -21], [21, -21], [-21, 21], [21, 21]].every(([a, b]) => { const t = document.elementFromPoint(x + a, y + b); return t === h || !!t?.classList.contains('pe-handle') || x + a < s.left || x + a > s.right || y + b < s.top || y + b > s.bottom; }); return whole && room ? [] : [`${h.className} ${whole} ${room}`]; })); assert.deepEqual(corners, [], 'a corner of the crop is cut off, or too small to touch');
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

// A task is imported from a file, from text and from a part of a picture marked with a finger, not only from the camera.
async function imports(s, BASE) {
  await s.p.evaluate(async () => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'aiPilot', 'teacher1'), { enabled: true }); });
  const { d } = await lesson(s, BASE); await d.getByRole('button', { name: 'Edit', exact: true }).tap(); await d.locator('.lop-place').tap(); await d.locator('.pho-sheet').getByText('Add a task', { exact: true }).tap(); await d.getByRole('dialog').last().getByRole('button', { name: /^Import a task/ }).tap();
  const box = d.getByRole('dialog', { name: 'Import a task' }), file = box.getByLabel('Upload existing materials'), make = box.getByRole('button', { name: /^Make the task/ }); await box.getByRole('button', { name: 'Choose a picture or a file' }).waitFor({ timeout: 30000 }); await wide(d, 'Import a task');
  await file.setInputFiles({ name: 'sheet.txt', mimeType: 'text/plain', buffer: Buffer.from('Complete the sentences.\nShe ____ (see) a film.\n') }); await box.getByText('sheet.txt').waitFor(); await box.getByRole('radio', { name: 'Mark one part' }).tap(); const text = box.getByLabel('Source text');
  await text.evaluate((e) => { e.focus(); e.setSelectionRange(24, 46); document.dispatchEvent(new Event('selectionchange')); }); await box.getByRole('button', { name: 'Use selected text' }).tap(); await box.getByText('We’ll import only the part you marked.').waitFor(); await box.getByRole('checkbox', { name: /permission/ }).check(); assert.ok(await make.isEnabled(), 'a file can’t be imported');
  await box.getByRole('button', { name: 'Remove source' }).tap(); await file.setInputFiles('test/fixtures/import-shapes.jpg'); await box.getByAltText('Picture 1').waitFor(); await box.getByRole('radio', { name: 'Mark one part' }).tap(); const page = box.locator('.mi-region-image'); await page.scrollIntoViewIfNeeded(); await d.waitForTimeout(400);
  const r = await page.boundingBox(), f = await finger(d); await f.down(r.x + 20, r.y + 20); for (let i = 1; i <= 6; i++) await f.move(r.x + 20 + i * 20, r.y + 20 + i * 15);
  // The finger rests before it lifts, as it does round a task: Chrome takes the first press after a flick as a touch that stops the page.
  await d.waitForTimeout(200); await f.up(); await d.waitForTimeout(500); await pic(d, 'lesson-import'); await box.getByRole('button', { name: 'Use selected part' }).tap(); await box.getByText('We’ll import only the part you marked.').waitFor(); await wide(d, 'a part of a picture'); await d.context().close();
}

// What the menus of a computer open: sheets in reach of the thumb. A table’s sizes are changed with a finger, notes to yourself are read, and an earlier version comes back.
async function tools(s, BASE) {
  const { d, at, C } = await lesson(s, BASE), { itemId, classId } = s.demo, menu = async (...rows) => { await d.getByRole('button', { name: 'Menu', exact: true }).tap(); for (const row of rows) { await d.locator('.pho-sheet').last().getByRole('menuitem', { name: row }).first().tap(); await d.waitForTimeout(250); } };
  await d.evaluate(async ([c, i]) => (await import('/src/lib/privateNotes.ts')).saveNote(c, i, 'teacher1', 'Go over since and for'), [classId, itemId]);
  await d.getByRole('button', { name: 'Edit', exact: true }).tap(); const page = d.locator('.lesson-task-surface__editor .ProseMirror[aria-label=Task]'), html = () => page.innerHTML(); await d.locator('.wbar').waitFor();
  await d.locator('.lop-place').tap(); await d.locator('.pho-sheet').getByText('1 note to yourself').tap(); await d.getByText('Go over since and for').waitFor(); await d.goBack(); await d.getByText('Go over since and for').waitFor({ state: 'detached' });
  await page.evaluate((e) => { const p = e.editor; p.commands.setContent({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Zebras live here.' }] }] }, true); p.view.focus(); p.commands.setTextSelection({ from: 1, to: 7 }); }); await d.waitForTimeout(300);
  await menu('Insert', /^Link/); const link = d.getByRole('dialog', { name: 'Link', exact: true }), r = await link.boundingBox(); assert.ok(Math.abs(r.x) < 1 && Math.abs(r.width - 390) < 1 && Math.abs(r.y + r.height - 844) < 1, `the link isn’t a sheet: ${JSON.stringify(r)}`); await link.getByRole('tab', { name: 'Web page' }).tap(); await link.getByLabel('Web address').fill('https://example.com'); await link.getByRole('button', { name: 'Add link' }).tap(); await until(d, 'no link', async () => (await html()).includes('https://example.com'));
  await page.evaluate((e) => e.editor.commands.setTextSelection({ from: 8, to: 12 })); await d.waitForTimeout(300); await menu('Insert', /^Definition/); await d.locator('.def-pop.is-def').waitFor(); await d.keyboard.press('Escape'); await d.locator('.def-pop.is-def').waitFor({ state: 'detached' });
  await menu('Language', /^Pronunciation marks/); const sounds = d.getByRole('dialog', { name: 'Pronunciation' }); await sounds.getByRole('button', { name: /Word stress/ }).waitFor(); await wide(d, 'Pronunciation'); await d.goBack(); await sounds.waitFor({ state: 'detached' });
  await menu('Language', /grammar labels/); const signs = d.getByRole('dialog', { name: 'Symbols and grammar labels' }); await signs.getByRole('tab', { name: 'Verb forms' }).waitFor(); await wide(d, 'symbols'); await d.goBack(); await signs.waitFor({ state: 'detached' });
  const was = await html(); await menu('Insert', /^Emoji/); const faces = d.getByRole('dialog', { name: 'Emoji' }); await faces.locator('.em-cell').nth(3).tap(); await faces.waitFor({ state: 'detached' }); assert.notEqual(await html(), was, 'no emoji was added'); await pic(d, 'lesson-tools');
  await page.evaluate((e) => e.editor.chain().insertTable({ rows: 2, cols: 2 }).run()); await page.locator('td, th').first().tap(); await d.locator('body > .el-quick').getByRole('button', { name: 'Settings' }).tap(); const box = d.locator('.el-win'); await box.getByText('Size and place').tap(); const col = () => page.locator('td, th').first().evaluate((e) => e.getBoundingClientRect()), a = (await col()).width, h = (await col()).height;
  await box.getByRole('button', { name: 'Column width: smaller' }).tap(); await until(d, 'the column is as wide as it was', async () => (await col()).width < a - 5); await box.getByRole('button', { name: 'Row height: larger' }).tap(); await until(d, 'the row is as tall as it was', async () => (await col()).height > h + 5); await pic(d, 'lesson-table-size'); await d.goBack();
  await until(d, 'the task isn’t saved', async () => JSON.stringify(await d.evaluate((k) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k)), at)).includes('example.com')); await menu('File', /^Earlier versions/); const old = d.getByRole('dialog', { name: /^Earlier versions/ }); const top = old.locator('.versions-list button').first(); if (/^Now/.test(await top.innerText())) { await top.tap(); assert.ok(await old.getByRole('button', { name: 'Restore this version' }).isDisabled(), 'how it is now is not restored'); } await old.locator('.versions-list button').last().tap(); await old.getByRole('button', { name: 'Restore this version' }).tap(); await until(d, 'the earlier version isn’t back', async () => !(await html()).includes('example.com')); void C; await d.context().close();
}

// Two teachers at one task, one of them on a phone; and a comment on words chosen in a lesson file.
async function together(s, BASE) {
  const { d } = await lesson(s, BASE), { itemId, classId } = s.demo;
  const e = await d.context().newPage(); await e.goto(`${BASE}/test/mock/store.ts`);
  await e.evaluate(async (c) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'users', 'teacher2'), { role: 'teacher', displayName: 'Beth', email: 'beth@example.com' }); await f.updateDoc(f.doc({}, 'classes', c), { coTeachers: { teacher2: { role: 'co', email: 'beth@example.com', name: 'Beth' } }, teacherIds: ['teacher2'] }); const all = JSON.parse(localStorage.mockauth); all.teacher2 = { uid: 'teacher2', email: 'beth@example.com', displayName: 'Beth', password: 'x' }; localStorage.mockauth = JSON.stringify(all); }, classId);
  await e.evaluate(() => sessionStorage.setItem('mockuid', 'teacher2')); await e.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
  const box = '.ProseMirror[aria-label=Task]', type = (p, w) => p.locator(box).evaluate((x, w) => x.editor.commands.insertContentAt(1, w), w); for (const p of [d, e]) { await p.getByRole('button', { name: 'Edit', exact: true }).tap({ timeout: 60000 }); await p.locator(box).waitFor(); }
  await type(e, 'Lions '); await d.locator('.lop-bar').getByText('Beth is editing this task').waitFor(); await until(d, 'her words don’t come', async () => (await d.locator(box).innerText()).includes('Lions'), 20000); await wide(d, 'a colleague at the task'); await pic(d, 'lesson-together'); await type(d, 'Tigers '); await until(e, 'the phone’s words don’t come', async () => { const t = await e.locator(box).innerText(); return t.includes('Tigers') && t.includes('Lions'); }, 20000); await e.close();
  const id = await d.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'lesson', 'A file', '', { standaloneLesson: true })); await d.goto(`${BASE}/doc/${id}`); await d.locator('.wbar').or(d.getByRole('button', { name: 'Write a task' })).first().waitFor({ timeout: 60000 }); await d.waitForTimeout(1500); if (!await d.locator('.wbar').count()) await d.getByRole('button', { name: 'Write a task' }).tap(); await d.locator('.wbar').waitFor();
  await d.locator(box).evaluate((x) => { x.editor.commands.focus(); x.editor.commands.insertContent('A wonderful summer'); x.editor.commands.setTextSelection({ from: 3, to: 12 }); }); await d.getByRole('button', { name: 'Add a comment' }).tap(); await d.keyboard.type('A better word?'); await d.getByRole('button', { name: 'Send', exact: true }).tap();
  await until(d, 'the comment isn’t saved', async () => Object.entries(JSON.parse(await d.evaluate(() => localStorage.mockfs))).some(([k, v]) => k.startsWith(`sharedDocs/${id}/comments/`) && v.quote === 'wonderful')); await d.context().close();
}

export const phoneLessonEditorJourneys = {
  'A lesson on a teacher’s phone: rename it, put learners in groups by tapping, and Back closes the notebook': about,
  'A lesson on a teacher’s phone: an empty one offers ways to begin, and tasks come from another lesson': empty,
  'A lesson on a teacher’s phone: Edit writes the task, with its settings and notes a tap away': write,
  'A lesson on a teacher’s phone: the tasks are a sheet to go through, add to, carry, swipe and choose from': tasks,
  'A lesson on a teacher’s phone: what is added has its settings in one bar, a table its rows, and paper is one page': adding,
  'A lesson on a teacher’s phone: a second version is made and given out, and a picture is cropped with a finger': versions,
  'A lesson on a teacher’s phone: it can be changed while it is taught': whileTeaching,
  'A lesson on a teacher’s phone: a task is imported from a file, from text and from a part marked with a finger': imports,
  'A lesson on a teacher’s phone: links, sounds, signs, emoji, a table’s sizes, notes and earlier versions': tools,
  'A lesson on a teacher’s phone: a colleague is at the same task, and words have a comment': together,
  'A lesson on an upright tablet: its tasks are under each other': tablet,
};
