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
  await page.goto(`${base}/dev.html?seed&as=teacher`);
  await page.waitForFunction(() => {
    if (!window.__mockDone) return false;
    return !!localStorage.getItem('mockdemo');
  });
  await page.waitForLoadState('networkidle');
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
  await page.getByRole('dialog', { name: 'Make a task with AI' }).getByRole('button', { name: 'Generate draft' }).click();
  await page.getByRole('heading', { name: 'A new question' }).waitFor();
  assert.equal(await page.evaluate(() => Object.hasOwn(JSON.parse(localStorage.getItem('fileAi.request')), 'minutes')), false, 'default duration follows the teacher request, not a forced ten minutes');
  assert.equal(await page.locator('.lesson-file-shell .task-list .task-row').count(), 1, 'reviewing does not add a task');
  await page.getByRole('dialog', { name: 'Make a task with AI' }).getByRole('button', { name: 'Close', exact: true }).click();
  await (await openTools(page)).getByRole('menuitem', { name: 'Resume AI draft…', exact: true }).click();
  await page.getByRole('heading', { name: 'A new question' }).waitFor();
  await page.getByRole('button', { name: 'Add task to lesson' }).click();
  await page.getByRole('button', { name: /A new question/ }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: /A new question/ }).click();
  await page.getByText('The answer is').waitFor();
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
  const request = 'A 60-minute IELTS Academic reading lesson, with a lead-in, True/False/Not Given tasks and final discussion.';
  await reviewDialog.getByRole('textbox', { name: /What would you like/ }).fill(request);
  assert.equal(await reviewDialog.getByRole('button', { name: 'Duration' }).innerText(), 'Follow my request');
  await reviewDialog.getByRole('button', { name: 'Duration' }).click();
  await page.getByRole('option', { name: '60 minutes', exact: true }).click();
  await reviewDialog.getByRole('button', { name: 'Generate draft' }).click();
  await reviewDialog.getByRole('heading', { name: 'Urban wildlife: reading claims precisely' }).waitFor();
  const firstRequest = await page.evaluate(() => JSON.parse(localStorage.getItem('fileAi.request')));
  assert.equal(firstRequest.minutes, 60, 'chosen duration reaches the callable');
  await reviewDialog.getByRole('button', { name: 'Change what you asked for' }).click();
  assert.equal(await reviewDialog.getByRole('textbox', { name: /What would you like/ }).inputValue(), request, 'retry preserves the teacher brief');
  assert.equal(await reviewDialog.getByRole('button', { name: 'Duration' }).innerText(), '60 minutes', 'retry preserves chosen duration');
  await reviewDialog.getByRole('button', { name: 'Generate draft' }).click();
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
      const review = dialog.querySelector('.lf-ai-review');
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
  await reviewDialog.getByRole('button', { name: 'Add task to lesson' }).click();
  await page.getByRole('button', { name: /Urban wildlife: reading claims precisely/ }).click();
  assert.equal(await page.getByRole('button', { name: 'As a learner', exact: true }).getAttribute('aria-pressed'), 'false', 'a window made narrow and wide again goes back to editing');
  await page.getByRole('button', { name: 'As a learner', exact: true }).click();
  await page.locator('.lesson-file-shell .task-frame .subtask').first().waitFor();
  assert.equal(await page.locator('.lesson-file-shell .task-frame .subtask').count(), 1, 'normal task keeps its existing staged learner progression');
  await page.getByRole('button', { name: 'Next: part b' }).click();
  assert.equal(await page.locator('.lesson-file-shell .task-frame .subtask').count(), 2, 'normal next-part control still works');
  await page.getByRole('button', { name: 'Next: part c' }).click();
  await page.getByRole('button', { name: 'Next: part d' }).click();
  assert.equal(await page.locator('.lesson-file-shell .task-frame [data-qid="review-exit-answer"] input').inputValue(), '', 'saved learner exit field does not inherit the teacher review answer');
  assert.ok(!(await page.locator('.lesson-file-shell .task-frame').innerText()).includes('visitor totals before and during the trial'), 'private exit model is absent from the learner page');
  await page.getByRole('button', { name: 'As a learner', exact: true }).click();
  await page.evaluate(()=>(localStorage.setItem('ll.sheetView',''),window.dispatchEvent(new CustomEvent('elt:lesson-view',{detail:'screen'}))));
  await (await openTools(page)).getByRole('menuitem', { name: 'Make a task with AI…', exact: true }).click();
  await reviewDialog.getByRole('textbox', { name: /What would you like/ }).fill(request);
  await reviewDialog.getByRole('button', { name: 'Duration' }).click();
  await page.getByRole('option', { name: '60 minutes', exact: true }).click();
  for (const throwDraft of [false, true]) {
    await page.evaluate(throwDraft => {
      localStorage.setItem('fileAi.fixture', JSON.stringify({ error: 'The model returned an incomplete draft.', throwDraft }));
      localStorage.setItem('fileAi.statusChecks', '0');
    }, throwDraft);
    await reviewDialog.getByRole('button', { name: 'Generate draft' }).click();
    // One AI progress card (December): a failed draft turns the card into the alert, with the problem in it.
    await reviewDialog.getByRole('alert').filter({ hasText: 'This draft didn’t finish' }).waitFor();
    assert.equal(await reviewDialog.getByText(/Making your task…|It can take a few minutes/).count(), 0, 'a failed draft never says it is still being prepared');
    assert.equal(await reviewDialog.getByRole('alert').count(), 1, 'the failure is shown once');
    assert.equal(await reviewDialog.getByRole('alert').locator('.ai-steps-error').innerText(), 'The model returned an incomplete draft.');
    assert.equal(await reviewDialog.getByRole('button', { name: 'Add task to lesson' }).count(), 0, 'failed generation cannot be applied');
    const statusChecks = await page.evaluate(() => localStorage.getItem('fileAi.statusChecks'));
    await page.waitForTimeout(4200);
    assert.equal(await page.evaluate(() => localStorage.getItem('fileAi.statusChecks')), statusChecks, 'terminal failures stop polling');
    await reviewDialog.getByRole('button', { name: 'Start a new draft' }).click();
    assert.equal(await reviewDialog.getByRole('textbox', { name: /What would you like/ }).inputValue(), request, 'failed retry retains the teacher brief');
    assert.equal(await reviewDialog.getByRole('button', { name: 'Duration' }).innerText(), '60 minutes', 'failed retry retains duration');
    assert.equal(await reviewDialog.getByRole('alert').count(), 0, 'retry clears the previous failure');
  }
  console.log('PASS standalone file AI menu, blank optional direction, reviewed draft, explicit Apply, and reloaded task/key (mock callable).');
} finally {
  await browser.close();
  if (vite) { try { process.kill(-vite.pid); } catch { vite.kill(); } }
}
