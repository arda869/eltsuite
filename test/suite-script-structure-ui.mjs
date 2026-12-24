// Real editor journey with Firebase stand-ins. Run: node test/suite-script-structure-ui.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const port = '5377', base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true, env: { ...process.env, ELT_TEST_CACHE_DIR: `/tmp/elt-suite-structure-${Date.now()}` } });
let browser, page;
try {
  for (let i = 0; i < 120; i++) {
    if (await fetch(base + '/test/document-tools-check.ts').then(r => r.text(), () => '').then(text => text.includes('@tiptap_core.js'))) break;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  page = await browser.newPage({ viewport: { width: 1460, height: 940 } });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/dev.html?seed&as=teacher');
  await page.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.mockdemo; }, null, { timeout: 180000 });
  await page.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 180000 });
  const scene = await page.evaluate(async () => {
    const demo = JSON.parse(localStorage.mockdemo);
    const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    const { addTask, taskRef, saveNotes } = await import('/src/lib/tasks.ts');
    const lessonId = 'suite-structure-journey';
    await setDoc(doc({}, 'classes', demo.classId, 'items', lessonId), { type: 'lesson', title: 'SuiteScript structure journey', order: 90, hidden: false, locked: false, updatedAt: serverTimestamp() });
    const content = text => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
    const plain = await addTask(demo.classId, lessonId, 0, 'task', { title: 'Lead in', instructions: '', content: content('Lead in original.') });
    const a = await addTask(demo.classId, lessonId, 1, 'task', { title: 'Partner exchange', instructions: '', content: content('Learner A original.') });
    const b = await addTask(demo.classId, lessonId, 2, 'task', { title: 'Partner exchange', instructions: '', content: content('Learner B original.') });
    await setDoc(taskRef(demo.classId, lessonId, a), { variants: [b], variant: 'A' }, { merge: true });
    await setDoc(taskRef(demo.classId, lessonId, b), { family: a, variant: 'B' }, { merge: true });
    await saveNotes(demo.classId, lessonId, a, 'Private A note');
    await saveNotes(demo.classId, lessonId, b, 'Private B note');
    return { classId: demo.classId, lessonId, plain, a, b };
  });
  await page.goto(`${base}/class/${scene.classId}/lesson/${scene.lessonId}?as=teacher`);
  await page.getByRole('button', { name: 'Partner exchange', exact: false }).first().click();
  // SuiteScript is in the lesson's Edit menu.
  await page.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await page.getByRole('menuitem', { name: 'SuiteScript', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit the lesson as SuiteScript', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit activity as SuiteScript' });
  await dialog.getByRole('textbox', { name: 'SuiteScript source' }).waitFor();
  await dialog.getByRole('button', { name: 'Versions', exact: true }).click();
  mkdirSync('outputs/suite-script', { recursive: true });
  await page.screenshot({ path: 'outputs/suite-script/structure-version-scope.png' });
  await dialog.locator('.sss-scope-menu .nsel button').click();
  await page.getByRole('option', { name: 'Learner B', exact: true }).click();

  const source = dialog.getByRole('textbox', { name: 'SuiteScript source' });
  await source.waitFor();
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="SuiteScript source"]')?.value.includes('Learner B original.'));
  const initial = await source.inputValue();
  assert.match(initial, /Learner B original\./);
  assert.doesNotMatch(initial, /Learner A original\./);
  assert.match(initial, /Private B note/);
  assert.doesNotMatch(initial, /Private A note/);
  assert.equal(await dialog.getByRole('button', { name: 'Close SuiteScript' }).count(), 1, 'the workbench has one close button');
  const spelling = dialog.getByRole('button', { name: 'Spelling' });
  assert.equal(await spelling.getAttribute('aria-pressed'), 'true');
  await spelling.click();
  assert.equal(await spelling.getAttribute('aria-pressed'), 'false');
  assert.equal(await source.getAttribute('spellcheck'), 'false');
  await spelling.click();
  assert.equal(await source.getAttribute('spellcheck'), 'true');
  await source.fill(initial.replace('Learner B original.', 'Temporary learner edit.'));
  await dialog.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await source.inputValue(), initial, 'Undo restores the previous source');
  await source.fill(initial.replace('Learner B original.', 'Keyboard undo edit.'));
  await source.press('Control+z');
  assert.equal(await source.inputValue(), initial, 'Ctrl+Z restores the previous source');
  assert.equal(await dialog.getByText('Updating as you type').count(), 0);
  assert.equal(await dialog.locator('.ss-source__preview').count(), 0, 'The workbench uses the whole width for source.');
  await page.screenshot({ path: 'outputs/suite-script/structure-editor-activity.png' });
  await source.fill(initial.replace('Learner B original.', 'Learner B autosaved.'));
  await dialog.locator('.ss-source__status button[data-state=saved]').waitFor();
  assert.match(await page.evaluate(scene => JSON.stringify(JSON.parse(localStorage.mockfs)[`classes/${scene.classId}/items/${scene.lessonId}/tasks/${scene.b}/private/body`]), scene), /Learner B autosaved\./);
  await source.fill(initial.replace('Learner B original.', 'Learner B revised.'));
  await dialog.locator('.ss-source__status button[data-state=saved]').waitFor();
  assert.match(await page.evaluate(scene => JSON.stringify(JSON.parse(localStorage.mockfs)[`classes/${scene.classId}/items/${scene.lessonId}/tasks/${scene.b}/private/body`]), scene), /Learner B revised\./);
  await dialog.locator('.ss-source__status button[data-state=saved]').waitFor();
  const working = await source.inputValue();
  await source.fill(working.slice(0, -1));
  const syntaxRecovery = dialog.getByRole('dialog', { name: 'SuiteScript needs a correction' });
  await syntaxRecovery.waitFor();
  // The board names this button “Fix with AI”; it shows its one credit before anything is sent.
  assert.equal(await syntaxRecovery.getByRole('button', { name: /^Fix with AI/ }).count(), 1);
  await syntaxRecovery.getByRole('button', { name: 'Restore last working version' }).click();
  assert.equal(await source.inputValue(), working);
  await dialog.getByRole('button', { name: 'Close SuiteScript' }).click();
  await dialog.waitFor({ state: 'hidden' });
  const persisted = await page.evaluate(async scene => {
    const { getDoc } = await import('/test/mock/firestore.ts');
    const { taskRef, notesRef } = await import('/src/lib/tasks.ts');
    const { bodyRef } = await import('/src/lib/groups.ts');
    const read = async id => ({ task: (await getDoc(taskRef(scene.classId, scene.lessonId, id))).data(), body: (await getDoc(bodyRef(scene.classId, scene.lessonId, id))).data(), notes: (await getDoc(notesRef(scene.classId, scene.lessonId, id))).data() });
    return { a: await read(scene.a), b: await read(scene.b), plain: await read(scene.plain) };
  }, scene);
  assert.match(JSON.stringify(persisted.b.body), /Learner B revised\./);
  assert.doesNotMatch(JSON.stringify(persisted.b.task), /Learner B revised\./, 'restricted B content must stay out of its public task row');
  assert.match(JSON.stringify(persisted.a.body ?? persisted.a.task), /Learner A original\./);
  assert.match(JSON.stringify(persisted.plain.task), /Lead in original\./);
  assert.match(JSON.stringify(persisted.a.notes), /Private A note/);
  assert.match(JSON.stringify(persisted.b.notes), /Private B note/);
  await page.locator('.task-list').first().waitFor().then(()=>page.evaluate(()=>(localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'})))));
  await page.getByRole('button', { name: 'Lead in', exact: false }).first().click();
  // The SuiteScript button opens the whole lesson; a single task opens from its editor’s menu.
  await page.locator('.task-editor .ProseMirror').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit whole task as SuiteScript' }).click();
  const inlineTask = page.getByRole('region', { name: 'Edit task as SuiteScript' });
  const inlineSource = inlineTask.getByRole('textbox', { name: 'SuiteScript source' });
  await inlineSource.waitFor();
  assert.match(await inlineSource.inputValue(), /@task\(\n  title:/, 'Task settings open as readable multiline SuiteScript.');
  await inlineTask.getByRole('button', { name: 'Collapse line 2' }).click();
  assert.match(await inlineSource.inputValue(), /lines folded/);
  await inlineTask.getByRole('button', { name: 'Expand line 2' }).click();
  assert.equal(await page.locator('.sh-right .frame-head').count(), 0, 'Whole-task code replaces title, instructions and rich-text controls.');
  assert.equal(await inlineTask.locator('.ss-source__preview').count(), 0);
  await inlineSource.fill((await inlineSource.inputValue()).replace('Lead in original.', 'Worksheet updates live.'));
  await page.waitForFunction(id => [...document.querySelectorAll(`.sh-block[data-b="${id}"] .sh-hit > div`)].some(el => el.shadowRoot?.textContent?.includes('Worksheet updates live.')), scene.plain);
  await page.screenshot({ path: 'outputs/suite-script/whole-task-paper-inline.png' });
  await inlineTask.getByRole('button', { name: 'Close SuiteScript' }).click();
  await inlineTask.waitFor({ state: 'hidden' });
  const unchanged = await page.evaluate(async scene => { const { getDoc } = await import('/test/mock/firestore.ts'); const { taskRef } = await import('/src/lib/tasks.ts'); return (await getDoc(taskRef(scene.classId, scene.lessonId, scene.plain))).data(); }, scene);
  assert.match(JSON.stringify(unchanged), /Worksheet updates live/, 'Closing SuiteScript flushes the latest valid source.');
  // The SuiteScript button opens the whole lesson; a single task opens from its editor’s menu.
  await page.locator('.task-editor .ProseMirror').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit whole task as SuiteScript' }).click();
  const audienceEditor = page.getByRole('region', { name: 'Edit task as SuiteScript' });
  const audienceSource = audienceEditor.getByRole('textbox', { name: 'SuiteScript source' });
  await audienceSource.waitFor();
  assert.match(await audienceSource.inputValue(), /audience: \{"mode":"all"\}/);
  await audienceSource.fill((await audienceSource.inputValue()).replace('audience: {"mode":"all"}', 'audience: {"mode":"learners","learnerIds":[]}'));
  await audienceEditor.getByRole('button', { name: 'Close SuiteScript' }).click();
  await audienceEditor.waitFor({ state: 'hidden' });
  const savedAudience = await page.evaluate(async scene => { const { getDoc } = await import('/test/mock/firestore.ts'); const { taskRef } = await import('/src/lib/tasks.ts'); return (await getDoc(taskRef(scene.classId, scene.lessonId, scene.plain))).get('audience'); }, scene);
  assert.deepEqual(savedAudience, { mode: 'learners', learnerIds: [] }, 'Whole-task SuiteScript saves who sees this on the main task.');
  await page.evaluate(async scene => {
    const { saveTask } = await import('/src/lib/tasks.ts');
    const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
    await saveTask(scene.classId, scene.lessonId, scene.b, { content: { type: 'doc', content: [communicativeFixture('cue')] }, restricted: true });
  }, scene);
  await page.goto(`${base}/class/${scene.classId}/lesson/${scene.lessonId}?task=${scene.b}&as=teacher`);
  const bField = page.locator('.task-editor .ProseMirror').first();
  await bField.waitFor();
  await bField.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit this text as SuiteScript', exact: true }).click();
  await page.getByRole('textbox', { name: 'SuiteScript source' }).waitFor();
  assert.equal(await page.locator('.ss-source__preview').count(), 0, 'The field editor uses the whole code area; the lesson preview belongs outside it.');
  await page.getByRole('button', { name: 'Return to rich text editor' }).click();
  await page.evaluate(async scene => {
    const { addTask } = await import('/src/lib/tasks.ts');
    const { communicativeFixture } = await import('/test/communicative-fixtures.ts');
    return addTask(scene.classId, scene.lessonId, 3, 'task', { title: 'Private cue cards', instructions: '', content: { type: 'doc', content: [communicativeFixture('cue')] } });
  }, scene);
  await page.reload();
  await page.getByRole('button', { name: 'Private cue cards', exact: false }).first().click();
  // The SuiteScript button opens the whole lesson; a single task opens from its editor’s menu.
  await page.locator('.task-editor .ProseMirror').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit whole task as SuiteScript' }).click();
  const cueDialog = page.getByRole('region', { name: 'Edit task as SuiteScript' });
  await cueDialog.getByRole('textbox', { name: 'SuiteScript source' }).waitFor();
  assert.equal(await cueDialog.locator('.ss-source__preview').count(), 0, 'Whole-task source has no duplicate internal preview.');
  await cueDialog.getByRole('button', { name: 'Close SuiteScript' }).click();
  await page.getByRole('button', { name: 'Lead in', exact: false }).first().click();
  // The SuiteScript button opens the whole lesson; a single task opens from its editor’s menu.
  await page.locator('.task-editor .ProseMirror').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit whole task as SuiteScript' }).click();
  const staleDialog = page.getByRole('region', { name: 'Edit task as SuiteScript' });
  const staleSource = staleDialog.getByRole('textbox', { name: 'SuiteScript source' });
  await staleSource.waitFor();
  await page.evaluate(async scene => { const { saveNotes } = await import('/src/lib/tasks.ts'); await saveNotes(scene.classId, scene.lessonId, scene.plain, 'Edited in another window.'); }, scene);
  await staleSource.fill((await staleSource.inputValue()).replace('Worksheet updates live.', 'Should not overwrite.'));
  await staleDialog.getByRole('button', { name: 'Close SuiteScript' }).click();
  const recovery = staleDialog.getByRole('dialog', { name: 'SuiteScript needs a correction' });
  await recovery.getByText(/changed while SuiteScript was open/).waitFor();
  await recovery.getByRole('button', { name: 'Close SuiteScript' }).click();
  // The Resource Hub header fits for a super admin.
  await page.evaluate(() => { const auth = JSON.parse(localStorage.mockauth); auth.teacher1.email = 'ardanurioglu@gmail.com'; localStorage.setItem('mockauth', JSON.stringify(auth)); });
  await page.goto(base + '/dev.html?as=teacher');
  await page.waitForFunction(() => !!localStorage.getItem('mockdemo'));
  await page.goto(`${base}/resource-hub`);
  const hubHeader = await page.locator('.rh-app-shell > .suite-topbar').evaluate(element => {
    const header = element.getBoundingClientRect();
    const avatar = element.querySelector('.avatar')?.getBoundingClientRect();
    return { headerLeft: header.left, headerRight: header.right, avatarRight: avatar?.right ?? 0, viewport: innerWidth };
  });
  assert.ok(hubHeader.headerLeft >= -1 && hubHeader.headerRight <= hubHeader.viewport + 1, 'Resource Hub header fits the viewport: ' + JSON.stringify(hubHeader));
  assert.ok(hubHeader.avatarRight > 0 && hubHeader.avatarRight <= hubHeader.viewport - 4, `Resource Hub profile picture is not clipped: ${JSON.stringify(hubHeader)}`);
  await page.screenshot({ path: 'outputs/suite-script/resource-hub-header.png' });
  assert.deepEqual(errors, []);
  console.log('PASS Class whole-activity SuiteScript selected Learner B, changed only B, retained A and private notes; the Resource Hub header fits; screenshots captured. Browser with mocked Firebase.');
} catch (error) {
  if (page) { mkdirSync('outputs/suite-script', { recursive: true }); await page.screenshot({ path: 'outputs/suite-script/structure-editor-failure.png' }); }
  throw error;
} finally {
  await browser?.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
