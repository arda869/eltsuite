// The one proper ending: a lesson finished, an exam handed in, its results, and the teacher ending a live lesson.
// Journeys of test/smoke.mjs. END_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 30000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.END_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.END_SHOTS}/${name}.png` }); } };
const asLearner = async (ctx, BASE, name) => {
  const p = await ctx.newPage(); await p.goto(`${BASE}/dev.html?as=${name}`);
  await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'))); return p;
};
const say = (t) => ({ type: 'text', text: t }), line = (id, before, after) => ({ type: 'paragraph', content: [say(before), { type: 'gap', attrs: { id, answers: [] } }, say(after)] });
const right = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { kind: 'gap', answers: [v] }]));
const WRITE = { type: 'writing', attrs: { id: 'w', minWords: 0, points: 10, rubric: 'none', criteria: [] } };
const TASKS = [
  { id: 'a', title: 'At the harbour', content: [line('a1', 'She ', ' to the harbour.'), line('a2', 'They ', ' home.')], key: right({ a1: 'went', a2: 'walked' }) },
  { id: 'r', title: 'A text to read', content: [{ type: 'paragraph', content: [say('The harbour was quiet that morning.')] }] },
  { id: 'b', title: 'The way back', content: [line('b1', 'We ', ' tea.'), line('b2', 'He ', ' a boat.'), line('b3', 'I ', ' a gull.')], key: right({ b1: 'had', b2: 'saw', b3: 'fed' }) },
];
const lesson = (p, d, id, tasks, more = {}) => p.evaluate(({ d, id, tasks, more }) => {
  const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/${id}`;
  fs[at] = { ...fs[`classes/${d.classId}/items/${d.itemId}`], title: 'By the harbour', type: 'lesson', order: 96, hidden: false, locked: false, topicId: null, schedule: null, taskCount: tasks.length, work: null, ...more };
  tasks.forEach((t, order) => { fs[`${at}/tasks/${id}-${t.id}`] = { kind: 'task', title: t.title, instructions: 'Read and write.', order, hidden: false, locked: false, content: { type: 'doc', content: t.content }, ...t.more }; if (t.key) fs[`${at}/tasks/${id}-${t.id}/private/key`] = t.key; });
  localStorage.mockfs = JSON.stringify(fs);
}, { d, id, tasks, more });
const answer = (p, d, taskId) => p.evaluate(([c, t]) => JSON.parse(localStorage.mockfs)[`classes/${c}/answers/${t}_${sessionStorage.getItem('mockuid')}`], [d.classId, taskId]);
const head = (p, name) => p.getByRole('heading', { level: 1, name, exact: true });
const rows = (p, title) => p.locator('.le-todo', { has: p.getByRole('heading', { name: title }) }).getByRole('link').allInnerTexts().then((l) => l.map((t) => t.replace(/\s*\n\s*/g, ' · ').trim()));
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

/** Finish on the last task: asks about empty gaps, checks what is there, and says what is right. */
async function finish(s, BASE, axe) {
  const { p: T, ctx, demo: d } = s;
  for (const [id, size] of [['fin', [1300, 900]], ['fin-phone', [390, 844]]]) {
    await lesson(T, d, id, TASKS, { type: 'practice' });
    const M = await asLearner(ctx, BASE, 'Mia'); await M.setViewportSize({ width: size[0], height: size[1] });
    const gaps = M.locator('.task-frame .gap-input'), end = M.getByRole('button', { name: 'Finish', exact: true }), ask = M.locator('.frame-foot .foot-status');
    // Nothing written: there is nothing to check, and the page says what is still to do.
    await M.goto(`${BASE}/learn/${id}?task=${id}-b`); await gaps.first().waitFor({ timeout: 60000 }); await end.click();
    await head(M, 'You’ve reached the end, Mia').waitFor(); assert.deepEqual(await rows(M, 'Still to do'), ['At the harbour · Not started', 'The way back · Not started']);
    await M.locator('.le-todo').getByRole('link', { name: /The way back/ }).click(); await gaps.first().fill('had');
    await end.click(); await ask.getByText('2 not answered.').waitFor(); assert.match(await ask.innerText(), /Finish anyway\?/); assert.equal(await M.locator('.le').count(), 0); await pic(M, `${id}-asks`);
    await M.getByRole('button', { name: 'Go back' }).click(); assert.equal(await gaps.nth(1).evaluate((e) => e === document.activeElement), true, 'it goes to the first empty gap');
    assert.ok(!(await answer(M, d, `${id}-b`))?.checked, 'nothing is checked by asking');
    await gaps.nth(1).fill('saw'); await M.waitForTimeout(1200); await end.click(); await ask.getByText('1 not answered.').waitFor(); await M.getByRole('button', { name: 'Finish anyway' }).click();
    await head(M, 'You’ve reached the end, Mia').waitFor(); await until(M, 'The last task is checked', async () => (await answer(M, d, `${id}-b`))?.checked === true);
    await until(M, 'What is right is said', async () => { const l = await rows(M, 'Your answers'); return JSON.stringify(l) === JSON.stringify(['The way back · 2 of 3 right']) || l; });
    assert.deepEqual(await rows(M, 'Still to do'), ['At the harbour · Not started']); await pic(M, `${id}-half`);
    await M.locator('.le-acts .btn.primary', { hasText: 'Go to “At the harbour”' }).click(); await gaps.first().fill('went'); await gaps.nth(1).fill('walk'); await M.getByRole('button', { name: /^Check/ }).click(); await M.locator('.task-frame .gap-result').first().waitFor();
    await M.goto(`${BASE}/learn/${id}?task=${id}-b`); await M.waitForTimeout(1200); await end.click(); await head(M, 'Well done, Mia').waitFor();
    await M.getByText('You’ve finished this self-practice. Both tasks are done. Your answers are saved.').waitFor();
    assert.deepEqual(await rows(M, 'Your answers'), ['At the harbour · 1 of 2 right', 'The way back · 2 of 3 right']); assert.ok(await fits(M)); await pic(M, `${id}-done`);
    await axe(M, `The end of self-practice (${id})`);
    await M.close();
  }
  // Writing goes to the teacher only when the learner says so.
  await lesson(T, d, 'fin-w', [{ id: 'w', title: 'A story', content: [WRITE], key: { w: { kind: 'writing', model: '' } } }], { type: 'practice' });
  const M = await asLearner(ctx, BASE, 'Mia'); await M.goto(`${BASE}/learn/fin-w`); await M.locator('.writing-q textarea').fill('We went to the harbour.'); await M.waitForTimeout(1200);
  // One button at a time: Finish comes once the work is handed in.
  const done = M.getByRole('button', { name: 'Finish', exact: true }); assert.equal(await done.count(), 0, 'Hand in stands alone'); assert.ok(!(await answer(M, d, 'fin-w-w'))?.checked);
  await M.getByRole('button', { name: 'Hand in', exact: true }).click(); await done.click();
  await head(M, 'Well done, Mia').waitFor(); await until(M, 'It is handed in', async () => { const l = await rows(M, 'Your answers'); return l[0] === 'A story · Handed in' || l; });
  await M.close();
}

/** An exam: handed in is a page, then its results are one, with only what is marked in the total. */
async function exam(s, BASE, axe) {
  const { p: T, ctx, demo: d } = s, id = 'end-paper';
  await lesson(T, d, id, [...TASKS, { id: 'w', title: 'A story', content: [WRITE], key: { w: { kind: 'writing', model: '' } } }], { type: 'exam', exam: { minutes: 30 } });
  const M = await asLearner(ctx, BASE, 'Mia'); await M.setViewportSize({ width: 390, height: 844 }); await M.goto(`${BASE}/learn/${id}`);
  await M.getByRole('button', { name: 'Start the exam' }).click({ timeout: 60000 });
  const gaps = M.locator('.task-frame .gap-input'), next = M.locator('.foot-next'), part = M.getByRole('button', { name: 'Next part' });
  await gaps.first().fill('went'); await gaps.nth(1).fill('walked'); await M.waitForTimeout(900); assert.equal(await M.getByRole('button', { name: 'Hand in the exam' }).count(), 0, 'handing in is on the last part'); await part.click(); await M.getByText('The harbour was quiet').waitFor(); await part.click();
  await gaps.nth(2).waitFor(); await gaps.first().fill('had'); await gaps.nth(1).fill('sees'); await M.waitForTimeout(900); await part.click();
  await M.locator('.writing-q textarea').fill('We went to the harbour and saw a gull.'); await M.waitForTimeout(1200);
  await M.getByRole('button', { name: 'Hand in the exam' }).click(); await M.locator('.ask').getByText('1 answer is empty.').waitFor(); await M.locator('.ask').getByRole('button', { name: 'Answer the rest' }).click();
  // It opens the part with the empty gap, with the cursor in it. Handing in as it is stays a choice.
  await until(M, 'The cursor is in the empty gap', async () => M.evaluate(() => { const l = [...document.querySelectorAll('.task-frame .gap-input')]; return l.length === 3 && document.activeElement === l[2]; }));
  await part.click(); await M.locator('.writing-q').waitFor(); await M.waitForTimeout(400); await M.getByRole('button', { name: 'Hand in the exam' }).click(); await M.locator('.ask').getByRole('button', { name: 'Hand in anyway' }).click();
  await head(M, 'Your exam is handed in, Mia').waitFor(); await M.getByText('Your teacher has your exam. When your teacher shares the results, you will see them here.').waitFor();
  assert.equal(await M.locator('.le-todo').count(), 0, 'nothing about right or wrong before the results'); assert.ok(await fits(M)); await pic(M, 'exam-in'); await axe(M, 'An exam handed in');
  // The tasks can be looked at, and never changed. Coming back, the page is there again.
  await M.getByRole('button', { name: 'Look at the tasks again' }).click(); await M.locator('.writing-q').waitFor(); assert.equal(await M.locator('.writing-q textarea:not([disabled]):not([readonly])').count(), 0);
  await M.getByText('Handed in. Your teacher will share the results soon.').waitFor();
  await M.reload(); await head(M, 'Your exam is handed in, Mia').waitFor({ timeout: 60000 });
  // The teacher shares the results before the writing is marked.
  await T.goto(`${BASE}/class/${d.classId}/lesson/${id}`); await T.getByRole('button', { name: /^Release/ }).first().click({ timeout: 60000 });
  const sure = T.locator('.ask button').filter({ hasNotText: 'Cancel' }).last(); await sure.click({ timeout: 3000 }).catch(() => {});
  await head(M, 'Your results, Mia').waitFor({ timeout: 60000 }); await M.getByText('3 of 5 answers are right. Your teacher is still marking your writing.').waitFor();
  assert.deepEqual(await rows(M, 'Each part'), ['At the harbour · 2 of 2', 'The way back · 1 of 3', 'A story · Not marked yet']); assert.equal(await M.locator('.le-ring b').innerText(), '3/5'); assert.ok(await fits(M)); await pic(M, 'exam-results'); await axe(M, 'Exam results');
  // Marked: it counts, and the words say points.
  await T.evaluate(([c, t]) => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(`classes/${c}/answers/${t}_`)) fs[k] = { ...fs[k], marks: { w: { score: 7.5, max: 10 } }, waiting: false }; localStorage.mockfs = JSON.stringify(fs); }, [d.classId, `${id}-w`]);
  await M.reload(); await M.getByText('You have 10.5 of 15 points.', { exact: true }).waitFor({ timeout: 60000 }); assert.equal((await rows(M, 'Each part'))[2], 'A story · 7.5 of 10'); await pic(M, 'exam-marked');
  // A part, and back to all of it.
  await M.getByRole('link', { name: /The way back/ }).click(); await M.locator('.task-frame .gap-result').first().waitFor(); assert.equal(await M.locator('.le').count(), 0);
  // Next is pressed at the very moment a new list of tasks is drawn (the teacher has changed a title): the press wins.
  await M.evaluate(() => { const o = new MutationObserver(() => { if (!document.querySelector('.task-frame h1')?.textContent.includes('The long way back')) return; o.disconnect(); document.querySelector('.foot-next').click(); }); o.observe(document.body, { childList: true, subtree: true, characterData: true }); });
  await T.evaluate((t) => { const fs = JSON.parse(localStorage.mockfs), k = Object.keys(fs).find((x) => x.endsWith(`/tasks/${t}`)); fs[k] = { ...fs[k], title: 'The long way back' }; localStorage.mockfs = JSON.stringify(fs); }, `${id}-b`);
  await M.getByRole('button', { name: 'See all my results' }).click().catch(async (e) => { throw new Error(`${e.message.split('\n')[0]} At ${M.url().replace(BASE, '')}. On the screen: ${(await M.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 900)}`); });
  await head(M, 'Your results, Mia').waitFor();
  await M.setViewportSize({ width: 1300, height: 900 }); await pic(M, 'exam-marked-computer');
  await M.close();
}

/** The teacher ends the lesson: the page says so, but never while a learner writes. */
async function liveOver(s, BASE, axe) {
  const { p: T, ctx, demo: d } = s, id = 'end-live';
  await lesson(T, d, id, TASKS);
  const teach = async () => { await T.goto(`${BASE}/class/${d.classId}/lesson/${id}?teach=1`); await T.getByRole('button', { name: 'End the lesson' }).first().waitFor({ timeout: 60000 }); };
  const end = async () => { await T.getByRole('button', { name: 'End the lesson' }).first().click(); await T.getByRole('dialog').getByRole('button', { name: 'End the lesson' }).click(); };
  await teach();
  const M = await asLearner(ctx, BASE, 'Mia'), L = await asLearner(ctx, BASE, 'Leo'); await M.setViewportSize({ width: 390, height: 844 });
  for (const p of [M, L]) { await p.goto(`${BASE}/learn/${id}`); await p.locator('.task-frame .gap-input').first().waitFor({ timeout: 60000 }); }
  await T.locator('.cp-way .tp-pick').click(); await T.locator('.cp-way').getByRole('radio', { name: /^On their own/ }).click(); await T.keyboard.press('Escape');
  const gap = M.locator('.task-frame .gap-input').first(); await gap.click(); await M.keyboard.type('we');
  await end();
  // The teacher is offered the recap.
  await T.locator('.undo-toast').getByText('The lesson is over.').waitFor(); await pic(T, 'live-over-teacher'); await T.getByRole('button', { name: 'Open the lesson recap' }).click(); await T.getByRole('dialog', { name: 'Lesson recap' }).waitFor();
  // Leo does nothing: a moment later his page says it. Mia is in a gap, so hers waits.
  await head(L, 'The lesson is over, Leo').waitFor(); await L.getByText('Thank you for coming.').waitFor(); assert.equal(await L.locator('.task-frame').getByText(/tasks are done/).count(), 0, 'he answered nothing, so nothing is counted'); assert.deepEqual(await rows(L, 'You can still do'), ['At the harbour · Not started', 'The way back · Not started']); await pic(L, 'live-over-computer');
  await M.getByText('The lesson is over. You can finish what you are doing.').waitFor(); await M.waitForTimeout(5500); assert.equal(await M.locator('.le').count(), 0, 'a learner who is writing is left to write');
  await M.keyboard.type('nt'); assert.equal(await gap.inputValue(), 'went'); await pic(M, 'live-over-writing');
  await M.locator('.task-frame .gap-input').nth(1).fill('walked'); await M.getByRole('button', { name: /^Check/ }).click(); await M.locator('.task-frame .gap-result').first().waitFor();
  await head(M, 'The lesson is over, Mia').waitFor(); await M.getByText('1 of 2 tasks is done. Your answers are saved.').waitFor(); assert.deepEqual(await rows(M, 'You can still do'), ['The way back · Not started']); assert.ok(await fits(M)); await pic(M, 'live-over'); await axe(M, 'The live lesson is over');
  // Taught again, the page gives way to the lesson. A task of one's own afterwards ends as any other.
  await teach(); await M.locator('.task-frame .task-title').waitFor(); assert.equal(await M.locator('.le').count(), 0);
  // The teacher's connection goes: that is not the end.
  await T.goto('about:blank'); await M.evaluate((c) => { const fs = JSON.parse(localStorage.mockfs), k = `classes/${c}/live/state`; fs[k] = { ...fs[k], updatedAt: { __ts: Date.now() - 11 * 60000 } }; localStorage.mockfs = JSON.stringify(fs); }, d.classId);
  await L.waitForTimeout(6000); assert.equal(await L.getByText('The lesson is over').count(), 0, 'only the teacher ends the lesson');
  await M.close(); await L.close();
}

// With END_SHOTS, a journey that fails leaves a picture of each page.
const shown = (run) => async (s, ...rest) => { try { await run(s, ...rest); } catch (e) { if (process.env.END_SHOTS) for (const [i, p] of s.ctx.pages().entries()) await p.screenshot({ path: `${process.env.END_SHOTS}/failed-${run.name}-${i}.png` }).catch(() => {}); throw e; } };
export const endingJourneys = {
  'An ending: Finish asks about empty gaps, checks the last task and says what is right, on a computer and a phone': shown(finish),
  'An ending: an exam handed in says so, and its results count only what is marked': shown(exam),
  'An ending: the teacher ends the live lesson, and the page waits for a learner who is writing': shown(liveOver),
};
