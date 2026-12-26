// The teacher changes a task while learners are answering it. What a learner is half-way through stays: the cursor
// in the word they are writing, the word they have picked up, and the right answers shown to them are the new ones.
// Firebase is simulated (test/mock); no AI calls.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const port = process.env.EDIT_UI_PORT || '5249';
const base = `http://127.0.0.1:${port}`;
const up = () => fetch(base + '/dev.html').then((r) => r.ok, () => false);
const ready = async (p) => {
  const seeded = () => p.waitForFunction(() => !!window.__mockDone, null, { timeout: 180000 });
  await seeded();
  await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
  await seeded();
};
const server = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
try {
  for (let i = 0; i < 120 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const teacher = await ctx.newPage();
  teacher.setDefaultTimeout(60000);
  await teacher.goto(base + '/dev.html?seed');
  await ready(teacher);
  await teacher.waitForFunction(() => !!localStorage.getItem('mockdemo'));
  const text = (t) => ({ type: 'text', text: t }), para = (...content) => ({ type: 'paragraph', content }), gap = (id, answer) => ({ type: 'gap', attrs: { id, answers: [answer] } });
  const line = (id, answer) => para(text('She '), gap(id, answer), text(' there.')), table = (...rows) => ({ type: 'table', content: rows.map((r) => ({ type: 'tableRow', content: r.map((c) => ({ type: 'tableCell', content: [para(c)] })) })) });
  const sorting = (...items) => ({ type: 'pq', attrs: { id: 'k1', kind: 'categorise', data: { cats: [{ name: 'Countable', items }, { name: 'Uncountable', items: ['water'] }] } } });
  const match = (...left) => ({ type: 'match', attrs: { id: 'm1', pairs: left.map((l) => ({ left: l, right: l.toUpperCase() })), extras: [] } });
  const writing = { type: 'writing', attrs: { id: 'w1', points: 5 } };
  const ids = await teacher.evaluate(async (content) => {
    const { classId } = JSON.parse(localStorage.getItem('mockdemo'));
    const { importLesson } = await import('/src/lib/textformat.ts'), { createLessonFromImport } = await import('/src/lib/transfer.ts'), { updateDoc, doc } = await import('/test/mock/firestore.ts'), { saveTask } = await import('/src/lib/tasks.ts');
    const itemId = await createLessonFromImport(classId, null, 'While you answer', importLesson('# While you answer\n\n## Task 1: Gaps\nI {{am}} here.\n').tasks);
    await updateDoc(doc({}, 'classes', classId, 'items', itemId), { hidden: false, order: 90 });
    const pre = `classes/${classId}/items/${itemId}/tasks/`, taskId = Object.keys(JSON.parse(localStorage.getItem('mockfs'))).find((k) => k.startsWith(pre) && !k.slice(pre.length).includes('/')).slice(pre.length);
    await saveTask(classId, itemId, taskId, { content });
    return { classId, itemId, taskId };
  }, { type: 'doc', content: [line('g1', 'went'), line('g2', 'was'), table([text('go'), gap('t1', 'went')], [text('see'), gap('t2', 'saw')]), writing] });
  /** The teacher's editor saves the task like this. */
  const save = async (...content) => { await teacher.evaluate(async ([o, content]) => { const { saveTask } = await import('/src/lib/tasks.ts'); await saveTask(o.classId, o.itemId, o.taskId, { content }); }, [ids, { type: 'doc', content }]); await learner.waitForTimeout(900); };

  const learner = await ctx.newPage();
  learner.setDefaultTimeout(60000);
  await learner.goto(base + '/dev.html?as=Mia');
  await ready(learner);
  await learner.waitForFunction(() => !!sessionStorage.getItem('mockuid') && sessionStorage.getItem('mockuid') !== 'teacher1');
  await learner.goto(`${base}/learn/${ids.itemId}`);
  const field = (id) => learner.locator(id === 'w1' ? '.task-body .writing-q' : `.task-body [data-qid="${id}"]`).locator('input, textarea').first();
  await field('g1').waitFor();
  const rest = [table([text('go'), gap('t1', 'went')], [text('see'), gap('t2', 'saw')]), writing];
  /** They are half-way through a word, the teacher saves, and they go on writing. */
  const goesOn = async (id, what, ...content) => {
    await field(id).fill(''); await field(id).click(); await learner.keyboard.type('trav');
    await learner.keyboard.press('ArrowLeft'); await learner.keyboard.press('ArrowLeft'); // in the middle: tr|av
    await save(...content);
    await learner.keyboard.type('X');
    assert.equal(await field(id).inputValue(), 'trXav', what);
  };
  await goesOn('g2', 'a line above', para(text('Look at the picture.')), line('g1', 'went'), line('g2', 'was'), ...rest);
  await goesOn('g2', 'moved up', line('g2', 'was'), line('g1', 'went'), ...rest);
  await goesOn('g2', 'a word in bold before it', para({ type: 'text', text: 'She', marks: [{ type: 'bold' }] }, text(' still '), gap('g2', 'was'), text(' there.')), line('g1', 'went'), ...rest);
  await goesOn('g2', 'now in a list', { type: 'bulletList', content: [{ type: 'listItem', content: [line('g2', 'was')] }] }, line('g1', 'went'), ...rest);
  await goesOn('t2', 'a row added to the table', line('g1', 'went'), table([text('Base'), text('Past')], [text('go'), gap('t1', 'went')], [text('see'), gap('t2', 'saw')]), writing);
  await goesOn('w1', 'a question taken out above their writing', table([text('go'), gap('t1', 'went')], [text('see'), gap('t2', 'saw')]), writing);

  // A word picked up, then the list changes before it is put down.
  await save(sorting('apple', 'chair', 'idea'), match('hot', 'early', 'cheap'));
  await learner.locator('.pq-pool .pq-chip', { hasText: 'idea' }).click();
  await save(sorting('grape', 'pen', 'chair', 'idea'), match('hot', 'early', 'cheap'));
  await learner.locator('.pq-col').first().locator('.pq-col-head').click();
  assert.deepEqual(await learner.locator('.pq-col').first().locator('.pq-chip').allInnerTexts(), ['idea'], 'the word they picked is the one put down');
  await learner.locator('.match-left .match-item', { hasText: 'cheap' }).click();
  await save(sorting('grape', 'pen', 'chair', 'idea'), match('early', 'cheap'));
  await learner.locator('.match-right .match-item', { hasText: 'CHEAP' }).click();
  const joined = () => learner.waitForFunction((o) => { const f = JSON.parse(localStorage.getItem('mockfs')), t = f[`classes/${o.classId}/items/${o.itemId}/tasks/${o.taskId}`].content.content.find((n) => n.type === 'match').attrs, a = Object.entries(f).find(([k]) => k.startsWith(`classes/${o.classId}/answers/${o.taskId}_`))?.[1].responses.m1; return a?.some((i) => i >= 0) && a.map((r, i) => (r >= 0 ? `${t.left[i]}-${t.right[r]}` : '')).filter(Boolean); }, ids).then((h) => h.jsonValue());
  assert.deepEqual(await joined(), ['cheap-CHEAP'], 'the half they picked is the one joined');

  // They check, and then the teacher puts a wrong right answer right.
  await save(line('g1', 'wentt'));
  await field('g1').fill('went');
  await learner.getByRole('button', { name: /^Check/ }).click();
  await learner.locator('.frame-foot').getByText(/0\s*(\/|of)\s*1/).first().waitFor();
  await save(line('g1', 'went'));
  await learner.locator('.frame-foot').getByText(/1\s*(\/|of)\s*1/).first().waitFor({ timeout: 10000 });
  console.log('edit-while-answering: all good');
} finally {
  await browser?.close();
  if (server) try { process.kill(-server.pid); } catch { /* already gone */ }
}
