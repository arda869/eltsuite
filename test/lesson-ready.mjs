// Getting a lesson ready and teaching it: Check this lesson, find and replace in a lesson, its minutes, the timer’s last
// minute and its “+1 minute”, and a note to yourself. Journeys of test/smoke.mjs. READY_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';

const SHOTS = process.env.READY_SHOTS;
export const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const t = (text) => ({ type: 'text', text }), para = (...content) => ({ type: 'paragraph', content }), docOf = (...content) => ({ type: 'doc', content });
/** The seeded lesson with these tasks in it: [{ id, title, instructions, content, key, ... }]. */
async function lesson(s, tasks, { item = {}, more = {} } = {}) {
  const { p, demo: d } = s, at = `classes/${d.classId}/items/${d.itemId}`;
  await p.evaluate(({ at, tasks, item, more }) => {
    const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(at + '/tasks/') || k.startsWith(at + '/private/')) delete fs[k];
    tasks.forEach(({ id, key, ...task }, order) => { fs[`${at}/tasks/${id}`] = { kind: 'task', instructions: '', order, hidden: false, locked: false, ...task }; if (key) fs[`${at}/tasks/${id}/private/key`] = key; });
    Object.assign(fs[at], item); Object.assign(fs, more);
    localStorage.mockfs = JSON.stringify(fs);
  }, { at, tasks, item, more });
  return at;
}
const store = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
/** The same browser again, in sharp pictures and with its own size. */
async function view(s, BASE, address, { width = 1300, height = 900, dark = false, as = 'teacher', phone = false } = {}) {
  const kept = await s.p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
  if (dark) kept[0].theme = 'dark';
  const ctx = await s.ctx.browser().newContext({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 2 : 1, colorScheme: dark ? 'dark' : 'light', hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([l, x]) => { if (!sessionStorage.copied) { for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); sessionStorage.copied = '1'; } }, kept);
  const p = await ctx.newPage(); p.on('pageerror', (e) => s.errors.push(`Crash: ${e.message}`)); p.setDefaultTimeout(30000);
  if (as !== 'teacher') { await p.goto(`${BASE}/dev.html?as=${as}`); await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 90000 }); }
  await p.goto(BASE + address);
  await p.locator('.task-frame:visible, .ll:visible, main:visible').first().waitFor({ timeout: 180000 }); await p.locator('b').filter({ hasText: 'Opening…' }).waitFor({ state: 'detached', timeout: 180000 });
  return { p, ctx };
}
const pic = async (p, name) => { if (SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const tools = async (p, row) => { await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Tools', exact: true }).click(); await p.getByRole('menu', { name: 'Tools', exact: true }).getByRole('menuitem', { name: row, exact: true }).click(); };
const urlOf = (s) => `/class/${s.demo.classId}/lesson/${s.demo.itemId}`;

const learnerUrl = (s) => `/learn/${s.demo.itemId}`;
const teach = async (p) => { await p.locator('.mode-btn').click(); await p.getByRole('menuitemradio', { name: /Teaching/ }).click(); await p.locator('.suite-topbar').getByRole('group', { name: 'Teaching tools' }).waitFor(); };
const toolsTab = (p) => p.locator('.live-panel').getByRole('tab', { name: /^Tools/ }).click();
const fullScreen = async (p) => { await toolsTab(p); await p.locator('.class-tools').getByRole('button', { name: /^Full screen/ }).click(); };
const live = (p, s, patch) => p.evaluate(({ key, patch }) => { const fs = JSON.parse(localStorage.mockfs); fs[key] = { ...fs[key], ...patch }; localStorage.mockfs = JSON.stringify(fs); window.dispatchEvent(new StorageEvent('storage', { key: 'mockfs' })); }, { key: `classes/${s.demo.classId}/live/state`, patch });

async function checks(s, BASE) {
  const at = await lesson(s, [
    { id: 'one', title: 'Your travels', instructions: 'Complete the sentences.', content: docOf(para(t('She '), { type: 'gap', attrs: { id: 'g1', answers: [] } }, t(' been to Japan.')), para(t('They '), { type: 'gap', attrs: { id: 'g2', answers: [] } }, t(' never met.'))), key: { g1: { kind: 'gap', answers: ['has'] }, g2: { kind: 'gap', answers: [] } } },
    { id: 'two', title: 'Listen', instructions: 'Listen and take notes.', content: docOf({ type: 'media', attrs: { media: 'gone', kind: 'audio', title: 'At the airport' } }, para(t('Write what you hear.'))) },
    { id: 'three', title: 'Talk about it', content: docOf({ type: 'paragraph' }) },
  ]);
  const { p, ctx } = await view(s, BASE, urlOf(s));
  await p.locator('.task-frame .ProseMirror').first().waitFor();
  await tools(p, 'Check this lesson…');
  const box = p.locator('.task-side .lesson-check'), rows = box.locator('.document-check-item');
  await until(p, 'the three faults', async () => (await rows.count()) === 3 || (await rows.allInnerTexts()));
  assert.deepEqual((await rows.locator('strong').allTextContents()), ['A gap has no answer', 'A sound won’t open', 'This task is empty']);
  assert.equal(await rows.first().locator('q').textContent(), 'They ___ never met.');
  // Going to one selects it, with its settings under the list. Put right, it goes from the list.
  await p.locator('.task-row').nth(2).locator('.task-pick').click(); await p.locator('.task-title').filter({ visible: true }).first().waitFor();
  await rows.first().getByRole('button', { name: 'Show me' }).click();
  await until(p, 'the gap is selected', async () => p.evaluate(() => document.activeElement?.matches('.gap-in') && document.activeElement.value === ''));
  assert.equal(await p.locator('.task-frame input.task-title').inputValue(), 'Your travels');
  assert.equal(await p.locator('.task-side .el-tabbed:visible, .task-side .task-pane:visible').count(), 0, 'the list has the pane to itself');
  await until(p, 'all three in view', () => box.evaluate((e) => e.scrollHeight <= e.clientHeight + 1));
  await pic(p, '1-check-this-lesson');
  await p.keyboard.type('have'); await p.keyboard.press('Tab');
  await until(p, 'a gap with its answer is off the list', async () => (await rows.count()) === 2);
  // Dismissed for this lesson only, and still dismissed after opening the lesson again.
  await rows.filter({ hasText: 'A sound won’t open' }).getByRole('button', { name: 'Dismiss' }).click();
  await until(p, 'dismissed', async () => (await rows.count()) === 1);
  assert.equal((await store(p))[at + '/private/check'].dismissed.length, 1);
  await rows.first().getByRole('button', { name: 'Show me' }).click();
  await until(p, 'the empty task is open', async () => (await p.locator('.task-frame input.task-title').inputValue()) === 'Talk about it');
  await p.locator('.task-frame .frame-body .ProseMirror').click(); await p.keyboard.type('Tell your partner about a trip.');
  await box.getByText('Nothing to fix.').waitFor(); assert.match(await box.innerText(), /1 message dismissed/);
  await p.keyboard.press('Control+s').catch(() => {});
  await box.getByRole('button', { name: 'Close the lesson check' }).click(); await box.waitFor({ state: 'detached' });
  // From the keyboard, by name, in Search.
  await p.locator('.task-frame input.task-title').click(); await p.keyboard.press('Control+k');
  await p.getByRole('dialog', { name: 'Search ELT Suite' }).getByRole('combobox').fill('check this');
  const hit = p.getByRole('option', { name: /Check this lesson/ }); await hit.waitFor(); await p.keyboard.press('Enter');
  await box.getByText('Nothing to fix.').waitFor();
  await box.getByRole('button', { name: 'Show the message again' }).click(); await until(p, 'brought back', async () => (await rows.count()) === 1);
  await ctx.close();
  // Narrow, where there is no pane: a window that stays on the screen.
  const small = await view(s, BASE, urlOf(s), { width: 800, height: 900, dark: true });
  await small.p.locator('.task-frame .ProseMirror').first().waitFor(); await tools(small.p, 'Check this lesson…');
  const win = small.p.locator('.lesson-check'); await win.locator('.document-check-item').first().waitFor(); const b = await win.boundingBox();
  assert.ok(b.x >= 0 && b.x + b.width <= 800 && b.y >= 0 && b.y + b.height <= 900, JSON.stringify(b));
  await pic(small.p, '1-check-narrow-dark');
  await small.ctx.close();
}

const edit = async (p, row) => { await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Edit', exact: true }).click(); await p.getByRole('menu', { name: 'Edit', exact: true }).getByRole('menuitem', { name: row }).click(); };
async function finds(s, BASE) {
  const d = s.demo, at = await lesson(s, [
    { id: 'one', title: 'Anna’s trip', instructions: 'Read about Anna.', content: docOf(para(t('Anna '), { type: 'text', text: 'loves', marks: [{ type: 'bold' }] }, t(' Japan.'))) },
    { id: 'two', title: 'Check', instructions: 'Complete the sentences.', content: docOf(para(t('Her name is '), { type: 'gap', attrs: { id: 'g1', answers: [] } }, t('.')), { type: 'mcq', attrs: { id: 'q1', prompt: 'Who loves Japan?', options: ['Ben', 'Anna'], correct: -1, multi: false } }), key: { g1: { kind: 'gap', answers: ['Anna'] }, q1: { kind: 'mcq', correct: 1 } } },
    { id: 'three', title: 'Talk', instructions: '', content: docOf(para(t('Would you like to go?'))) },
  ], { more: { [`classes/${d.classId}/answers/two_x`]: { learnerUid: 'x', learnerId: 'x', itemId: d.itemId, taskId: 'two', responses: { g1: 'Anna' }, checked: true, score: 1, total: 2 } } });
  const { p, ctx } = await view(s, BASE, urlOf(s));
  await p.locator('.task-frame .frame-body .ProseMirror').click();
  await p.keyboard.press('Control+f');
  const win = p.getByRole('dialog', { name: 'Find and replace' }), status = win.locator('.document-find-navigation [role=status]');
  await win.getByRole('textbox', { name: 'Find', exact: true }).fill('Anna'); await status.filter({ hasText: '1 of 5 matches' }).waitFor();
  await win.getByText('Task 1, title:').waitFor();
  // Enter goes on through the tasks, and the words typed stay in the window.
  for (const [n, where] of [[2, 'Task 1, instruction:'], [3, 'Task 1:'], [4, 'Task 2:']]) { await p.keyboard.press('Enter'); await status.filter({ hasText: `${n} of 5 matches` }).waitFor(); await win.getByText(where).waitFor(); }
  await until(p, 'the task the match is in is open', async () => (await p.locator('.task-frame input.task-title').inputValue()) === 'Check');
  assert.equal(await win.getByRole('textbox', { name: 'Find', exact: true }).inputValue(), 'Anna');
  await win.getByRole('textbox', { name: 'Replace with', exact: true }).fill('Maria');
  await win.getByText('Replace all changes 5 matches in 2 tasks. You can undo this.').waitFor();
  await win.getByText('Learners have already answered 1 of these tasks. Where a right answer changes, the learners’ work is marked again.').waitFor();
  await p.waitForTimeout(300); await pic(p, '2-find-in-lesson');
  const before = await store(p);
  await win.getByRole('button', { name: 'Replace all', exact: true }).click();
  await win.getByText('5 matches replaced in 2 tasks. You can undo this. Learners have already answered 1 task whose right answers changed. The learners’ work is marked again.').waitFor();
  const after = await store(p), one = after[at + '/tasks/one'], two = after[at + '/tasks/two'], key = after[at + '/tasks/two/private/key'];
  assert.deepEqual([one.title, one.instructions, one.content.content[0].content[1].marks[0].type], ['Maria’s trip', 'Read about Maria.', 'bold']);
  assert.ok(!JSON.stringify([one, two, key]).includes('Anna')); assert.deepEqual(key.g1.answers, ['Maria']);
  assert.equal(two.content.content[1].attrs.options[key.q1.correct], 'Maria', 'the same option is right');
  assert.ok(!JSON.stringify(two.content).includes('"answers":["Maria"]'), 'the answer is not in what learners read');
  // One Undo puts the whole lesson back.
  await win.getByRole('button', { name: 'Close find and replace' }).click(); await p.locator('.task-frame .frame-body .ProseMirror').getByText('Her name is').click(); await p.keyboard.press('Control+z');
  await until(p, 'Undo puts it all back', async () => { const fs = await store(p); return ['one', 'two'].every((id) => JSON.stringify(fs[`${at}/tasks/${id}`].content) === JSON.stringify(before[`${at}/tasks/${id}`].content) && fs[`${at}/tasks/${id}`].title === before[`${at}/tasks/${id}`].title) && fs[at + '/tasks/two/private/key'].g1.answers[0] === 'Anna'; });
  await p.locator('.task-frame').getByText('Anna').first().waitFor();
  // One at a time in the open task is a step of its own text; a change that would lose an answer isn't made.
  await edit(p, /^Find/); await win.getByRole('textbox', { name: 'Find', exact: true }).fill('name'); await status.filter({ hasText: '1 of 1 matches' }).waitFor();
  await win.getByRole('textbox', { name: 'Replace with', exact: true }).fill('surname'); await win.getByRole('button', { name: 'Replace', exact: true }).click();
  await p.locator('.task-frame .frame-body').getByText('Her surname is').waitFor();
  await win.getByRole('textbox', { name: 'Find', exact: true }).fill('Anna'); await win.getByRole('textbox', { name: 'Replace with', exact: true }).fill(''); await status.filter({ hasText: 'of 5 matches' }).waitFor();
  await win.getByRole('button', { name: 'Replace all', exact: true }).click(); await win.getByText(/(1 match wasn’t|matches weren’t) changed, because the questions? would have no answers?/).waitFor();
  assert.deepEqual((await store(p))[at + '/tasks/two/private/key'].g1.answers, ['Anna']);
  await ctx.close();
}

async function time(s, BASE) {
  const task = (id, title) => ({ id, title, instructions: 'Talk together.', content: docOf(para(t('What do you do at weekends?'))) });
  const at = await lesson(s, [task('one', 'Warm-up'), task('two', 'Read about it'), task('three', 'Talk')]);
  const { p, ctx } = await view(s, BASE, urlOf(s)), box = p.getByRole('textbox', { name: 'Minutes for this task' }), line = p.locator('.lesson-time'), saved = async () => (await store(p))[at + '/private/plan']?.stages ?? {};
  await box.waitFor(); assert.equal(await line.count(), 0, 'nothing until a task has minutes'); assert.equal((await store(p))[at + '/private/plan'], undefined, 'and nothing is saved by looking');
  await box.fill('10'); await line.getByText('About 10 minutes').waitFor(); await line.getByText('2 tasks have no time yet').waitFor();
  await p.locator('.task-row').nth(1).locator('.task-pick').click(); await until(p, 'the next task has none', async () => (await box.inputValue()) === ''); await box.fill('45 min');
  await line.getByText('About 55 minutes').waitFor(); await line.getByText('1 task has no time yet').waitFor();
  await until(p, 'saved with the plan', async () => { const x = await saved(); return x.one?.minutes === 10 && x.two?.minutes === 45; });
  await pic(p, '3-lesson-time');
  // The lesson plan has the same minutes.
  await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'View', exact: true }).click(); await p.getByRole('menu', { name: 'View', exact: true }).getByText('Lesson plan').click();
  assert.equal(await p.locator('.lplan').getByRole('textbox', { name: 'Minutes for Read about it' }).inputValue(), '45');
  await p.locator('.lplan').getByRole('textbox', { name: 'Minutes for Read about it' }).fill('20'); await line.getByText('About 30 minutes').waitFor();
  await p.locator('.task-row').nth(1).locator('.task-pick').click(); await p.locator('.lplan').getByRole('button', { name: 'Back to the task' }).click(); await until(p, 'changed in the plan, changed here', async () => (await box.inputValue()) === '20');
  await box.fill(''); await line.getByText('About 10 minutes').waitFor();
  await ctx.close();
  // A learner never sees it.
  await s.p.evaluate(([k, v]) => { const fs = JSON.parse(localStorage.mockfs); fs[k] = v; localStorage.mockfs = JSON.stringify(fs); }, [at + '/private/plan', { stages: { one: { minutes: 10 } } }]);
  const l = await view(s, BASE, learnerUrl(s), { as: 'Mia' }); await l.p.getByText('What do you do at weekends?').first().waitFor(); assert.ok(!/About 10 minutes|no time yet/.test(await l.p.locator('body').innerText()));
  await l.ctx.close();
}

const TASK = [{ id: 'one', title: 'Warm-up', instructions: 'Talk together.', content: docOf(para(t('What do you do at weekends?'))) }];
/** Counts the notes a page plays, and the times “One minute left” is said. */
const LISTEN = () => { window.__notes = []; window.__said = 0; const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (...a) { window.__notes.push(this.frequency.value); return start.apply(this, a); }; let was = ''; setInterval(() => { const now = [...document.querySelectorAll('[role="status"]')].some((e) => e.textContent === 'One minute left') ? 'yes' : ''; if (now && !was) window.__said += 1; was = now; }, 50); };
async function lastMinute(s, BASE) {
  await lesson(s, TASK);
  await live(s.p, s, { teaching: true, itemId: s.demo.itemId, taskId: 'one', teacherName: 'Arda', teacherUid: 'teacher1', timer: null });
  for (const [who, address] of [['Mia', learnerUrl(s)], ['teacher', urlOf(s)]]) {
    const { p, ctx } = await view(s, BASE, address, { as: who, dark: who === 'Mia', width: who === 'Mia' ? 360 : 1300, height: who === 'Mia' ? 740 : 900 }), clock = p.locator('.timer-card:visible');
    await p.getByText('What do you do at weekends?').first().waitFor(); await p.evaluate(LISTEN);
    if (who === 'teacher') { if (!await p.locator('.suite-topbar').getByRole('group', { name: 'Teaching tools' }).count()) await teach(p); await fullScreen(p); }
    const set = (left, total) => live(p, s, { timer: { endsAt: Date.now() + left * 1000, total } });
    // The page may write the class’s state itself as it opens, over this: then it is started again.
    await until(p, `${who}: the timer shows`, async () => { await set(64, 300); return clock.waitFor({ timeout: 3000 }).then(() => true); }, 40000); assert.ok(!/minute/.test(await clock.getAttribute('class')), 'nothing before the last minute');
    await until(p, `${who}: the last minute`, async () => /\bminute\b/.test(await clock.getAttribute('class')), 15000);
    await clock.getByText('last minute').waitFor(); await until(p, 'said once, with one soft note', async () => { const x = await p.evaluate(() => [window.__said, window.__notes]); return (x[0] === 1 && x[1].length === 1 && Math.round(x[1][0]) === 523) || x; });
    assert.equal(await clock.evaluate((e) => getComputedStyle(e).animationName), 'none', 'nothing moves');
    await p.waitForTimeout(1500); await pic(p, `4-last-minute-${who === 'teacher' ? 'class-screen' : 'learner'}`);
    // A timer of a minute or less has no last minute, and nor does one opened half-way through it.
    await set(58, 60); await until(p, 'no last minute in a short timer', async () => !/\bminute\b/.test(await clock.getAttribute('class')));
    assert.deepEqual(await p.evaluate(() => [window.__said, window.__notes.length]), [1, 1]);
    await ctx.close();
  }
}
async function plusOne(s, BASE) {
  await lesson(s, TASK);
  const { p, ctx } = await view(s, BASE, urlOf(s)); await teach(p);
  const state = async () => (await store(p))[`classes/${s.demo.classId}/live/state`].timer, ends = Date.now() + 90000, bar = p.locator('.suite-topbar').getByRole('button', { name: '+1 minute' });
  assert.equal(await bar.count(), 0, 'only while a timer runs');
  await live(p, s, { timer: { endsAt: ends, total: 300 } }); await bar.waitFor();
  assert.equal(await bar.evaluate((e) => Math.round(e.getBoundingClientRect().height)), 36);
  await pic(p, '5-one-minute-more');
  await bar.focus(); await p.keyboard.press('Enter'); await until(p, 'a minute more', async () => { const x = await state(); return x.endsAt === ends + 60000 && x.total === 360; });
  // On the class screen too, and after it has ended.
  await fullScreen(p); const clock = p.locator('.timer-card:visible'), more = clock.getByRole('button', { name: '+1 minute' });
  await more.waitFor(); await live(p, s, { timer: { endsAt: Date.now() - 20000, total: 300 } }); await clock.getByText('Time’s up').waitFor();
  await more.click(); await until(p, 'a minute from now', async () => { const x = await state(); return x.total === 60 && Math.abs(x.endsAt - Date.now() - 60000) < 5000; });
  await clock.getByText(/^(1:00|0:5\d)$/).waitFor();
  // Learners’ clocks follow: they read the same record.
  const kept = await store(p); await s.p.evaluate((fs) => { localStorage.mockfs = JSON.stringify(fs); }, kept);
  const l = await view(s, BASE, learnerUrl(s), { as: 'Mia', width: 360, height: 740 }); await l.p.locator('.timer-card:visible').getByText(/^(1:00|0:\d\d)$/).waitFor();
  assert.equal(await l.p.getByRole('button', { name: '+1 minute' }).count(), 0); await l.ctx.close();
  await ctx.close();
}
async function notes(s, BASE) {
  await lesson(s, TASK);
  const { p, ctx } = await view(s, BASE, urlOf(s)), saved = async () => Object.entries(await store(p)).filter(([k]) => k.startsWith(`classes/${s.demo.classId}/privateNotes/`)).map(([, v]) => v);
  await p.locator('.task-row').first().waitFor(); assert.equal(await p.getByRole('button', { name: /notes? to yourself/i }).count(), 0, 'nothing until there is a note');
  await teach(p); await toolsTab(p);
  const tile = p.locator('.class-tools').getByRole('button', { name: 'Note to yourself' }), box = p.getByRole('textbox', { name: 'Note to yourself' });
  await tile.click(); await until(p, 'ready to type', () => box.evaluate((e) => e === document.activeElement));
  await box.fill('Go over “since” and “for” with Mia'); await pic(p, '6-note-to-yourself');
  // Put away half-written, it is still there. Enter saves it, and it leaves the screen.
  await tile.click(); await box.waitFor({ state: 'detached' }); await tile.click(); assert.equal(await box.inputValue(), 'Go over “since” and “for” with Mia');
  await box.press('Enter'); await p.getByText('Your note is saved with this lesson.').waitFor(); assert.equal(await box.inputValue(), '');
  const [one] = await saved(); assert.deepEqual([one.uid, one.itemId, one.text, !!one.at, Object.keys(one).length], ['teacher1', s.demo.itemId, 'Go over “since” and “for” with Mia', true, 4]);
  assert.ok(!(await p.locator('body').innerText()).includes('Go over'), 'a saved note is not on the screen while teaching');
  // The page the class sees has no such tool.
  await fullScreen(p); await p.waitForTimeout(800);
  const tools = p.getByRole('button', { name: 'Class tools' }).filter({ visible: true }); if (await tools.count()) await tools.first().click();
  assert.equal(await box.count() + await tile.count(), 0, 'no notes on the class screen');
  const kept = await store(p); delete kept[`classes/${s.demo.classId}/live/state`]; await ctx.close();
  // Afterwards it is in the lesson, for this teacher.
  await s.p.evaluate((fs) => { localStorage.mockfs = JSON.stringify(fs); }, kept);
  const after = await view(s, BASE, urlOf(s)), q = after.p, open = q.getByRole('button', { name: '1 note to yourself' });
  await open.focus(); await q.keyboard.press('Enter'); const list = q.getByRole('dialog', { name: 'Notes to yourself' }); await list.getByText('Go over “since” and “for” with Mia').waitFor(); await pic(q, '6-notes-in-the-lesson');
  await q.keyboard.press('Escape'); await list.waitFor({ state: 'detached' }); await open.click();
  await list.getByRole('button', { name: 'Delete' }).click(); await q.getByRole('button', { name: 'Delete note' }).click(); await list.getByText(/^No notes yet/).waitFor(); await open.waitFor({ state: 'detached' });
  await after.ctx.close();
  // Deleting the lesson names the notes, from the lesson and from the class. Without any, the question is as before.
  await s.p.evaluate((fs) => { localStorage.mockfs = JSON.stringify(fs); }, kept);
  const gone = await view(s, BASE, urlOf(s)), g = gone.p, sure = g.getByRole('dialog').filter({ hasText: 'You can restore the lesson for 30 days' });
  await g.getByRole('button', { name: '1 note to yourself' }).waitFor(); await g.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click(); await g.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await sure.getByText('The tasks, your learners’ answers and your notes to yourself will be deleted too. You can restore the lesson for 30 days, from Recently deleted in this class. After that, we delete the lesson for good.').waitFor(); await sure.getByRole('button', { name: 'Cancel' }).click();
  await g.goto(`${BASE}/class/${s.demo.classId}`); await g.getByRole('button', { name: 'More for Present perfect: experiences', exact: true }).click(); await g.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await sure.getByText('The tasks, your learners’ answers and your notes to yourself will be deleted too. You can restore the lesson for 30 days, from Recently deleted in this class. After that, we delete the lesson for good.').waitFor();
  await gone.ctx.close();
}

export const readyJourneys = {
  'Timer: its last minute shows calmly to the class and to learners, with one soft note, said once': lastMinute,
  'Timer: +1 minute while it runs and after it ends, on every clock': plusOne,
  'A note to yourself: written while teaching, never on the class screen, and in the lesson afterwards': notes,
  'Lesson time: a task’s minutes in its settings and in the lesson plan are the same, and only the teacher sees what they come to': time,
  'Find and replace in a lesson: every task’s title, instruction, text and questions, answers with them, and one Undo': finds,
  'Check this lesson: what isn’t ready is listed in the pane, opens where it is, goes as it is put right, and can be dismissed': checks,
};
