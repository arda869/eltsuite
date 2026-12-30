import { demoReady } from './demo-ready.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://localhost:5184';
const screenshots = process.env.SCREENSHOT_DIR;
if (screenshots) await mkdir(screenshots, { recursive: true });
const vite = process.env.TEST_BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', '5184'], { stdio: 'ignore', detached: true });
if (vite) {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await fetch(base).then(response => response.ok, () => false)) { ready = true; break; }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!ready) { process.kill(-vite.pid); throw new Error('The local lesson preview server did not start.'); }
}
// The lesson's menus (File, Edit, … Teach, Tools) hold what the More button held; a phone keeps More.
const openLessonMenu = async (page, name) => { const menu = page.getByRole('menu', { name, exact: true }); if (await menu.isVisible().catch(() => false)) return menu; await page.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name, exact: true }).click(); await menu.waitFor(); return menu; };
const browser = await chromium.launch({ headless: true, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const teacher = await context.newPage();
  await demoReady(teacher, `${base}/dev.html?seed&as=teacher`);
  if (screenshots) {
    const demo = await teacher.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
    await teacher.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
    await teacher.locator('.classes-shell .task-frame').waitFor();
    await teacher.screenshot({ path: `${screenshots}/class-lesson-editor-1280.png` });
  }
  await teacher.evaluate(() => localStorage.setItem('rll.fixture', JSON.stringify({ code: '482193', run: { runId: 'fixture-run', resourceId: 'fixture-resource', title: 'Standalone conversation lesson', edition: 1, status: 'lobby', currentTaskId: null, taskIds: ['task-1'], taskTitles: { 'task-1': 'First task' }, startedAt: Date.now(), endedAt: null, participantCount: 0, joinOpen: true, expired: false }, participants: [], answers: [] })));
  // The old page for teaching a Hub lesson live has gone: a Hub lesson goes live in the lesson editor.
  await teacher.goto(`${base}/resource-hub/lesson/live/fixture-run`);
  await teacher.waitForURL('**/resource-hub');
  // Learners who joined a lesson of that kind keep their page; what they send, and the next task, are in the lesson's record.
  const record = () => teacher.evaluate(() => JSON.parse(localStorage.getItem('rll.fixture')));
  const until = async (what, test) => { for (let i = 0; i < 50; i++) { if (test(await record())) return; await new Promise(resolve => setTimeout(resolve, 200)); } throw new Error(what); };
  const change = (run) => teacher.evaluate((run) => { const saved = JSON.parse(localStorage.getItem('rll.fixture')); saved.run = { ...saved.run, ...run }; localStorage.setItem('rll.fixture', JSON.stringify(saved)); }, run);

  const learner = await context.newPage();
  await learner.goto(`${base}/lesson-join/482193`);
  await learner.getByRole('heading', { name: 'What’s your name?' }).waitFor();
  if (screenshots) await learner.screenshot({ path: `${screenshots}/live-lesson-learner-join.png` });
  await learner.getByLabel('Your name').fill('Mia');
  await learner.getByRole('button', { name: 'Join', exact: true }).click();
  await learner.getByRole('heading', { name: 'You’re in.' }).waitFor();
  assert.equal(await learner.getByRole('group', { name: 'Tell your teacher' }).getByRole('button').count(), 3);
  await learner.getByRole('button', { name: 'Raise your hand' }).click();
  await until('the raised hand is sent', saved => saved.participants[0]?.signal?.hand);
  await learner.getByRole('button', { name: 'I’m stuck: tell your teacher' }).click();
  await until('“I’m stuck” is sent', saved => saved.participants[0]?.signal?.stuck);
  await learner.getByRole('button', { name: 'Send a reaction' }).click();
  await learner.getByRole('button', { name: 'Got it' }).click();
  await until('the reaction is sent', saved => saved.participants[0]?.signal?.reaction);
  if (screenshots) await learner.screenshot({ path: `${screenshots}/live-lesson-learner-waiting.png` });
  assert.equal((await record()).participants[0].name, 'Mia');
  await change({ status: 'running', currentTaskId: 'task-1' });
  await learner.getByRole('heading', { name: 'First task' }).waitFor({ timeout: 10000 });
  const spacing = await learner.evaluate(() => {
    const status = document.querySelector('.rll-compact-live-bar')?.getBoundingClientRect();
    const frame = document.querySelector('.rll-session .task-frame')?.getBoundingClientRect();
    const controls = document.querySelector('.rll-live-float')?.getBoundingClientRect();
    return { gap: frame.top - status.bottom, controlsLeft: controls.left };
  });
  assert.ok(spacing.gap >= 6 && spacing.gap <= 14, `live status and task use one compact gap: ${JSON.stringify(spacing)}`);
  assert.ok(spacing.controlsLeft <= 20, `learner controls stay at bottom left: ${JSON.stringify(spacing)}`);
  await learner.getByRole('button', { name: 'Hide the task list' }).click();
  // The list slides away, then it is gone.
  await learner.locator('#rll-task-list').waitFor({ state: 'hidden', timeout: 2000 });
  await learner.getByRole('button', { name: 'Show the task list' }).click();
  await learner.locator('#rll-task-list').waitFor({ timeout: 2000 });
  if (screenshots) await learner.screenshot({ path: `${screenshots}/live-lesson-learner-task.png` });
  await learner.getByRole('button', { name: 'Send answer' }).click();
  await until('the answer is sent', saved => saved.answers.length === 1);
  await change({ status: 'ended', endedAt: Date.now() });
  await teacher.goto(`${base}/resource-hub/lesson/fixture-resource/history?run=fixture-run`);
  await teacher.getByRole('heading', { name: 'Teaching history' }).first().waitFor({ state: 'attached' });
  await teacher.getByRole('button', { name: /First task/ }).click();
  await teacher.getByText('Question 1').first().waitFor();
  if (screenshots) await teacher.screenshot({ path: `${screenshots}/live-lesson-teaching-history.png` });
  const classLesson = await teacher.evaluate(async () => {
    const fixture = JSON.parse(localStorage.getItem('mockdemo'));
    const { db } = await import('/src/lib/firebase.ts');
    const { doc, setDoc } = await import('/test/mock/firestore.ts');
    await setDoc(doc(db, 'classes', fixture.classId, 'live', 'state'), { teaching: true, itemId: fixture.itemId, taskId: fixture.taskId || '', teacherName: 'Teacher' });
    return fixture.itemId;
  });
  await learner.goto(`${base}/learn/${classLesson}?as=Mia`);
  const classSignals = learner.getByRole('group', { name: 'Tell your teacher' });
  await classSignals.waitFor();
  assert.equal(await classSignals.getByRole('button').count(), 3);
  const classSpacing = await learner.evaluate(() => {
    const line = document.querySelector('header .live-line')?.innerText;
    const controls = document.querySelector('.live-float')?.getBoundingClientRect();
    return { line, strip: document.querySelectorAll('.center-col > .live-who').length, left: controls?.left };
  });
  assert.match(classSpacing.line ?? '', /^Live/, `the bar says the lesson is live: ${JSON.stringify(classSpacing)}`);
  assert.equal(classSpacing.strip, 0, 'and nothing about it stands over the task');
  assert.ok(classSpacing.left <= 20, `Class learner controls stay at bottom left: ${JSON.stringify(classSpacing)}`);
  if (screenshots) await learner.screenshot({ path: `${screenshots}/live-class-learner-task.png` });
  // A large class: the number is counted, and nobody listens to everybody. The names are read when asked for.
  const crowd = await teacher.evaluate(async itemId => {
    const fixture = JSON.parse(localStorage.getItem('mockdemo'));
    const { db } = await import('/src/lib/firebase.ts');
    const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    for (let i = 0; i < 40; i++) await setDoc(doc(db, 'classes', fixture.classId, 'presence', `crowd-${i}`), { name: `Learner ${i}`, learnerId: `crowd-${i}`, itemId, taskId: '', avatar: '', at: serverTimestamp() });
    return `classes/${fixture.classId}/presence`;
  }, classLesson);
  await learner.reload();
  const line = learner.locator('header .live-line');
  await line.getByText(/4[01] here/).waitFor();
  const listening = () => learner.evaluate(path => globalThis.__listens.filter(one => one === path).length, crowd);
  assert.equal(await listening(), 0, 'a learner does not listen to the whole class');
  await line.getByRole('button').click();
  await line.getByRole('group', { name: 'Who is here' }).getByText('Learner 39', { exact: false }).waitFor();
  assert.equal(await listening(), 1, 'until they ask who is here');
  await line.getByRole('button').click();
  await learner.setViewportSize({ width: 390, height: 844 });
  assert.ok((await learner.locator('.live-float').boundingBox()).x <= 20, 'Class learner signals stay bottom left on phones');
  await learner.setViewportSize({ width: 1280, height: 850 });
  // A personal Lesson file offers the same entry point; a Class-origin copy does not.
  await teacher.evaluate(async () => {
    const { db } = await import('/src/lib/firebase.ts');
    const { doc, setDoc } = await import('/test/mock/firestore.ts');
    const baseDoc = { owner: 'teacher1', ownerName: 'Teacher', title: 'My standalone lesson', kind: 'lesson', standaloneLesson: true, docKey: 'fixture-doc-key', members: {}, memberIds: [] };
    await setDoc(doc(db, 'sharedDocs', 'standalone-file'), baseDoc);
    await setDoc(doc(db, 'sharedDocs', 'class-origin-file'), { ...baseDoc, title: 'Copied from Class', standaloneLesson: false, originClassId: 'class-1' });
    await setDoc(doc(db, 'sharedDocs', 'legacy-file'), { owner: 'teacher1', ownerName: 'Teacher', title: 'Older Class copy', kind: 'lesson', docKey: 'legacy-fixture-key', members: {}, memberIds: [] });
    await setDoc(doc(db, 'sharedDocs', 'standalone-file', 'tasks', 'task-1'), { order: 0, kind: 'task', title: 'First task', instructions: 'Choose the best answer.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Say hello.' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'g1', answers: ['says'] } }, { type: 'text', text: ' hello.' }] }] } });
    const fixture = JSON.parse(localStorage.getItem('rll.fixture'));
    fixture.run = { ...fixture.run, runId: 'file-run', fileId: 'standalone-file', resourceId: null, sourceKind: 'file', edition: null, status: 'lobby', currentTaskId: null, endedAt: null };
    fixture.participants = []; fixture.answers = [];
    localStorage.setItem('rll.fixture', JSON.stringify(fixture));
  });
  await teacher.goto(`${base}/doc/standalone-file`);
  await teacher.getByRole('menubar', { name: 'Lesson menus' }).waitFor();
  await teacher.setViewportSize({ width: 1280, height: 800 });
  const header = await teacher.locator('.dp.k-lesson > .suite-topbar').boundingBox();
  // The Screen and Paper switch left the bar (December top bars); As a learner is the view control there.
  const view = await teacher.getByRole('button', { name: 'As a learner', exact: true }).boundingBox();
  const comments = await teacher.getByRole('button', { name: 'Comments' }).boundingBox();
  const share = await teacher.getByRole('button', { name: 'Share' }).boundingBox();
  const outline = await teacher.locator('.lesson-file-shell .task-list').boundingBox();
  const settings = await teacher.getByRole('complementary', { name: 'Task settings' }).boundingBox();
  const shell = await teacher.locator('.dp.k-lesson').boundingBox();
  if (screenshots) await teacher.screenshot({ path: `${screenshots}/live-lesson-file-layout.png` });
  assert.ok(header && view && outline && view.y >= header.y && view.y + view.height <= header.y + header.height, 'As a learner belongs in the document header');
  assert.ok(comments && share && view && Math.abs(view.y + view.height / 2 - (comments.y + comments.height / 2)) <= 8 && Math.abs(view.y + view.height / 2 - (share.y + share.height / 2)) <= 8, 'As a learner shares the Comments and Share row at desktop width');
  assert.equal(await teacher.locator('.lf-start-live').count(), 0, 'Live lesson initiation belongs under Lesson, without a duplicate button');
  assert.ok(shell && outline && Math.abs(outline.y + outline.height - (shell.y + shell.height)) <= 2, `the lesson outline should fill its available height above Messages: ${JSON.stringify({shell,outline})}`);
  assert.ok(settings && outline && Math.abs(settings.y - outline.y) <= 1, 'the task settings rail aligns with the task list');
  // Columns come from the “Next column” line in the task; the task settings have no Layout tab (owner, December).
  assert.equal(await teacher.getByRole('tab', { name: 'Layout', exact: true }).count(), 0, 'the task settings have no Layout tab');
  // The pane has no tabs (owner, December). How the task prints is in it in both views.
  assert.equal(await teacher.getByRole('complementary', { name: 'Task settings' }).getByRole('tab').count(), 0, 'the task settings have no tabs');
  assert.equal(await teacher.locator('.lesson-file-shell .task-side [data-setting="paper"]').count(), 1, 'how the task prints is in its settings, once');
  await teacher.setViewportSize({ width: 900, height: 800 });
  const narrowHeader = await teacher.locator('.dp.k-lesson > .suite-topbar').boundingBox();
  const narrowView = await teacher.getByRole('button', { name: 'As a learner', exact: true }).boundingBox();
  const narrowOverflow = await teacher.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(narrowHeader && narrowView && narrowView.y + narrowView.height <= narrowHeader.y + narrowHeader.height, 'As a learner stays inside the header at narrow desktop width');
  assert.ok(narrowOverflow <= 1, `The standalone editor should not scroll horizontally: ${narrowOverflow}px`);
  await teacher.getByRole('button', { name: 'Show the task settings', exact: true }).click();
  await teacher.getByRole('complementary', { name: 'Task settings' }).waitFor({ state: 'visible' });
  await teacher.getByRole('button', { name: 'Close task settings' }).click();
  if (screenshots) await teacher.screenshot({ path: `${screenshots}/live-lesson-file-layout-900.png` });
  await teacher.setViewportSize({ width: 1280, height: 850 });
  await openLessonMenu(teacher, 'Teach');
  await teacher.getByRole('menuitem', { name: /^Teach live/ }).waitFor();
  await teacher.keyboard.press('Escape');
  await (await openLessonMenu(teacher, 'Tools')).getByRole('menuitem', { name: 'Use your own AI…', exact: true }).waitFor();
  await teacher.keyboard.press('Escape');
  await teacher.evaluate(()=>(localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'}))));
  await teacher.locator('.lesson-file-shell .sh-split').waitFor();
  await teacher.getByRole('button', { name: 'As a learner', exact: true }).click();
  await teacher.locator('.lesson-file-shell .task-frame').waitFor();
  await teacher.getByRole('button', { name: 'As a learner', exact: true }).click();
  await teacher.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'}))));
  await teacher.locator('.lesson-file-shell .task-frame .frame-inner').waitFor();
  const editorLayout = await teacher.evaluate(() => {
    const task = document.querySelector('.lesson-file-shell main.task-frame')?.getBoundingClientRect();
    const notes = document.querySelector('.lesson-file-shell .pn')?.getBoundingClientRect();
    const sidebar = document.querySelector('.lesson-file-shell .task-list')?.getBoundingClientRect();
    return { task: task && { left: task.left, right: task.right, bottom: task.bottom }, notes: notes && { left: notes.left, right: notes.right, top: notes.top }, sidebar: sidebar && { bottom: sidebar.bottom }, ownBar: !!document.querySelector('.lesson-file-shell .pn .notes-tools'), viewport: innerWidth };
  });
  assert.ok(editorLayout.task && editorLayout.notes && Math.abs(editorLayout.task.left - editorLayout.notes.left) <= 1 && Math.abs(editorLayout.task.right - editorLayout.notes.right) <= 1, `task and notes share the same edges: ${JSON.stringify(editorLayout)}`);
  assert.ok(editorLayout.notes.top - editorLayout.task.bottom >= 8 && editorLayout.notes.top - editorLayout.task.bottom <= 12, `notes sit directly below the task: ${JSON.stringify(editorLayout)}`);
  // One row of text tools for the lesson: it acts on the notes while the cursor is in them.
  assert.equal(editorLayout.ownBar, false, 'the notes have no second text bar');
  assert.equal(await teacher.locator('.dp.k-lesson > .suite-topbar input.dp-title').inputValue(), 'My standalone lesson');
  const notesEditor = teacher.locator('.lesson-file-shell .pn .ProseMirror');
  await notesEditor.fill('Private teaching reminder');
  const row = teacher.locator('.lesson-tools-row .toolbar.tb-field');
  await row.waitFor();
  await teacher.keyboard.press('Control+a');
  await row.getByRole('button', { name: 'Bold', exact: true }).click();
  await notesEditor.locator('strong').getByText('Private teaching reminder').waitFor();
  assert.equal(await row.getByRole('button', { name: 'Heading', exact: true }).isEnabled(), true, 'a heading can be made in the notes');
  assert.equal(await row.getByRole('button', { name: 'Grammar', exact: true }).isEnabled(), false, 'tools the notes cannot hold are greyed');
  await teacher.waitForFunction(() => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/standalone-file/taskNotes/task-1']?.text === 'Private teaching reminder');
  await teacher.reload();
  await teacher.locator('.lesson-file-shell .pn .ProseMirror').getByText('Private teaching reminder').waitFor();
  await teacher.setViewportSize({ width: 390, height: 844 });
  assert.equal(await teacher.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'standalone editor fits a phone without horizontal overflow');
  // A phone opens the lesson to be read, with its place among the tasks and a button to write it.
  await teacher.getByRole('button', { name: 'Edit', exact: true }).waitFor(); await teacher.locator('.lop-place').waitFor();
  assert.equal(await teacher.getByRole('button', { name: 'As a learner', exact: true }).count(), 0, 'no As a learner button on a phone');
  assert.equal(await teacher.locator('.frame-body .ProseMirror').count(), 0, 'a lesson opens on a phone to be read');
  assert.equal(await teacher.getByRole('button', { name: 'More', exact: true }).isVisible(), true, 'the Lesson menu stays available on a phone');
  if (screenshots) await teacher.screenshot({ path: `${screenshots}/live-lesson-file-mobile.png` });
  await teacher.setViewportSize({ width: 1280, height: 850 });
  if (screenshots) await teacher.screenshot({ path: `${screenshots}/live-lesson-file-entry.png` });
  await openLessonMenu(teacher, 'Teach');
  // Teaching the file opens the class lesson screen, with its code (test/session-class-ui.mjs has the whole journey).
  await teacher.getByRole('menuitem', { name: /^Teach live/ }).click();
  await teacher.waitForURL('**/class/*/lesson/**');
  await teacher.getByRole('tablist', { name: 'In this lesson' }).getByRole('tab', { name: /^Tools/ }).click();
  await teacher.getByRole('button', { name: /^Lesson code \d{6}/ }).waitFor();
  if (screenshots) await teacher.screenshot({ path: `${screenshots}/live-standalone-lesson-class-screen.png` });
  await teacher.goto(`${base}/doc/class-origin-file`);
  await teacher.locator('.lesson-file-shell .task-list').waitFor();
  await openLessonMenu(teacher, 'Teach');
  assert.equal(await teacher.getByRole('menuitem', { name: /^Teach live/ }).count(), 0);
  await teacher.keyboard.press('Escape');
  await teacher.goto(`${base}/doc/legacy-file`);
  await teacher.locator('.lesson-file-shell .task-list').waitFor();
  await openLessonMenu(teacher, 'Teach');
  assert.equal(await teacher.getByRole('menuitem', { name: /^Teach live/ }).count(), 0);
  await teacher.keyboard.press('Escape');
  await teacher.evaluate(async () => {
    const { db } = await import('/src/lib/firebase.ts');
    const { doc, updateDoc } = await import('/test/mock/firestore.ts');
    await updateDoc(doc(db, 'sharedDocs', 'standalone-file', 'tasks', 'task-1'), { content: { type: 'doc', content: [{ type: 'communicativeActivity', attrs: { id: 'cue-preview', kind: 'cue', instruction: 'Keep your card private.', settings: { mode: 'class' } }, content: [
      { type: 'activityItem', attrs: { activityItemId: 'card-a', title: 'PRIVATE_CARD_A' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Only A knows this.' }] }] },
      { type: 'activityItem', attrs: { activityItemId: 'card-b', title: 'PRIVATE_CARD_B' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Only B knows this.' }] }] },
    ] }] } });
  });
  await teacher.goto(`${base}/doc/standalone-file`);
  await teacher.locator('.lesson-file-shell .task-frame .frame-inner').waitFor();
  await openLessonMenu(teacher, 'Teach');
  // Games are played live too: the class lesson screen runs them, so there is no note about a limit.
  assert.equal(await teacher.getByRole('menuitem', { name: /^Teach live/ }).isDisabled(), false, 'a standalone lesson with communicative cards can go live');
  assert.equal(await teacher.locator('.lf-live-limit').count(), 0, 'no limit on live games');
  await teacher.keyboard.press('Escape');
  await teacher.getByRole('button', { name: 'As a learner', exact: true }).click();
  await teacher.locator('.lesson-file-shell .task-frame .ca-cue').waitFor();
  assert.equal(await teacher.locator('.lesson-file-shell .task-frame .ca-cue').count(), 1, 'learner preview shows only one assigned cue card');
  assert.equal(await teacher.locator('.lesson-file-shell .task-frame .ca-deal').count(), 0, 'learner preview has no teacher card-dealing controls');
  assert.equal(await teacher.getByRole('radiogroup', { name: 'Choose a screen to show' }).count(), 0, 'learner preview has no switch into the teacher or another learner view');
  if (screenshots) await teacher.screenshot({ path: `${screenshots}/standalone-cue-learner-preview.png` });
  console.log('PASS Resource Hub and personal Lesson file live entry, guest join, task, submit, end, history, and Class-origin gate (mock callable).');
} finally {
  await browser.close();
  if (vite) { try { process.kill(-vite.pid); } catch { vite.kill(); } }
}
