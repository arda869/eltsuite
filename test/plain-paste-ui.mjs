// Pasting a task as plain text, in the real lesson editor with Firebase stand-ins: into a task, one Undo, something
// in brackets we don't know, whole tasks in the task list and in an empty task, copying it back, and Copy for your AI.
//   node test/plain-paste-ui.mjs              starts its own app, or uses the one at STYLE_BASE
//   SHOTS=dir node test/plain-paste-ui.mjs    also takes pictures
import { demoReady } from './demo-ready.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { app } from './plain-app.mjs';

const { base, stop } = await app(5385), shots = process.env.SHOTS ?? '';
if (shots) mkdirSync(shots, { recursive: true });
const TITLE = 'Booking a hotel room';
const TASK = `# ${TITLE}
Complete the conversation. Then answer the questions.

**Guest:** I’d like to {gap: book / reserve} a room for two nights.
**Receptionist:** Certainly. That’s room {choose: 14 / 40 / 44; correct: 40}.
The guest wants two nights. {true or false: true}

{match:
key = It opens your door.
lift = It takes you up and down.
}`;
let browser, page;
try {
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 2 }), errors = [];
  page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (e) => errors.push(e.message));
  await demoReady(page, `${base}/dev.html?seed&as=teacher`);
  const scene = await page.evaluate(async () => {
    const { classId } = JSON.parse(localStorage.mockdemo), itemId = 'plain-paste';
    const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    await setDoc(doc({}, 'classes', classId, 'items', itemId), { type: 'lesson', title: 'Hotels', order: 90, hidden: false, locked: false, updatedAt: serverTimestamp() });
    const words = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }] });
    const first = await addTask(classId, itemId, 0, 'task', { title: 'Before you read', content: words('Look at the hotel.') });
    await addTask(classId, itemId, 1, 'task', { title: 'New task', content: words('') });
    return { classId, itemId, first };
  });
  await page.addInitScript(() => { navigator.clipboard.writeText = async (text) => { window.__copied = text; }; });
  await page.goto(`${base}/class/${scene.classId}/lesson/${scene.itemId}`);
  const rows = page.locator('.task-list .task-row'), field = page.locator('.task-editor .ProseMirror').first(), note = page.getByRole('region', { name: 'Notes about what you pasted' });
  const titles = () => rows.evaluateAll((all) => all.map((r) => r.textContent));
  const paste = (at, text, html = '') => at.evaluate((el, [t, h]) => {
    const data = new DataTransfer(); data.setData('text/plain', t); if (h) data.setData('text/html', h);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, [text, html]);
  const kinds = () => field.evaluate((el) => { const out = []; el.editor.state.doc.descendants((n) => { if (n.type.name !== 'text' && n.type.name !== 'paragraph') out.push(n.type.name); }); return out; });
  const open = async (name) => { await rows.filter({ hasText: name }).first().locator('button').first().click(); await page.waitForFunction((n) => document.querySelector('.task-title')?.value === n, name); const edit = page.getByRole('button', { name: 'Edit task', exact: true }); await field.or(edit).filter({ visible: true }).first().waitFor(); if (await edit.isVisible()) await edit.click(); await field.waitFor(); };
  const saved = () => page.evaluate(({ classId, itemId }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(`classes/${classId}/items/${itemId}/tasks/`)).map(([k, v]) => [k, JSON.stringify(v)]), scene);

  // 1. In a task: the questions are made at once, and one Undo takes them all back.
  await open('Before you read');
  await field.locator('p').first().click(); await page.keyboard.press('End');
  // The paste comes from the script, not from the keyboard: the editor has to know the caret is at the end first.
  await field.evaluate((el) => new Promise((done, late) => {
    const from = Date.now(), look = () => { const { selection } = el.editor.state; return selection.$from.parentOffset === selection.$from.parent.content.size && selection.$from.parentOffset > 0 ? done() : Date.now() - from > 10_000 ? late(new Error('The caret never came to the end of the line')) : setTimeout(look, 30); };
    look();
  }));
  await paste(field, ' You can {gap: book / reserve} online.\nThe room is {choose: 14 / 40; correct: 40}.');
  await field.locator('.gap-node').first().waitFor();
  assert.equal((await kinds()).length, 2, 'a gap and a choice');
  assert.match(await field.innerText(), /Look at the hotel\. You can/);
  assert.equal(await note.count(), 0, 'nothing to say');
  await page.keyboard.press('Control+Z');
  await page.waitForFunction(() => document.querySelector('.task-editor .ProseMirror').innerText.trim() === 'Look at the hotel.');
  // Words with no brackets paste as they always did.
  await paste(field, ' It has a pool.');
  await page.waitForFunction(() => document.querySelector('.task-editor .ProseMirror').innerText.trim() === 'Look at the hotel. It has a pool.');

  // 2. Something we don't know stays as it was typed, and a quiet note says which line and what to write.
  await paste(field, '\nChoose a {gap: room}.\n{true or flase: true} It has a lift.');
  await note.waitFor();
  assert.match(await note.innerText(), /Pasted\. We couldn’t convert one part, so you’ll see your own text there\.[\s\S]*Line 3[\s\S]*\{true or flase: true\}[\s\S]*true or false/);
  assert.match(await field.innerText(), /It has a pool\.\n+Choose a room\.\n+\{true or flase: true\} It has a lift\./);
  if (shots) await page.screenshot({ path: `${shots}/3-note-for-an-unknown-bracket.png` });
  await note.getByRole('button', { name: 'Show', exact: true }).click();
  await page.waitForFunction(() => getSelection().toString() === '{true or flase: true}');
  await note.getByRole('button', { name: 'Close' }).click();
  await note.waitFor({ state: 'detached' });
  await page.keyboard.press('Control+Z');
  await page.waitForFunction(() => !/flase/.test(document.querySelector('.task-editor .ProseMirror').innerText));

  // 3. A whole task in an empty one: its title, instruction and questions, and Undo brings the empty one back.
  await open('New task');
  await paste(field, TASK);
  await page.waitForFunction((t) => document.querySelector('.task-title')?.value === t, TITLE);
  assert.equal((await titles()).length, 2, 'it took the empty task’s place');
  await field.locator('.gap-node').first().waitFor();
  await page.waitForTimeout(400);
  assert.match(await page.locator('.instr-wrap .ProseMirror').first().innerText(), /Complete the conversation\. Then answer the questions\./);
  assert.equal(await field.locator('strong').first().innerText(), 'Guest:');
  // What learners get has the questions and not the answers.
  const learners = (await saved()).filter(([k, v]) => v.includes(TITLE));
  assert.equal(learners.length, 1);
  assert.doesNotMatch(learners[0][1], /reserve/, 'the answer to a gap isn’t in what learners get');
  if (shots) await page.screenshot({ path: `${shots}/work-task.png` });
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await page.waitForFunction((t) => ![...document.querySelectorAll('.task-list .task-row')].some((r) => r.textContent.includes(t)), TITLE);
  assert.equal((await titles()).length, 2);
  assert.match((await titles())[1], /New task/);

  // 4. Several tasks on the task list: they go after the open one, in order, and Undo takes them back together.
  await open('Before you read');
  await page.evaluate(() => document.activeElement?.blur());
  await paste(page.locator('.task-list'), `${TASK}\n\n# Checking in\nTalk to your partner.\n\nWhat do you say first?`);
  await page.waitForFunction(() => document.querySelectorAll('.task-list .task-row').length === 4);
  const now = await titles();
  assert.match(now[1], /Booking a hotel room/); assert.match(now[2], /Checking in/); assert.match(now[3], /New task/);

  // 5. Copied back, the task is the text it came from.
  await open(TITLE);
  await page.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Copy as text', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Copy this task as text', exact: true }).click();
  await page.waitForFunction(() => !!window.__copied);
  assert.equal(await page.evaluate(() => window.__copied), TASK);

  // 6. Copy for your AI: the request, the short guide and the task. The answer changes the same task, and Undo takes it back.
  const had = (await saved()).find(([, v]) => v.includes(TITLE))[0];
  await field.click({ button: 'right' });
  await page.getByRole('menu').getByRole('menuitem', { name: 'More', exact: true }).click(); // the shorter menu keeps it there
  await page.getByText('Use your own AI…', { exact: true }).last().click();
  const ai = page.getByRole('dialog', { name: 'Use your own AI' });
  await ai.getByRole('textbox', { name: 'Say what you want' }).fill('Add one more question about the price. A2 adults, 15 minutes.');
  await page.evaluate(() => { window.__copied = ''; });
  await ai.getByRole('button', { name: 'Copy for your AI', exact: true }).click();
  const sent = await page.evaluate(() => window.__copied);
  assert.ok(sent.startsWith('MY REQUEST\n\nAdd one more question about the price.') && sent.endsWith(TASK), 'the request, then the guide, then the task');
  if (shots) await page.screenshot({ path: `${shots}/2-copy-for-your-ai.png` });
  await ai.getByRole('textbox', { name: 'Paste the AI’s whole answer here' }).fill(`Here is your task.\n\n\`\`\`\n${TASK}\n\nIt costs {gap: ninety} pounds a night.\n\`\`\`\n\nWould you like an easier one?`);
  await ai.getByText('Found one task: “Booking a hotel room”.').waitFor();
  if (shots) await ai.screenshot({ path: `${shots}/work-ai-answer.png` });
  await ai.getByRole('button', { name: 'Change this task', exact: true }).click();
  await ai.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('.task-editor .ProseMirror')?.innerText.includes('pounds a night'));
  assert.equal((await titles()).length, 4, 'the same task changed');
  assert.equal((await saved()).find(([, v]) => v.includes('pounds a night'))[0], had);
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await page.waitForFunction(() => !document.querySelector('.task-editor .ProseMirror')?.innerText.includes('pounds a night'));

  // 7. SuiteScript is gone from the lesson, and text copied in the older form still pastes.
  await open(TITLE);
  await field.click({ button: 'right' });
  assert.equal(await page.getByText(/SuiteScript/).count(), 0);
  await page.keyboard.press('Escape');
  await open('New task');
  await paste(field, 'SuiteScript v1\nA @bold("new") question.\n@question(type: "Multiple choice, as a list", prompt: "Which room is ready?", options: ["Room 14", "Room 40"], teacherOnly: { answer: "Room 40" })');
  await field.getByText('Room 40').first().waitFor();
  assert.deepEqual(await kinds(), ['choice']);
  assert.equal(await field.locator('strong').first().innerText(), 'new');

  // 8. A Collab document is shared with learners: its questions come in without the right answers, and one Undo takes them out.
  await page.goto(`${base}/archive`);
  await page.getByText('+ New').first().click();
  await page.getByRole('menuitem').filter({ hasText: 'Collab document' }).first().click();
  await page.waitForURL(/\/doc\//);
  const page1 = page.locator('.ProseMirror').first();
  await page1.waitFor();
  await page1.click();
  await page.keyboard.type('At the hotel.');
  const before = await page1.innerText();
  await paste(page1, '\nChoose a {gap: penthouse}. It is on floor {choose: 14 / 40; correct: 40}.');
  await page1.locator('.gap-node').first().waitFor();
  await note.getByText(/the right answers are left out/).waitFor();
  assert.doesNotMatch(await page1.evaluate((el) => JSON.stringify(el.editor.getJSON())), /penthouse|"correct":1/);
  await page.keyboard.press('Control+Z');
  await page.waitForFunction((was) => document.querySelector('.ProseMirror').innerText === was, before);
  assert.deepEqual(errors, []);
  console.log('plain text in the lesson editor: ok');
} catch (error) {
  if (shots) await page?.screenshot({ path: `${shots}/work-failure.png` }).catch(() => {});
  throw error;
} finally { await browser?.close(); stop(); }
