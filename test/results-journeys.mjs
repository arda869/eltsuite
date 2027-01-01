// Tests, results and the end of a class, as a teacher and two learners meet them. Spread into test/smoke.mjs.
import assert from 'node:assert/strict';

const para = (...content) => ({ type: 'paragraph', content }), text = (t) => ({ type: 'text', text: t }), gap = (id) => ({ type: 'gap', attrs: { id } });
export const GAPS = { title: 'Last weekend', content: ['went', 'saw'].map((_, n) => para(text('Last weekend we '), gap('g' + n), text([' to the sea.', ' a film.'][n]))), key: { g0: { kind: 'gap', answers: ['went'] }, g1: { kind: 'gap', answers: ['saw'] } } };
export const LETTER = { title: 'A message to a friend', content: [{ type: 'writing', attrs: { id: 'w1', points: 10, rubric: 'none', criteria: [], prompt: '' } }], key: { w1: { kind: 'writing' } } };
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) { try { if (await f()) return; } catch (e) { last = e; } } assert.fail(what + (last ? ': ' + last.message : '')); };
const quietly = (s) => s.replace(/\s+/g, ' ').trim();
const store = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
const put = (p, docs) => p.evaluate((docs) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(docs)) fs[k] = { ...fs[k], ...v }; localStorage.mockfs = JSON.stringify(fs); }, docs);
const asTest = (minutes = 45, more = {}) => ({ type: 'exam', exam: { minutes, test: true }, examReleased: false, ...more });
/** The demo class with only these lessons and no answers in it. Its learners: Mia first. */
const clear = (p, d, items) => p.evaluate(({ d, items }) => {
  const fs = JSON.parse(localStorage.mockfs), root = `classes/${d.classId}`, was = fs[`${root}/items/${d.itemId}`];
  for (const k of Object.keys(fs)) if (['answers', 'items', 'topics', 'feedbackChecks', 'attendance'].some((x) => k.startsWith(`${root}/${x}/`))) delete fs[k];
  items.forEach(({ id, type = 'practice', title, tasks, ...more }, order) => {
    fs[`${root}/items/${id}`] = { ...was, type, title, order, topicId: null, hidden: false, locked: false, schedule: null, due: null, taskCount: tasks.length, ...more };
    tasks.forEach((t, n) => { fs[`${root}/items/${id}/tasks/${id}-${n}`] = { kind: 'task', title: t.title, instructions: 'Answer.', order: n, hidden: false, locked: false, content: { type: 'doc', content: t.content } }; fs[`${root}/items/${id}/tasks/${id}-${n}/private/key`] = t.key ?? {}; });
  });
  localStorage.mockfs = JSON.stringify(fs);
  return Object.entries(fs).filter(([k]) => k.startsWith(`${root}/learners/`) && k.split('/').length === 4).map(([k, v]) => ({ id: k.split('/')[3], uid: v.authUid, name: v.displayName, first: v.displayName.split(' ')[0] })).sort((a, b) => (b.name.startsWith('Mia') ? 1 : 0) - (a.name.startsWith('Mia') ? 1 : 0) || a.name.localeCompare(b.name));
}, { d, items });
/** Somebody's test, handed in or still being written (`at` is then null). */
const ran = (p, d, l, itemId, at, answers) => put(p, Object.fromEntries([
  [`classes/${d.classId}/examRuns/i_${itemId}_${l.uid}`, { scope: 'i_' + itemId, uid: l.uid, learnerId: l.id, name: l.name, startMs: (at ?? Date.now()) - 5 * 60000, submittedMs: at }],
  ...(at ? [[`classes/${d.classId}/answers/__exam_${itemId}_${l.uid}`, { learnerUid: l.uid, learnerId: l.id, itemId, taskId: '__exam__', responses: {}, checked: false, examSubmittedMs: at, waiting: true }]] : []),
  ...Object.entries(answers).map(([taskId, responses]) => [`classes/${d.classId}/answers/${taskId}_${l.uid}`, { learnerUid: l.uid, learnerId: l.id, itemId, taskId, responses, checked: false }]),
]));

export const resultsJourneys = ({ session, BASE, axe = async () => {}, A11Y_FOUND }) => {
  const shot = async (p, name) => { if (process.env.PICTURES) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.PICTURES}${name}.png` }); } };
  const learner = async (s, name, size) => { const M = await s.ctx.newPage(); if (size) await M.setViewportSize(size); await M.goto(`${BASE}/dev.html?as=${name}`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 60000 }); return M; };
  const says = async (p, where = 'main') => quietly(await p.locator(where).first().innerText());
  const pane = async (p, d, id) => { await p.goto(`${BASE}/class/${d.classId}/lesson/${id}`); await p.locator('.exam-set').waitFor({ timeout: 60000 }); };
  const reports = async (p, d) => { await p.goto(`${BASE}/class/${d.classId}?tab=reports`); await p.getByRole('tab', { name: /^To mark/ }).waitFor({ timeout: 60000 }); };
  const press = (p) => p.getByRole('button', { name: 'Release the results' }).first().click();
  const box = (p) => p.locator('.ask');
  return {
    'Tests: releasing the results asks first, and says who is still in the test and what is not marked': async (b) => {
      const s = await session(b), { p, demo: d } = s, [mia, ana] = await clear(p, d, [{ id: 'unit', title: 'Unit 4 test', tasks: [GAPS, LETTER], ...asTest() }]), released = async () => (await store(p, `classes/${d.classId}/items/unit`)).examReleased;
      await pane(p, d, 'unit'); await press(p); await until(p, 'nobody has handed in, and it isn’t said', async () => (await says(p, '.ask')).includes('Nobody has handed in yet.')); await shot(p, 'release-nobody-handed-in');
      await box(p).getByRole('button', { name: 'Cancel' }).click(); await p.waitForTimeout(500); assert.ok(!(await released()), 'released without a yes');
      await ran(p, d, mia, 'unit', Date.now() - 60000, { 'unit-0': { g0: 'went', g1: 'watched' }, 'unit-1': { w1: 'Dear Anna, we went to the sea.' } });
      await ran(p, d, ana, 'unit', null, { 'unit-0': { g0: 'went' } });
      await pane(p, d, 'unit'); await p.getByText('2 started · 1 handed in').waitFor(); await press(p);
      await until(p, 'the question doesn’t say who and what', async () => { const t = await says(p, '.ask'); return t.includes('1 learner has handed in.') && t.includes(`${ana.name} is still taking the test`) && t.includes('1 piece of work isn’t marked yet.'); });
      await axe(p, 'The question before the results are released', A11Y_FOUND); await shot(p, 'release-still-writing'); await box(p).getByRole('button', { name: 'Cancel' }).click();
      // The last piece marked: the results are offered where the marking was.
      await ran(p, d, ana, 'unit', Date.now(), { 'unit-0': { g0: 'went', g1: 'saw' } });
      await reports(p, d); await p.getByRole('tab', { name: /^To mark/ }).click(); await p.locator('.rp-marks button').filter({ hasText: 'Unit 4 test' }).first().waitFor(); assert.equal(await p.locator('.rp-ready').count(), 0, 'offered before it is all marked');
      await p.locator('.rp-marks button').filter({ hasText: 'Unit 4 test' }).first().click(); await p.getByLabel(/^Mark, out of/).fill('8'); await p.getByRole('dialog').getByRole('button', { name: 'Done', exact: true }).click();
      await p.locator('.rp-ready', { hasText: 'Unit 4 test is all marked. Learners can’t see the results yet.' }).waitFor(); await axe(p, 'All marked', A11Y_FOUND); await shot(p, 'release-after-marking');
      // The same button on the test's own page, which hides them again too.
      await p.getByRole('tab', { name: 'Results' }).click(); await p.locator('.rp-th', { hasText: 'Unit 4 test' }).click(); await shot(p, 'release-on-the-tests-page'); await press(p);
      await until(p, 'the question is wrong', async () => { const t = await says(p, '.ask'); return t.includes('2 learners have handed in.') && !/still taking|marked yet/.test(t); });
      await box(p).getByRole('button', { name: 'Release the results' }).click(); await p.getByRole('button', { name: 'Results released · hide again' }).waitFor(); assert.ok(await released());
      await until(p, 'Mia’s marks are not on her answer', async () => (await store(p, `classes/${d.classId}/answers/unit-1_${mia.uid}`)).marks?.w1?.score === 8);
      return s;
    },
    'Tests: a right answer put right after the results were hidden again counts in every total': async (b) => {
      const s = await session(b), { p, demo: d } = s, [mia] = await clear(p, d, [{ id: 'unit', title: 'Unit 4 test', tasks: [GAPS], ...asTest(45, { examReleased: true }) }]), C = `classes/${d.classId}`;
      await ran(p, d, mia, 'unit', Date.now() - 60000, { 'unit-0': { g0: 'went', g1: 'watched' } });
      await reports(p, d); await until(p, 'not marked', async () => (await store(p, `${C}/answers/unit-0_${mia.uid}`)).score === 1); await p.locator('.rp-results').getByText('50%').first().waitFor();
      await p.locator('.rp-th', { hasText: 'Unit 4 test' }).click(); await p.getByRole('button', { name: 'Results released · hide again' }).click(); await until(p, 'not hidden', async () => (await store(p, `${C}/examMarks/i_unit_${mia.uid}`)).released === false);
      await p.evaluate(async (c) => { const { doc, setDoc, getFirestore } = await import('/test/mock/firestore.ts'); await setDoc(doc(getFirestore(), 'classes', c, 'items', 'unit', 'tasks', 'unit-0', 'private', 'key'), { g0: { kind: 'gap', answers: ['went'] }, g1: { kind: 'gap', answers: ['saw', 'watched'] } }); }, d.classId);
      await until(p, 'not marked again', async () => (await store(p, `${C}/examMarks/i_unit_${mia.uid}`)).tasks['unit-0'].score === 2);
      await p.getByText('2 / 2').first().waitFor(); await until(p, 'the average is the old one', async () => /Class average 100%/.test(await says(p, '.rp-summary')));
      await p.reload(); await p.getByRole('tab', { name: /^To mark/ }).waitFor({ timeout: 60000 }); await until(p, 'the row has the old total', async () => /100%/.test(await says(p, '.rp-results')) && !/50%/.test(await says(p, '.rp-results')));
      return s;
    },
    'Writing a task: the arrow keys go out of a gap and on into the sentence': async (b) => {
      const s = await session(b), { p, demo: d } = s; await clear(p, d, [{ id: 'typed', title: 'Typed', tasks: [{ title: 'A gap', content: [para(text('Have you '))] }] }]);
      await p.goto(`${BASE}/class/${d.classId}/lesson/typed`); const body = p.locator('.frame-body .task-editor .ProseMirror').first(); await body.waitFor({ timeout: 60000 }); await body.click(); await p.keyboard.press('End');
      await p.keyboard.type('/gap', { delay: 30 }); await p.locator('.slash-float').first().waitFor(); await p.waitForTimeout(600); await p.keyboard.press('Enter'); await p.locator('.gap-node input.gap-in').waitFor(); await p.waitForTimeout(300);
      // Inside the answer the arrows move in it. At its end they go out, either way, and the answer stays as it is.
      await p.keyboard.type('visitd'); await p.keyboard.press('ArrowLeft'); await p.keyboard.type('e'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.type(' Rome?');
      const line = async () => ((await store(p, `classes/${d.classId}/items/typed/tasks/typed-0`)).content.content.flatMap((x) => x.content ?? [])).map((n) => (n.type === 'gap' ? '[gap]' : n.text)).join(''), key = async () => Object.values(await store(p, `classes/${d.classId}/items/typed/tasks/typed-0/private/key`))[0]?.answers;
      await until(p, 'the sentence doesn’t go on after the gap', async () => /^Have you \[gap\] +Rome\?$/.test(await line()) && (await key())?.join() === 'visited');
      await p.locator('.gap-node .gap-chip').click(); await p.locator('.gap-node input.gap-in').waitFor(); await p.waitForTimeout(200); await p.keyboard.press('Home'); await p.keyboard.press('ArrowLeft'); await p.keyboard.type('ever ');
      await until(p, 'the left arrow doesn’t go out before the gap', async () => /^Have you +ever +\[gap\] +Rome\?$/.test(await line()) && (await key())?.join() === 'visited');
      return s;
    },
    'The end of a class: its learners are told, have nothing to do and can still read their work': async (b) => {
      const s = await session(b), { p, demo: d } = s, C = `classes/${d.classId}`, NOTE = { type: 'writing', attrs: { id: 'w1', points: 10, rubric: 'none', criteria: [], prompt: '' } }, LONG = 'Unit 12 The places we visited and the people we met there';
      const [mia] = await clear(p, d, [{ id: 'old', title: LONG, tasks: [GAPS, { title: 'Your message', content: [NOTE], key: LETTER.key }] }, { id: 'part', title: 'Half done', tasks: [GAPS, GAPS] }, { id: 'new', title: 'Not begun', tasks: [GAPS] }, { id: 'unit', title: 'Unit 4 test', tasks: [GAPS], ...asTest(45) }]);
      const base = (itemId, taskId) => ({ learnerUid: mia.uid, learnerId: mia.id, itemId, taskId, updatedAt: { __ts: Date.now() } });
      await put(p, { [`${C}/answers/old-0_${mia.uid}`]: { ...base('old', 'old-0'), responses: { g0: 'went', g1: 'watched' }, checked: true, score: 1, total: 2 },
        [`${C}/answers/old-1_${mia.uid}`]: { ...base('old', 'old-1'), responses: { w1: 'Dear Anna, we went to the sea.' }, checked: true, score: 0, total: 0, marks: { w1: { score: 8, comment: 'Lovely message.', by: 'Kate' } } },
        [`${C}/answers/part-0_${mia.uid}`]: { ...base('part', 'part-0'), responses: { g0: 'went' }, checked: false },
        [`${C}/extraTime/i_unit_${mia.id}`]: { scope: 'i_unit', itemId: 'unit', learnerId: mia.id, percent: 50, minutes: 0 } });
      await put(p, { [`users/${mia.uid}`]: { textSize: 'XL', avatar: 'cat' } });
      const M = await learner(s, 'Mia', { width: 390, height: 844 }), home = async () => { await M.goto(BASE + '/'); await M.getByRole('heading', { name: /^Hello/ }).waitFor({ timeout: 60000 }); };
      // While the class goes on: a test says the learner's own time, and the largest text keeps the page as wide as the phone.
      await home(); await until(M, 'the test doesn’t say the learner’s own time', async () => { const t = await says(M); return t.includes('68 min') && !t.includes('45 min'); });
      await M.locator('.lh-past').scrollIntoViewIfNeeded(); assert.ok(await M.evaluate(() => [...document.querySelectorAll('.lh-card, .todo')].every((x) => x.getBoundingClientRect().right <= innerWidth)), 'the page is wider than the phone'); await shot(M, 'home-phone-long-title');
      // The teacher ends the class, and is told what that does.
      await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: /^Archive/ }).click();
      await until(p, 'the question doesn’t say what learners can do', async () => /can read their lessons, work and feedback, but they can’t answer/.test(await says(p, '.ask'))); await shot(p, 'archive-question'); await p.locator('.ask').getByRole('button', { name: /Archive|Yes/ }).click();
      await until(p, 'not archived', async () => (await store(p, C)).status === 'archived');
      await home(); await M.locator('.lh-over', { hasText: 'This class has ended' }).waitFor(); await M.waitForTimeout(800); await axe(M, 'Home of a class that has ended', A11Y_FOUND); await shot(M, 'home-class-has-ended');
      const t = await says(M); for (const no of ['What’s next', 'To do', 'My words', 'Carry on']) assert.ok(!t.includes(no), no + ' is offered'); assert.ok(t.includes(LONG), 'the work they did is gone');
      // Their work, its marks and its comment; no box to write in, and no Check.
      await M.goto(`${BASE}/learn/old?task=old-1`); await M.getByText('Lovely message.').first().waitFor({ timeout: 60000 }); await M.getByText('This class has ended.').waitFor();
      await M.goto(`${BASE}/learn/part?task=part-0`); await M.getByText('This class has ended.').waitFor({ timeout: 60000 }); await M.locator('.task-frame .gap-input').first().waitFor();
      assert.ok(await M.locator('.task-frame .gap-input').first().isDisabled(), 'an answer can be written'); assert.equal(await M.getByRole('button', { name: /^(Check|Finish anyway|Hand in)/ }).count(), 0); await axe(M, 'A lesson of a class that has ended', A11Y_FOUND); await shot(M, 'lesson-class-has-ended');
      await M.goto(`${BASE}/learn/unit`); await M.getByText('You can’t start this test any more.').waitFor({ timeout: 60000 }); assert.equal(await M.getByRole('button', { name: 'Start the test' }).count(), 0);
      return s;
    },
  };
};
