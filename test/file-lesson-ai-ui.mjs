import { demoReady } from './demo-ready.mjs';
import { onDevice } from './as-learner.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://localhost:5186';
const openTools = async page => { const menu = page.getByRole('menu', { name: 'Tools', exact: true }); if (await menu.isVisible().catch(() => false)) return menu; await page.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Tools', exact: true }).click(); await menu.waitFor(); return menu; };
const vite = process.env.TEST_BASE_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', '5186'], { stdio: 'ignore', detached: true });
if (vite) {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then(response => response.ok, () => false)) { ready = true; break; }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!ready) { process.kill(-vite.pid); throw Error('Local test server did not start'); }
}
const browser = await chromium.launch({ headless: true, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 850 } });
  await demoReady(page, `${base}/dev.html?seed&as=teacher`);
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/firebase.ts');
    const { doc, setDoc } = await import('/test/mock/firestore.ts');
    await setDoc(doc(db, 'aiPilot', 'teacher1'), { enabled: true });
    await setDoc(doc(db, 'sharedDocs', 'standalone-ai-file'), { owner: 'teacher1', ownerName: 'Teacher', title: 'Yesterday', kind: 'lesson', standaloneLesson: true, docKey: 'fixture-key', members: {}, memberIds: [] });
    await setDoc(doc(db, 'sharedDocs', 'standalone-ai-file', 'tasks', 'first'), { order: 0, kind: 'task', title: 'First task', instructions: 'Complete it.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello.' }] }] } });
    localStorage.setItem('fileAi.fixture', JSON.stringify({ result: { title: 'A new question', instructions: 'Choose the answer.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The answer is ' }, { type: 'gap', attrs: { id: 'new-gap', answers: [] } }] }] }, key: { 'new-gap': { kind: 'gap', answers: ['blue'] } }, notes: 'Ask why blue fits.' } }));
  });
  await page.goto(`${base}/doc/standalone-ai-file`);
  await (await openTools(page)).getByRole('menuitem', { name: 'Make a task with AI…', exact: true }).click();
  await page.getByRole('dialog', { name: 'Make a task with AI' }).getByRole('button', { name: 'Make the task' }).click();
  await page.getByRole('heading', { name: 'A new question' }).waitFor();
  assert.equal(await page.evaluate(() => Object.hasOwn(JSON.parse(localStorage.getItem('fileAi.request')), 'minutes')), false, 'default duration follows the teacher request, not a forced ten minutes');
  assert.equal(await page.locator('.lesson-file-shell .task-list .task-row').count(), 1, 'reviewing does not add a task');
  await page.getByRole('dialog', { name: 'Make a task with AI' }).getByRole('button', { name: 'Close', exact: true }).click();
  await (await openTools(page)).getByRole('menuitem', { name: 'Resume AI draft…', exact: true }).click();
  await page.getByRole('heading', { name: 'A new question' }).waitFor();
  await page.getByRole('button', { name: 'Add to the lesson' }).click();
  await page.getByRole('button', { name: /A new question/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: /A new question/ }).click();
  await page.locator('.lesson-task-surface__preview').getByText('The answer is').waitFor();
  await page.getByRole('region', { name: 'Teacher’s notes' }).getByText('Ask why blue fits.').waitFor();
  const saved = await page.evaluate(async () => {
    const { db } = await import('/src/lib/firebase.ts');
    const { doc, getDoc } = await import('/test/mock/firestore.ts');
    const { splitKey } = await import('/src/lib/questions.ts');
    const keys = Object.keys(JSON.parse(localStorage.getItem('mockfs') || '{}')).filter(key => key.startsWith('sharedDocs/standalone-ai-file/tasks/ai_'));
    const row = await getDoc(doc(db, keys[0]));
    return { title: row.data()?.title, key: splitKey(row.data()?.content).key['new-gap'] };
  });
  assert.equal(saved.title, 'A new question');
  assert.deepEqual(saved.key.answers, ['blue']);
  await page.evaluate(() => {
    const p = text => ({ type: 'paragraph', content: [{ type: 'text', text }] });
    const passage = 'Urban wildlife projects often begin with a visible change: trees along a street, flowers beside a path and water in a seasonal pond. Researchers compare the variety of species before and after each change, while recognising that the position of a green space matters as much as its contents. '.repeat(12);
    const part = (id, instr, content) => ({ type: 'subTask', attrs: { id, instr }, content });
    localStorage.setItem('fileAi.fixture', JSON.stringify({ result: {
      title: 'Urban wildlife: reading claims precisely', instructions: '',
      content: { type: 'doc', content: [
        { type: 'textBox', attrs: { style: 'paper', tone: 'grey', label: 'Bringing wildlife back into cities', width: 'full' }, content: [p(passage)] },
        part('review-gist', 'Read quickly. Choose the main point.', [p('What is the passage mainly about?')]),
        part('review-evidence', 'Decide whether the claim is True, False or Not Given.', [{ type: 'paragraph', content: [{ type: 'text', text: 'The position of a green space is irrelevant. ' }, { type: 'choice', attrs: { id: 'review-tfng', options: ['True', 'False', 'Not Given'], correct: -1, multi: false, display: 'dropdown' } }] }]),
        part('review-discussion', 'Discuss. Which change would you recommend for your neighbourhood?', [p('Support your decision with evidence from the passage.')]),
        part('review-exit', 'Explain which information is missing.', [{ type: 'paragraph', content: [{ type: 'text', text: 'Give the missing comparison. ' }, { type: 'gap', attrs: { id: 'review-exit-answer', answers: [] } }] }]),
      ] },
      key: { 'review-tfng': { kind: 'mcq', correct: 1, feedback: 'The passage states that position matters as much as contents.' }, 'review-exit-answer': { kind: 'gap', answers: ['visitor totals before and during the trial'] } },
      notes: 'After checking the evidence, invite learners to compare their recommendations.',
    } }));
  });
  await (await openTools(page)).getByRole('menuitem', { name: 'Make a task with AI…', exact: true }).click();
  const reviewDialog = page.getByRole('dialog', { name: 'Make a task with AI' });
  // The time is in More settings, which stands open or folded.
  const more = async () => { const row = reviewDialog.getByRole('button', { name: 'More settings' }); if (await row.getAttribute('aria-expanded') !== 'true') await row.click(); };
  const request = 'A 60-minute IELTS Academic reading lesson, with a lead-in, True/False/Not Given tasks and final discussion.';
  await reviewDialog.getByRole('textbox', { name: 'What should learners do?' }).fill(request);
  await more();
  assert.equal(await reviewDialog.getByRole('button', { name: 'How long' }).innerText(), 'AI decides');
  await reviewDialog.getByRole('button', { name: 'How long' }).click();
  await page.getByRole('option', { name: '60 minutes', exact: true }).click();
  await reviewDialog.getByRole('button', { name: 'Make the task' }).click();
  await reviewDialog.getByRole('heading', { name: 'Urban wildlife: reading claims precisely' }).waitFor();
  const firstRequest = await page.evaluate(() => JSON.parse(localStorage.getItem('fileAi.request')));
  assert.equal(firstRequest.minutes, 60, 'chosen duration reaches the callable');
  await reviewDialog.getByRole('button', { name: 'Back', exact: true }).click();
  await more();
  assert.equal(await reviewDialog.getByRole('textbox', { name: 'What should learners do?' }).inputValue(), request, 'retry preserves the teacher brief');
  assert.equal(await reviewDialog.getByRole('button', { name: 'How long' }).innerText(), '60 minutes', 'retry preserves chosen duration');
  await reviewDialog.getByRole('button', { name: 'Make the task' }).click();
  await reviewDialog.getByRole('heading', { name: 'Urban wildlife: reading claims precisely' }).waitFor();
  const retriedRequest = await page.evaluate(() => JSON.parse(localStorage.getItem('fileAi.request')));
  assert.notEqual(retriedRequest.requestId, firstRequest.requestId, 'retry generates a fresh draft instead of resuming the previous one');
  assert.equal(retriedRequest.direction, request);
  assert.equal(retriedRequest.minutes, 60);
  assert.equal(await reviewDialog.locator('.subtask').count(), 4, 'author review shows all parts, including questions, discussion and exit check');
  assert.equal(await reviewDialog.locator('[data-qid="review-exit-answer"] input').inputValue(), 'visitor totals before and during the trial', 'teacher review deliberately displays the private model answer');
  assert.equal(await reviewDialog.getByRole('button', { name: /^Next: part/ }).count(), 0, 'author review does not conceal later parts behind learner progression');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 850 });
    const layout = await reviewDialog.evaluate(dialog => {
      const review = dialog.querySelector('.mkt-made');
      const passage = review.querySelector('.tbox-body p');
      const box = review.getBoundingClientRect();
      return { scroll: dialog.scrollWidth, client: dialog.clientWidth, left: box.left, right: box.right, wrapping: getComputedStyle(passage).whiteSpace, passageHeight: passage.getBoundingClientRect().height };
    });
    assert.ok(layout.scroll <= layout.client + 2, `${width}px dialog must not scroll sideways: ${JSON.stringify(layout)}`);
    assert.ok(layout.left >= 0 && layout.right <= width, `${width}px review fits viewport`);
    assert.equal(layout.wrapping, 'normal', 'header nowrap must not leak into reading preview');
    assert.ok(layout.passageHeight > 150, 'long passage wraps onto several readable lines');
  }
  await page.setViewportSize({ width: 1280, height: 850 });
  await reviewDialog.getByRole('button', { name: 'Add to the lesson' }).click();
  await page.getByRole('button', { name: /Urban wildlife: reading claims precisely/ }).click();
  assert.equal(await page.getByRole('button', { name: 'As a learner', exact: true }).getAttribute('aria-pressed'), 'false', 'a window made narrow and wide again goes back to editing');
  await page.getByRole('button', { name: 'As a learner', exact: true }).click();
  const device = await onDevice(page);
  await device.locator('.task-frame .subtask').first().waitFor();
  assert.equal(await device.locator('.task-frame .subtask').count(), 1, 'normal task keeps its existing staged learner progression');
  await device.getByRole('button', { name: 'Next: part b' }).click();
  assert.equal(await device.locator('.task-frame .subtask').count(), 2, 'normal next-part control still works');
  await device.getByRole('button', { name: 'Next: part c' }).click();
  await device.getByRole('button', { name: 'Next: part d' }).click();
  assert.equal(await device.locator('.task-frame [data-qid="review-exit-answer"] input').inputValue(), '', 'saved learner exit field does not inherit the teacher review answer');
  assert.ok(!(await device.locator('.task-frame').innerText()).includes('visitor totals before and during the trial'), 'private exit model is absent from the learner page');
  await page.getByRole('button', { name: 'As a learner', exact: true }).click();
  await page.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'}))));
  await (await openTools(page)).getByRole('menuitem', { name: 'Make a task with AI…', exact: true }).click();
  await reviewDialog.getByRole('textbox', { name: 'What should learners do?' }).fill(request);
  await more();
  await reviewDialog.getByRole('button', { name: 'How long' }).click();
  await page.getByRole('option', { name: '60 minutes', exact: true }).click();
  for (const throwDraft of [false, true]) {
    await page.evaluate(throwDraft => {
      localStorage.setItem('fileAi.fixture', JSON.stringify({ error: 'The model returned an incomplete draft.', throwDraft }));
      localStorage.setItem('fileAi.statusChecks', '0');
    }, throwDraft);
    await reviewDialog.getByRole('button', { name: 'Make the task' }).click();
    // The window goes back to the request at once, with the problem beside the button.
    await reviewDialog.getByRole('alert').filter({ hasText: 'The model returned an incomplete draft.' }).waitFor();
    assert.equal(await reviewDialog.getByText(/Making your task…|It can take a few minutes/).count(), 0, 'a failed draft never says it is still being prepared');
    assert.equal(await reviewDialog.getByRole('alert').count(), 1, 'the failure is shown once');
    assert.equal(await reviewDialog.getByRole('button', { name: 'Add to the lesson' }).count(), 0, 'failed generation cannot be applied');
    const statusChecks = await page.evaluate(() => localStorage.getItem('fileAi.statusChecks'));
    await page.waitForTimeout(4200);
    assert.equal(await page.evaluate(() => localStorage.getItem('fileAi.statusChecks')), statusChecks, 'terminal failures stop polling');
    assert.equal(await reviewDialog.getByRole('textbox', { name: 'What should learners do?' }).inputValue(), request, 'failed retry retains the teacher brief');
    await more();
    assert.equal(await reviewDialog.getByRole('button', { name: 'How long' }).innerText(), '60 minutes', 'failed retry retains duration');
  }
  // Closed while it works: the ways to start stay, and a quiet line where the task will be opens the window again.
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/firebase.ts');
    const { doc, setDoc } = await import('/test/mock/firestore.ts');
    await setDoc(doc(db, 'sharedDocs', 'closed-while-making'), { owner: 'teacher1', ownerName: 'Teacher', title: 'New lesson', kind: 'lesson', standaloneLesson: true, docKey: 'closed-key', members: {}, memberIds: [] });
    const text = t => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
    localStorage.setItem('fileAi.fixture', JSON.stringify({ waitMs: 9000, result: { title: 'Made while closed', instructions: 'Talk.', content: text('Talk about it.'), key: {}, notes: '' } }));
  });
  await page.goto(`${base}/doc/closed-while-making`);
  await page.locator('.lesson-start__card').filter({ hasText: 'Make a task with AI' }).click();
  await reviewDialog.getByRole('button', { name: 'Make the task' }).click();
  await reviewDialog.getByRole('button', { name: 'Close', exact: true }).click();
  await reviewDialog.waitFor({ state: 'detached' });
  const line = page.locator('.ai-draft-line');
  await line.getByText('Your task is being made.').waitFor();
  assert.equal(await line.count(), 1, 'one line, in one place');
  assert.ok(await page.locator('.lesson-start .ai-draft-line').count(), 'the line is in the empty task the draft will fill');
  assert.ok(await page.locator('.lesson-start__card').count() > 2, 'the ways to start stay until there is a task');
  await line.getByRole('button', { name: 'Open' }).click();
  await reviewDialog.waitFor();
  await reviewDialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.reload();
  await line.getByText('Your task is ready to check.').waitFor({ timeout: 30000 });
  await line.getByRole('button', { name: 'Open' }).click();
  await reviewDialog.getByRole('button', { name: 'Add to the lesson' }).click();
  await page.locator('.task-row.on').filter({ hasText: 'Made while closed' }).waitFor();
  await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(k => /^sharedDocs\/closed-while-making\/tasks\/[^/]+$/.test(k)).length === 1);
  assert.equal(await line.count(), 0, 'the line goes once the task is there');
  // The same line stands in the list when the lesson has tasks already.
  await page.locator('.task-insert').last().locator('summary').click();
  await page.getByRole('dialog', { name: 'Add a task' }).getByRole('tab', { name: 'Make a task with AI' }).click();
  await reviewDialog.waitFor();
  await reviewDialog.getByRole('button', { name: 'Make the task' }).click();
  await reviewDialog.getByRole('button', { name: 'Close', exact: true }).click();
  await page.locator('.task-list > .ai-draft-line').getByText('Your task is being made.').waitFor();
  // Two tasks from one request, changed once, added in order in one step, and one Undo takes both out.
  await page.evaluate(async () => {
    const { db } = await import('/src/lib/firebase.ts');
    const { doc, setDoc } = await import('/test/mock/firestore.ts');
    await setDoc(doc(db, 'sharedDocs', 'two-at-once'), { owner: 'teacher1', ownerName: 'Teacher', title: 'Two at once', kind: 'lesson', standaloneLesson: true, docKey: 'two-key', members: {}, memberIds: [] });
    const text = t => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] }), one = (title, words) => ({ title, instructions: 'Talk.', content: text(words), key: {}, notes: 'Notes for ' + title });
    await setDoc(doc(db, 'sharedDocs', 'two-at-once', 'tasks', 'first'), { order: 0, kind: 'task', ...one('First task', 'Hello.') });
    localStorage.setItem('fileAi.fixture', JSON.stringify({ result: { ...one('Read it', 'A text.'), more: [one('Then the grammar', 'Some sentences.')] } }));
  });
  await page.goto(`${base}/doc/two-at-once`);
  await (await openTools(page)).getByRole('menuitem', { name: 'Make a task with AI…', exact: true }).click();
  // An idea fills the box; the arrow keys choose how many; Ctrl+Enter makes the tasks.
  const idea = reviewDialog.getByRole('group', { name: /Ideas for this lesson/ }).getByRole('button').first(), said = await idea.innerText();
  await idea.click();
  assert.equal(await reviewDialog.getByRole('textbox', { name: 'What should learners do?' }).inputValue(), said);
  await reviewDialog.getByRole('radio', { name: 'AI decides' }).press('ArrowRight'); await page.keyboard.press('ArrowRight');
  assert.equal(await reviewDialog.getByRole('radio', { name: '2', exact: true }).getAttribute('aria-checked'), 'true');
  const size = () => reviewDialog.evaluate(d => `${d.offsetWidth} × ${d.offsetHeight}`), before = await size();
  await reviewDialog.getByRole('textbox', { name: 'What should learners do?' }).press('Control+Enter');
  await reviewDialog.getByRole('heading', { name: 'Then the grammar' }).waitFor();
  assert.equal(await size(), before, 'the window keeps one size');
  const sent = () => page.evaluate(() => JSON.parse(localStorage.getItem('fileAi.request')));
  const made = await sent();
  assert.equal(made.howMany, 2); assert.equal(made.direction, said);
  await reviewDialog.getByRole('textbox', { name: 'What should change?' }).fill('Make task 2 shorter.');
  await reviewDialog.getByRole('button', { name: 'Change the tasks' }).click();
  await page.waitForFunction(id => JSON.parse(localStorage.getItem('fileAi.request')).requestId !== id, made.requestId);
  const again = await sent();
  assert.equal(again.basedOn, made.requestId, 'the change is made to the draft in front of the teacher'); assert.match(again.direction, /Make task 2 shorter\./);
  // One of them can stay out, and come back.
  await reviewDialog.getByRole('button', { name: 'Leave task 1 out' }).click();
  await reviewDialog.getByText('Task 1 · left out').waitFor(); await reviewDialog.getByRole('button', { name: 'Add 1 task', exact: true }).waitFor();
  assert.equal(await reviewDialog.getByRole('button', { name: 'Leave task 2 out' }).count(), 0, 'the last one can’t be left out');
  if (process.env.SMOKE_SHOTS) await page.screenshot({ path: `${process.env.SMOKE_SHOTS}/I10-leave-one-out.png` });
  await reviewDialog.getByRole('button', { name: 'Put task 1 back' }).click();
  await reviewDialog.getByRole('button', { name: 'Add 2 tasks' }).click();
  await reviewDialog.waitFor({ state: 'detached' });
  const titles = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => /^sharedDocs\/two-at-once\/tasks\/[^/]+$/.test(k)).sort((a, b) => a[1].order - b[1].order).map(([, v]) => v.title));
  await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(k => /^sharedDocs\/two-at-once\/tasks\/[^/]+$/.test(k)).length === 3);
  assert.deepEqual(await titles(), ['First task', 'Read it', 'Then the grammar']);
  await page.getByText('The 2 tasks are in your lesson.').waitFor();
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(k => /^sharedDocs\/two-at-once\/tasks\/[^/]+$/.test(k)).length === 1);
  assert.deepEqual(await titles(), ['First task'], 'one Undo takes both out');
  console.log('PASS standalone file AI menu, blank optional direction, reviewed draft, explicit Apply, and reloaded task/key (mock callable).');
} finally {
  await browser.close();
  if (vite) { try { process.kill(-vite.pid); } catch { vite.kill(); } }
}
