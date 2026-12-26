// A lesson closed while learners write in it, and who a teacher can write to, on screen: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { seedPeople } from './people-seed.mjs';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const store = (p, start) => p.evaluate((k) => Object.fromEntries(Object.entries(JSON.parse(localStorage.mockfs)).filter(([x]) => x.startsWith(k))), start);
const change = (p, path, d) => p.evaluate(async ([path, d]) => { const { doc, updateDoc } = await import('/test/mock/firestore.ts'); await updateDoc(doc({}, path), d); }, [path, d]);
const asLearner = async (ctx, BASE, name) => {
  const p = await ctx.newPage(); await p.goto(`${BASE}/dev.html?as=${name}`);
  await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'))); return p;
};
const lesson = (p, d, id, more) => p.evaluate(({ d, id, more }) => {
  const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/${id}`;
  fs[at] = { ...fs[`classes/${d.classId}/items/${d.itemId}`], title: 'About yesterday', type: 'lesson', order: 95, hidden: false, locked: false, topicId: null, schedule: null, taskCount: 1, ...more };
  fs[`${at}/tasks/${id}-t`] = { kind: 'task', title: 'Yesterday', instructions: 'Complete the sentence.', order: 0, hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Yesterday I ' }, { type: 'gap', attrs: { id: 'g1', answers: ['went'] } }, { type: 'text', text: ' home.' }] }] } };
  fs[`${at}/tasks/${id}-t/private/key`] = { g1: { kind: 'gap', answers: ['went'] } };
  localStorage.mockfs = JSON.stringify(fs);
}, { d, id, more });
const calm = (s, asked) => { const other = s.errors.filter((e) => !asked.test(e)); if (other.length) throw Error(other.join('; ')); s.errors.length = 0; };

async function closedLesson(s, BASE) {
  const { p: T, ctx, demo: d } = s, at = `classes/${d.classId}/items/shut`, answers = `classes/${d.classId}/answers/shut-t_`;
  await lesson(T, d, 'shut');
  const M = await asLearner(ctx, BASE, 'Mia'), gap = M.getByRole('textbox', { name: 'Question 1', exact: true });
  const saved = async () => Object.values(await store(M, answers)).map((a) => a.responses?.g1);
  await M.goto(`${BASE}/learn/shut`); await gap.fill('wen'); await until(M, 'the first word is not saved', async () => (await saved()).includes('wen'));
  // The lesson closes as Mia writes: that last word is turned down.
  await M.evaluate((path) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path, count: 99, code: 'permission-denied' }])), answers);
  await gap.fill('went'); await M.waitForTimeout(1200); await change(T, at, { locked: true });
  const notice = M.locator('.locked-lesson'); await notice.waitFor();
  assert.equal((await notice.innerText()).trim(), 'This lesson is closed for now. Your teacher can open it again. What you wrote last is kept on this device. Come back here when the lesson is open, and we’ll save it.');
  assert.equal(await gap.count(), 0, 'a closed lesson still has a box to write in');
  // It stays through a new visit, and goes in when the lesson opens.
  await M.reload(); await notice.waitFor(); assert.match(await notice.innerText(), /kept on this device/); assert.deepEqual(await saved(), ['wen']);
  if (process.env.SMOKE_SHOT) await M.screenshot({ path: process.env.SMOKE_SHOT });
  await M.evaluate(() => sessionStorage.removeItem('mockfs-faults')); await change(T, at, { locked: false });
  await gap.waitFor(); assert.equal(await gap.inputValue(), 'went'); await until(M, 'the word kept on the device was not saved', async () => (await saved())[0] === 'went');
  // With nothing waiting, it only says the lesson is closed.
  await change(T, at, { locked: true }); await notice.waitFor(); assert.equal((await notice.innerText()).trim(), 'This lesson is closed for now. Your teacher can open it again.');
  calm(s, /permission-denied/); await M.close();
}

async function closedExam(s, BASE) {
  const { p: T, ctx, demo: d } = s, C = `classes/${d.classId}`;
  await T.evaluate(({ C }) => { const fs = JSON.parse(localStorage.mockfs); fs[`${C}/topics/tests`] = { name: 'Tests', order: 9, createdAt: 1, hidden: false, locked: false }; localStorage.mockfs = JSON.stringify(fs); }, { C });
  await lesson(T, d, 'paper', { title: 'Unit test', type: 'exam', exam: { minutes: 30 }, topicId: 'tests' });
  const M = await asLearner(ctx, BASE, 'Mia'), gap = M.getByRole('textbox', { name: 'Question 1', exact: true });
  await M.goto(`${BASE}/learn/paper`); await M.getByRole('button', { name: 'Start the exam' }).click(); await gap.fill('went');
  await until(M, 'the answer is not saved', async () => Object.values(await store(M, `${C}/answers/paper-t_`)).some((a) => a.responses?.g1 === 'went'));

  // Locking it says who is writing. Cancel leaves it as it was.
  await T.goto(`${BASE}/class/${d.classId}`); const row = T.locator('#item-paper'); await row.waitFor();
  const menu = async (name) => { await row.getByRole('button', { name: 'More for Unit test', exact: true }).click(); await T.getByRole('menuitem', { name, exact: true }).click(); };
  const item = async () => (await store(T, `${C}/items/paper`))[`${C}/items/paper`], box = T.locator('[role=alertdialog], [role=dialog]').last();
  await menu(/^Lock/); await box.getByText(/is writing the exam “Unit test” now/).waitFor();
  assert.match((await box.innerText()).replace(/\s+/g, ' '), /^Mia[^.]* is writing the exam “Unit test” now\. Lock it anyway\? They can’t go on while it’s closed\. What they wrote is saved\. Their time keeps running, and when it ends the exam is handed in\./);
  if (process.env.SMOKE_SHOT) await T.screenshot({ path: process.env.SMOKE_SHOT });
  await box.getByRole('button', { name: 'Cancel', exact: true }).click(); assert.equal((await item()).locked, false); assert.ok(await gap.isVisible());
  await menu('Hide from learners'); await box.getByRole('button', { name: 'Hide it', exact: true }).waitFor(); await box.getByRole('button', { name: 'Cancel', exact: true }).click();
  await T.locator('.topic-head, .cw-topic, section').filter({ hasText: 'Tests' }).getByRole('button', { name: /^More for Tests/ }).first().click(); await T.getByRole('menuitem', { name: /^Lock/ }).click();
  await box.getByRole('button', { name: 'Lock it', exact: true }).waitFor(); await box.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal((await store(T, `${C}/topics/tests`))[`${C}/topics/tests`].locked, false);

  await menu(/^Lock/); await box.getByRole('button', { name: 'Lock it', exact: true }).click(); await until(T, 'the exam is not locked', async () => (await item()).locked === true);
  const notice = M.locator('.locked-lesson'); await notice.waitFor();
  assert.match((await notice.innerText()).trim(), /^Your teacher has closed this exam for now\. What you wrote is saved\. Your time is still running: \d+:\d\d\. When it ends, we hand in your exam\.$/);
  // Opened again, Mia goes on where she was.
  await menu('Unlock'); await gap.waitFor(); assert.equal(await gap.inputValue(), 'went');
  // Closed when the time ends: her paper is handed in with what she wrote.
  await menu(/^Lock/); await box.getByRole('button', { name: 'Lock it', exact: true }).click(); await notice.waitFor();
  const run = Object.keys(await store(M, `${C}/examRuns/i_paper_`))[0]; await change(M, run, { startMs: Date.now() - 30 * 60e3 - 2000 });
  await until(M, 'the exam was not handed in when its time ended', async () => !!Object.values(await store(M, run))[0].submittedMs, 40000);
  await until(M, 'the learner is not told that the exam is handed in', async () => /Your exam is handed in\./.test(await notice.innerText()));
  assert.equal(Object.values(await store(M, `${C}/answers/paper-t_`))[0].responses.g1, 'went');
  // Nobody is writing now, so the teacher isn't asked.
  await menu('Unlock'); await until(T, 'not unlocked', async () => (await item()).locked === false); await menu(/^Lock/); await until(T, 'locking an exam nobody is writing should not ask', async () => (await item()).locked === true);
  await M.close();
}

async function whoToWriteTo(s, BASE) {
  const p = s.p, d = await seedPeople(p, BASE);
  const start = (people, title = '') => p.evaluate(async ([people, title]) => {
    const { openChat, addToGroup, chatError } = await import('/src/lib/chat.ts'), me = { key: 'teacher1', name: 'Arda', role: 'teacher' };
    try { return { id: title === '+' ? (await addToGroup({ id: people[0] }, people[1]), 'added') : await openChat(me, people, title) }; } catch (e) { return { says: chatError(e, 'usual') }; }
  }, [people, title]);
  const lena = { key: 't-lena', name: 'Lena Park', role: 'teacher' }, stranger = { key: 'nobody-here', name: 'Sam Lee', role: 'teacher' }, no = 'Sam Lee isn’t one of your learners or colleagues. You can write to your own learners and your colleagues.';
  const { id } = await start([lena, { key: 't-tomas', name: 'Tomás Rivera', role: 'teacher' }], 'Book club'); assert.ok(id);
  assert.deepEqual(await start([lena, stranger], 'Book club'), { says: no }); assert.deepEqual(await start([id, [stranger]], '+'), { says: no });
  // The group is made and grows on screen as before.
  await p.goto(`${BASE}/people?c=${id}`); await p.locator('.chat-head', { hasText: 'Book club' }).waitFor();
  await p.goto(`${BASE}/people?c=${d.miaChat}`); await p.locator('.chat-compose').waitFor();
}
export const closedJourneys = {
  'A lesson closed while a learner writes: they are told, their last words stay on the device and go in when it opens': closedLesson,
  'An exam closed while its time runs: the teacher is told who is writing, and the paper is handed in when the time ends': closedExam,
  'People: groups are made of a teacher’s own learners and colleagues, and a refusal says why': whoToWriteTo,
};
