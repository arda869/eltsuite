// SuiteScript editor, Fix with AI, pop-out sizes and “Use your own AI”, with Firebase stand-ins.
// Run: node test/suitescript-popouts-ui.mjs   (SHOTS_DIR=… also saves screenshots at 2x)
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const port = '5379', base = `http://127.0.0.1:${port}`;
const shots = process.env.SHOTS_DIR || '';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1', '--strictPort'], { stdio: 'ignore', detached: true, env: { ...process.env, ELT_TEST_CACHE_DIR: `/tmp/elt-suite-popouts-${Date.now()}` } });
let browser;
const shot = async (target, name) => { if (shots) await target.screenshot({ path: `${shots}/${name}.png` }); };
const sourceOf = page => page.evaluate(() => document.querySelector('textarea[aria-label="SuiteScript source"]')?.value ?? '');
try {
  for (let i = 0; i < 120; i++) {
    if (await fetch(base + '/test/document-tools-check.ts').then(r => r.text(), () => '').then(text => text.includes('@tiptap_core.js'))) break;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (shots) mkdirSync(shots, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: shots ? 2 : 1 });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/dev.html?seed&as=teacher');
  await page.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.mockdemo; }, null, { timeout: 180000 });
  await page.waitForFunction(() => { try { return !!JSON.parse(localStorage.getItem('mockdemo') || 'null')?.classId; } catch { return false; } }, null, { timeout: 180000 });
  const scene = await page.evaluate(async () => {
    const demo = JSON.parse(localStorage.mockdemo);
    const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
    const { addTask } = await import('/src/lib/tasks.ts');
    const lessonId = 'suitescript-popouts';
    await setDoc(doc({}, 'classes', demo.classId, 'items', lessonId), { type: 'lesson', title: 'At the hotel', order: 91, hidden: false, locked: false, updatedAt: serverTimestamp() });
    const para = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });
    const lines = ['The air conditioning is too loud. Ask for another room.', 'The shower is cold. Call reception.', 'The wifi doesn’t work. Ask for the password.', 'You need a taxi at seven. Book one.', 'You lost your key card. Ask for a new one.', 'Breakfast finishes at ten. Ask what time it starts.'];
    await addTask(demo.classId, lessonId, 0, 'task', { title: 'Check in', instructions: 'Read and answer.', content: { type: 'doc', content: [para('Say your name and how many nights you’re staying.')] } });
    const room = await addTask(demo.classId, lessonId, 1, 'task', { title: 'Room problems', instructions: 'Work in pairs. Take turns.', content: { type: 'doc', content: lines.map(para) } });
    return { classId: demo.classId, lessonId, room };
  });
  const taskText = () => page.evaluate(async ({ classId, lessonId, room }) => {
    const { getDoc } = await import('/test/mock/firestore.ts');
    const { taskRef } = await import('/src/lib/tasks.ts');
    return JSON.stringify((await getDoc(taskRef(classId, lessonId, room))).data()?.content ?? {});
  }, scene);
  await page.goto(`${base}/class/${scene.classId}/lesson/${scene.lessonId}?as=teacher`);
  await page.getByRole('button', { name: 'Room problems', exact: false }).first().click();

  // 4.27: the window covers the page; only Pop out and Close at the top right; Find, folding, minimap, problems.
  // The SuiteScript button opens the whole lesson; a single task opens from its editor’s menu.
  { const edit = page.getByRole('button', { name: 'Edit task' }); if (await edit.isVisible().catch(() => false)) await edit.click(); }
  await page.locator('.task-editor .ProseMirror').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit whole task as SuiteScript' }).click();
  const editor = page.getByRole('region', { name: 'Edit task as SuiteScript' });
  const source = editor.getByRole('textbox', { name: 'SuiteScript source' });
  await source.waitFor();
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="SuiteScript source"]')?.value.includes('air conditioning'));
  const covered = await page.evaluate(() => {
    const top = document.elementFromPoint(720, 6), bottom = document.elementFromPoint(720, 894);
    return !!top?.closest('.ss-dock') && !!bottom?.closest('.ss-dock') && !document.querySelector('.ss-dock .site-header, .ss-dock footer.site-footer');
  });
  assert.ok(covered, 'the SuiteScript window covers the site header and footer');
  for (const name of ['Pop out SuiteScript', 'Close SuiteScript']) assert.equal(await editor.getByRole('button', { name }).count(), 1, name);
  // One height in the toolbar row: 30 px, the small size, icons in 30 px squares.
  const bar = await editor.locator('.ss-source__toolbar').first().evaluate(row => [...row.querySelectorAll('button')].filter(b => b.offsetParent).map(b => ({ name: b.getAttribute('aria-label') || b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width), icon: !b.textContent.trim() })));
  for (const control of bar) { assert.equal(control.h, 30, `${control.name} is 30 px high`); if (control.icon) assert.equal(control.w, 30, `${control.name} is square`); }
  assert.equal(await editor.locator('.ss-minimap').count(), 1, 'the minimap is shown');
  assert.ok(await editor.getByRole('button', { name: /^Collapse line \d+$/ }).count() > 0, 'commands fold');
  await source.click();
  await page.keyboard.press('Control+f');
  const find = editor.getByRole('search', { name: 'Find and replace in SuiteScript' });
  await find.getByRole('searchbox', { name: 'Find' }).fill('room');
  await find.getByText(/^1 of \d+$/).waitFor();
  await shot(page, '4.27-find');
  await page.keyboard.press('Escape');
  await find.waitFor({ state: 'detached' });
  // Code completion: @ offers commands.
  const original = await sourceOf(page);
  await source.evaluate(node => { node.focus(); node.setSelectionRange(node.value.length, node.value.length); });
  await page.keyboard.type('\n@que');
  await editor.getByRole('listbox', { name: /SuiteScript commands|Question types/ }).waitFor();
  await page.keyboard.press('Escape');
  await source.fill(original);
  await page.waitForFunction(() => !document.querySelector('textarea[aria-label="SuiteScript source"]')?.value.includes('@que'));
  await shot(page, '4.27-editor');

  // 4.28: a mistake, the Problems panel, Fix with AI with its credit, side by side, nothing changes until “Use the fix”.
  const before = await sourceOf(page);
  const broken = before.replace('  hidden: false,', '  hidden: no,');
  assert.notEqual(broken, before, 'the task header was found');
  const saved = await taskText();
  await source.fill(broken);
  const status = editor.getByRole('button', { name: /^1 problem$/ });
  await status.waitFor();
  await status.click();
  const problems = editor.getByRole('region', { name: 'Problems' });
  await problems.waitFor();
  await problems.getByText(/isn’t a value SuiteScript knows/).waitFor();
  await shot(page, '4.27-problems');
  // Closing with a problem never drops the edit: the correction window names the line in plain words.
  await editor.getByRole('button', { name: 'Close SuiteScript' }).click();
  const correction = page.getByRole('dialog', { name: 'SuiteScript needs a correction' });
  await correction.getByText(/isn’t a value SuiteScript knows/).waitFor();
  await correction.getByText('Your text is still here. Nothing has been deleted.', { exact: false }).waitFor();
  assert.match(await correction.getByRole('button', { name: /^Fix with AI/ }).innerText(), /1/);
  await shot(page, '4.28-error-window');
  await correction.getByRole('button', { name: 'Keep editing' }).click();
  await correction.waitFor({ state: 'detached' });
  const fixButton = problems.getByRole('button', { name: /^Fix with AI/ });
  assert.match(await fixButton.innerText(), /1/, 'the credit shows before the fix is asked for');
  await fixButton.click();
  let review = page.getByRole('dialog', { name: 'Review the suggested fix' });
  await review.getByRole('button', { name: 'Use the fix' }).waitFor();
  const request = await page.evaluate(() => JSON.parse(localStorage.getItem('suiteRepair.request') || '{}'));
  const sent = request.excerpts.map(part => part.text).join('\n');
  assert.doesNotMatch(sent, /SuiteScript v1/, 'the header line is not sent');
  assert.match(sent, /hidden: no/);
  assert.doesNotMatch(sent, /Breakfast finishes/, 'lines far from the problem are not sent');
  assert.ok(await review.locator('table.ss-diff').count() > 0, 'the change shows side by side');
  assert.equal(await review.getByRole('columnheader', { name: 'With the fix' }).count(), 1);
  await shot(page, '4.28-review');
  await review.getByRole('button', { name: 'Dismiss' }).click();
  assert.equal(await sourceOf(page), broken, 'Dismiss leaves the text as it was');
  assert.equal(await taskText(), saved, 'the lesson did not change while the script had a problem');
  await problems.getByRole('button', { name: /^Fix with AI/ }).click();
  review = page.getByRole('dialog', { name: 'Review the suggested fix' });
  await review.getByRole('button', { name: 'Use the fix' }).click();
  await page.waitForFunction(() => /hidden: false,/.test(document.querySelector('textarea[aria-label="SuiteScript source"]')?.value ?? ''));
  await editor.locator('.ss-source__status button[data-state=saved]').waitFor();

  // 4.29: SuiteScript pops out in three sizes, and docks back.
  const [popup] = await Promise.all([context.waitForEvent('page'), editor.getByRole('button', { name: 'Pop out SuiteScript' }).click()]);
  const sizes = popup.getByRole('radiogroup', { name: 'Window size' });
  await sizes.waitFor();
  assert.equal(await sizes.getByRole('radio', { name: 'Wide' }).getAttribute('aria-checked'), 'true', 'SuiteScript starts wide');
  await popup.setViewportSize({ width: 1040, height: 760 });
  await popup.waitForFunction(() => document.body.dataset.size === 'wide');
  await shot(popup, '4.29-suitescript-wide');
  await sizes.getByRole('radio', { name: 'Compact' }).click();
  assert.equal(await sizes.getByRole('radio', { name: 'Compact' }).getAttribute('aria-checked'), 'true');
  // The layout follows the choice at once, even where the browser keeps the window’s size.
  await popup.waitForFunction(() => document.body.dataset.size === 'compact');
  assert.equal(await page.evaluate(() => localStorage.getItem('elt.popoutSize.suitescript')), 'compact', 'the size is remembered');
  await popup.setViewportSize({ width: 400, height: 112 });
  await popup.waitForFunction(() => document.body.dataset.size === 'compact');
  await popup.getByRole('region', { name: 'SuiteScript, compact' }).waitFor();
  assert.equal(await popup.getByRole('textbox', { name: 'SuiteScript source' }).isVisible(), false, 'compact shows only the bar');
  await shot(popup, '4.29-suitescript-compact');
  await popup.getByRole('radio', { name: 'Standard' }).first().click();
  await popup.setViewportSize({ width: 640, height: 720 });
  await popup.waitForFunction(() => document.body.dataset.size === 'standard');
  await shot(popup, '4.29-suitescript-standard');
  await page.getByText('SuiteScript is open in its own window.').waitFor();
  await popup.getByRole('button', { name: 'Dock SuiteScript' }).first().click();
  await editor.getByRole('button', { name: 'Pop out SuiteScript' }).waitFor();
  await page.evaluate(() => localStorage.setItem('elt.popoutSize.suitescript', 'wide'));
  await editor.getByRole('button', { name: 'Close SuiteScript' }).click();
  await editor.waitFor({ state: 'detached' });

  // 4.30: Use your own AI. Copy the request, the guide and the task; open a chat; bring the answer back.
  await page.locator('summary[aria-label="Actions"]').first().click();
  await page.getByRole('button', { name: 'Use your own AI…' }).click();
  const own = page.getByRole('dialog', { name: 'Use your own AI' });
  await own.waitFor();
  assert.equal(await own.getByRole('radio', { name: /This task/ }).isChecked(), true, 'this task is the default');
  // Keyboard: Tab stays inside the window.
  await own.getByRole('textbox', { name: 'Say what you want' }).focus();
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press(i % 6 === 5 ? 'Shift+Tab' : 'Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]')?.getAttribute('aria-labelledby') ? 'inside' : document.activeElement?.outerHTML.slice(0, 120)), 'inside', 'focus stays in Use your own AI');
  }
  await own.getByRole('textbox', { name: 'Say what you want' }).fill('Add two more problems. B1 adults, 20 minutes.');
  const copyButton = own.getByRole('button', { name: 'Copy for your AI' });
  await copyButton.click();
  await own.getByRole('button', { name: 'Copied' }).waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const at = [copied.indexOf('Add two more problems'), copied.indexOf('ELT Suite is a toolkit'), copied.indexOf('The air conditioning is too loud')];
  assert.ok(at[0] === copied.indexOf('MY REQUEST') + 'MY REQUEST\n'.length && at[1] > at[0] && at[2] > at[1], 'request, guide, then the task');
  const chat = own.getByRole('link', { name: 'ChatGPT' });
  assert.equal(await chat.getAttribute('target'), '_blank');
  assert.equal(await chat.getAttribute('rel'), 'noopener noreferrer');
  for (const name of ['Claude', 'Gemini', 'Copilot']) assert.equal(await own.getByRole('link', { name }).count(), 1, name);
  await own.getByText('Don’t paste learners’ names or answers into an AI chat.').waitFor();
  await shot(page, '4.30-own-ai');
  // Two parts: the guide first, then the request and the task.
  await own.getByRole('button', { name: 'Copy in two parts' }).click();
  const first = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(first.startsWith('ELT Suite is a toolkit') && !first.includes('Add two more problems') && !first.includes('air conditioning'));
  await own.getByRole('button', { name: 'Copy part 2' }).click();
  await page.waitForFunction(async () => (await navigator.clipboard.readText()).startsWith('MY REQUEST'));
  // Questions, then no script, then an answer that can be used.
  const answer = own.getByRole('textbox', { name: 'Paste the AI’s whole answer here' });
  await answer.fill('Before I start:\nHow long is the lesson?');
  await own.getByText('Your AI asked some questions', { exact: true }).waitFor();
  await answer.fill('I made it harder for you.');
  await own.getByText(/We couldn’t find SuiteScript in this answer/).waitFor();
  await own.getByRole('button', { name: 'Copy this request' }).click();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /^Return the whole task as SuiteScript in one code block/);
  await shot(page, '4.30-not-found');
  const reply = copied.slice(copied.lastIndexOf('SuiteScript v1\n@task(')).replace('Breakfast finishes at ten. Ask what time it starts.', 'Breakfast finishes at ten. Ask what time it starts.\nThe lift is broken. Ask where the stairs are.');
  assert.match(reply, /^SuiteScript v1\n@task\(/);
  await answer.fill(`Here’s the task with one more problem.\n\n\`\`\`suitescript\n${reply}\n\`\`\`\n\nWould you like an easier version?`);
  await own.getByText('Found SuiteScript for one task: “Room problems”.').waitFor();
  await shot(page, '4.30-found');
  const unchanged = await taskText();
  await own.getByRole('button', { name: 'Review in SuiteScript' }).click();
  const answerReview = page.getByRole('dialog', { name: 'Review your AI’s answer' });
  await answerReview.getByRole('button', { name: 'Use the answer' }).waitFor();
  await answerReview.getByText('The lift is broken. Ask where the stairs are.').waitFor();
  await shot(page, '4.30-review');
  assert.equal(await taskText(), unchanged, 'nothing changes until the answer is used');
  await answerReview.getByRole('button', { name: 'Use the answer' }).click();
  await page.waitForFunction(async ({ classId, lessonId, room }) => {
    const { getDoc } = await import('/test/mock/firestore.ts');
    const { taskRef } = await import('/src/lib/tasks.ts');
    return JSON.stringify((await getDoc(taskRef(classId, lessonId, room))).data()?.content ?? {}).includes('The lift is broken');
  }, scene, { timeout: 20000 });
  await page.getByRole('region', { name: 'Edit task as SuiteScript' }).getByRole('button', { name: 'Close SuiteScript' }).click();

  // The right-click menu offers the same window, after the SuiteScript rows, which sit together under More.
  const edit = page.getByRole('button', { name: 'Edit task' });
  if (await edit.isVisible().catch(() => false)) await edit.click();
  const body = page.locator('.task-editor .ProseMirror').first();
  await body.click({ button: 'right' });
  const menu = page.getByRole('menu');
  await menu.getByRole('menuitem', { name: /Use your own AI…/ }).waitFor();
  const items = await menu.getByRole('menuitem').allInnerTexts();
  const copyAt = items.findIndex(item => item.startsWith('More')), ownAt = items.findIndex(item => item.startsWith('Use your own AI…'));
  assert.ok(copyAt >= 0 && ownAt === copyAt + 1, 'Use your own AI… comes after More');
  assert.equal(items.some(item => item.includes('Copy SuiteScript AI instructions')), false);
  await menu.getByRole('menuitem', { name: /^Use your own AI…/ }).click();
  await page.getByRole('dialog', { name: 'Use your own AI' }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Use your own AI' }).waitFor({ state: 'detached' });

  // Phone width: the window fills the screen and its choices stack.
  await page.locator('summary[aria-label="Actions"]').first().click();
  await page.getByRole('button', { name: 'Use your own AI…' }).click();
  const phoneWindow = page.getByRole('dialog', { name: 'Use your own AI' });
  await phoneWindow.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const box = await phoneWindow.boundingBox();
  assert.ok(box && box.x >= 0 && box.width <= 390, 'the window fits a phone');
  await shot(page, '4.30-own-ai-phone');
  await page.setViewportSize({ width: 1440, height: 900 });
  await phoneWindow.getByRole('button', { name: 'Close' }).click();
  await phoneWindow.waitFor({ state: 'detached' });

  // 4.29: live answers pop out in three sizes; the compact one keeps only the count.
  await page.setViewportSize({ width: 1440, height: 900 });
  const live = await page.evaluate(async () => (await import('/test/landing-seed.ts')).seedLanding());
  await page.goto(`${base}/class/${live.classId}/lesson/${live.itemId}?as=teacher`);
  await page.locator('.mode-btn').click();
  await page.getByRole('menuitemradio', { name: /Teaching/ }).click();
  await page.evaluate(async data => {
    const { setLive } = await import('/src/lib/live.ts');
    await setLive(data.classId, { teaching: true, itemId: data.itemId, taskId: data.firstTask });
  }, live);
  const [win] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: 'Open in a separate window' }).click()]);
  const liveSizes = win.getByRole('radiogroup', { name: 'Window size' });
  await liveSizes.waitFor();
  for (const name of ['Compact', 'Standard', 'Wide']) assert.equal(await liveSizes.getByRole('radio', { name }).count(), 1, name);
  await liveSizes.getByRole('radio', { name: 'Wide' }).click();
  await win.setViewportSize({ width: 980, height: 680 });
  await win.waitForFunction(() => document.body.dataset.size === 'wide');
  await shot(win, '4.29-live-wide');
  await liveSizes.getByRole('radio', { name: 'Compact' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('elt.popoutSize.live')), 'compact');
  await win.setViewportSize({ width: 380, height: 150 });
  await win.waitForFunction(() => document.body.dataset.size === 'compact');
  await win.locator('.lp-status').waitFor();
  await shot(win, '4.29-live-compact');
  await liveSizes.getByRole('radio', { name: 'Standard' }).click();
  await win.setViewportSize({ width: 480, height: 720 });
  await win.waitForFunction(() => document.body.dataset.size === 'standard');
  await shot(win, '4.29-live-standard');
  await page.evaluate(() => localStorage.removeItem('elt.popoutSize.live'));
  await win.getByRole('button', { name: 'Dock live answers' }).click();
  await page.getByRole('button', { name: 'Open in a separate window' }).waitFor();
  // Presenting is what learners see: live answers leave the page, and the toolbar opens them in their own window.
  await page.locator('.live-panel').first().waitFor();
  // The class's tools are in the pane; in full screen they open from one button over the task.
  const teachTools = page.getByRole('group', { name: 'Teaching tools' });
  await page.locator('.live-panel').getByRole('tab', { name: 'Tools', exact: true }).click();
  await page.getByRole('button', { name: 'Full screen (F)', exact: true }).click();
  await page.locator('.lesson-layout.fullscreen').waitFor();
  await teachTools.getByRole('button', { name: 'Class tools', exact: true }).click();
  await teachTools.getByRole('button', { name: /^More/ }).click();
  const presentItem = teachTools.getByRole('button', { name: 'Live answers in their own window' });
  await presentItem.waitFor();
  assert.equal(await page.locator('.live-panel, .lp-status').count(), 0, 'no live answers on the presented screen');
  await shot(page, '4.29-present');
  const [presentWin] = await Promise.all([context.waitForEvent('page'), presentItem.click()]);
  await presentWin.locator('.lp-status').waitFor();
  await presentWin.getByRole('button', { name: 'Dock live answers' }).click();
  // The whole task on paper: the window covers the page, so the task as it prints shows beside the code and follows it.
  await page.goto(`${base}/class/${scene.classId}/lesson/${scene.lessonId}?task=${scene.room}&as=teacher`);
  await page.locator('.task-list').first().waitFor().then(()=>page.evaluate(()=>(localStorage.setItem('ll.sheetView','1'),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'paper'})))));
  await page.getByRole('button', { name: 'Room problems', exact: false }).first().click();
  // The SuiteScript button opens the whole lesson; a single task opens from its editor’s menu.
  { const edit = page.getByRole('button', { name: 'Edit task' }); if (await edit.isVisible().catch(() => false)) await edit.click(); }
  await page.locator('.task-editor .ProseMirror').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Edit whole task as SuiteScript' }).click();
  const paperEditor = page.getByRole('region', { name: 'Edit task as SuiteScript' });
  const paperSource = paperEditor.getByRole('textbox', { name: 'SuiteScript source' });
  await paperSource.waitFor();
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="SuiteScript source"]')?.value.includes('The shower is cold.'));
  await paperEditor.getByRole('complementary', { name: 'Paper preview' }).waitFor();
  await paperSource.fill((await paperSource.inputValue()).replace('The shower is cold.', 'The shower is freezing.'));
  await page.waitForFunction(() => [...document.querySelectorAll('.sss-preview .sh-task-preview__paper > div')].some(el => el.shadowRoot?.textContent?.includes('The shower is freezing.')));
  await shot(page, '4.27-paper-preview');
  await paperEditor.getByRole('button', { name: 'Paper preview' }).click();
  assert.equal(await paperEditor.getByRole('complementary', { name: 'Paper preview' }).count(), 0, 'the preview can be hidden');
  await paperEditor.getByRole('button', { name: 'Paper preview' }).click();
  await paperEditor.getByRole('button', { name: 'Close SuiteScript' }).click();
  await paperEditor.waitFor({ state: 'detached' });

  // “Nothing (for a new task)”: the review adds an empty task; if the answer isn’t used, the empty task goes again.
  const taskCount = () => page.evaluate(async ({ classId, lessonId }) => { const { getDocs, collection } = await import('/test/mock/firestore.ts'); return (await getDocs(collection({}, 'classes', classId, 'items', lessonId, 'tasks'))).size; }, scene);
  const tasksBefore = await taskCount();
  await page.locator('summary[aria-label="Actions"]').first().click();
  await page.getByRole('button', { name: 'Use your own AI…' }).click();
  const fresh = page.getByRole('dialog', { name: 'Use your own AI' });
  await fresh.getByRole('radio', { name: /Nothing/ }).check();
  await fresh.getByRole('textbox', { name: 'Paste the AI’s whole answer here' }).fill('```\nSuiteScript v1\n@task(\n  title: "Lost luggage",\n  kind: "task"\n)\n@content()\nYour bag isn’t here. Ask for help.\n@endtask()\n```');
  await fresh.getByRole('button', { name: 'Review in SuiteScript' }).click();
  const freshReview = page.getByRole('dialog', { name: 'Review your AI’s answer' });
  await freshReview.waitFor();
  assert.equal(await taskCount(), tasksBefore + 1, 'an empty task waits for the answer');
  await freshReview.getByRole('button', { name: 'Dismiss' }).click();
  await page.getByRole('region', { name: 'Edit task as SuiteScript' }).getByRole('button', { name: 'Close SuiteScript' }).click();
  await page.waitForFunction(async ({ scene, count }) => { const { getDocs, collection } = await import('/test/mock/firestore.ts'); return (await getDocs(collection({}, 'classes', scene.classId, 'items', scene.lessonId, 'tasks'))).size === count; }, { scene, count: tasksBefore });

  assert.deepEqual(errors, []);
  console.log('PASS SuiteScript window: dock, Find, completion, minimap, problems, Fix with AI side by side, pop-out sizes, and Use your own AI from Actions and the right-click menu. Browser with mocked Firebase.');
} finally {
  await browser?.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { server.kill('SIGTERM'); }
}
