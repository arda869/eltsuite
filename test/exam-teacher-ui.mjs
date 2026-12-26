// What a teacher types stays where it was put: word formation, key word change and options in a list, and what the
// class page and the marking window say about it afterwards. Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) { try { if (await f()) return; } catch (e) { last = e; } } assert.fail(what + (last ? ': ' + last.message : '')); };
const doc = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
const find = (n, type) => (n?.type === type ? [n] : []).concat((n?.content ?? []).flatMap((c) => find(c, type)));
const para = (...content) => ({ type: 'paragraph', ...(content.length ? { content } : {}) });
const text = (t) => ({ type: 'text', text: t });
/** A lesson in the demo class: the class's look, the tasks and their keys. */
const seed = (p, d, id, { style = 'exam', type = 'lesson', tasks }) => p.evaluate(({ d, id, style, type, tasks }) => {
  const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/${id}`;
  fs[`classes/${d.classId}`].lessonStyle = style;
  fs[at] = { ...fs[`classes/${d.classId}/items/${d.itemId}`], title: 'City life', type, order: 95, hidden: false, locked: false, topicId: null, schedule: null, due: null, taskCount: tasks.length };
  tasks.forEach((t, n) => {
    fs[`${at}/tasks/${id}-${n}`] = { kind: 'task', title: t.title, instructions: 'Answer.', order: n, hidden: false, locked: false, content: { type: 'doc', content: t.content } };
    fs[`${at}/tasks/${id}-${n}/private/key`] = t.key ?? {};
  });
  localStorage.mockfs = JSON.stringify(fs);
}, { d, id, style, type, tasks });
const slash = async (p, words) => {
  await p.keyboard.type('/' + words, { delay: 30 }); await p.locator('.slash-float').first().waitFor();
  await p.waitForTimeout(600); await p.keyboard.press('Enter');
};
const focused = (p) => p.evaluate(() => { const a = document.activeElement; return a?.getAttribute('aria-label') ?? a?.textContent ?? ''; });

async function typedInPlace(s, BASE) {
  const { p, demo: d } = s, at = `classes/${d.classId}/items/typed/tasks/typed-`;
  const list = { type: 'choice', attrs: { id: 'c1', options: ['to find work', 'to study art', 'for the weather'], correct: -1, display: 'radio' } };
  await seed(p, d, 'typed', { tasks: [
    { title: 'Word formation', content: [para(text('The city has a lot of '))] }, { title: 'Key word', content: [para()] },
    { title: 'A list', content: [para(text('Why do people move there? '), list)], key: { c1: { kind: 'mcq', correct: 0 } } }, { title: 'A sound', content: [para()] },
  ] });
  await p.goto(`${BASE}/class/${d.classId}/lesson/typed`);
  const body = p.locator('.frame-body .task-editor .ProseMirror').first(), task = (name) => p.getByText(name, { exact: true }).first().click();
  await body.waitFor(); await body.click(); await p.keyboard.press('End');

  // Word formation: it starts with no word, and the word is typed beside the gap, which stays.
  await slash(p, 'word formation');
  await p.locator('.gap-node input.gap-in').waitFor(); await until(p, 'the new gap is not ready to type in', async () => /Right answers/.test(await focused(p)));
  await p.keyboard.type('pollution');
  const gap = async (n = 0) => find((await doc(p, at + n)).content, 'gap')[0], key = async (n = 0) => doc(p, `${at}${n}/private/key`);
  const stem = p.getByLabel('Word to change, in capitals beside the gap');
  assert.equal(await stem.inputValue(), '', 'a new one starts with a word of its own');
  assert.equal(await stem.getAttribute('placeholder'), 'word to change');
  await stem.click(); await p.keyboard.type('polluted', { delay: 20 }); await p.keyboard.press('Backspace');
  const kept = async (word) => { const g = await gap(), k = await key(); return g?.attrs.stem === word && k[g.attrs.id]?.answers?.[0] === 'pollution'; };
  await until(p, 'the word, the gap or its answer was lost', () => kept('POLLUTE'));
  assert.equal(await stem.evaluate((e) => getComputedStyle(e).textTransform), 'uppercase');
  if (process.env.SMOKE_SHOT) await p.screenshot({ path: process.env.SMOKE_SHOT + '-stem.png' });
  await stem.fill(''); await until(p, 'emptying the word took the gap', () => kept(null)); assert.equal(await stem.count(), 1, 'its place went with the word');
  if (process.env.SMOKE_SHOT) await p.screenshot({ path: process.env.SMOKE_SHOT + '-stem-empty.png' });
  await stem.click(); await p.keyboard.type('pollute'); await p.keyboard.press('Enter'); await p.keyboard.type(' now');
  await until(p, 'the sentence does not go on after the gap', async () => (await kept('POLLUTE')) && / now/.test(JSON.stringify((await doc(p, at + 0)).content)));

  // Key word change: Tab goes from field to field, past the bar that opens over each one.
  await task('Key word'); await p.waitForTimeout(500); await body.click(); await slash(p, 'key word');
  const first = p.locator('.el-win').getByRole('textbox', { name: 'First sentence' });
  await first.click(); await p.keyboard.type('This is my first time in London.');
  await p.keyboard.press('Tab'); await p.keyboard.type('never'); await p.keyboard.press('Tab'); await p.keyboard.type('I'); await p.keyboard.press('Tab'); await p.keyboard.type('have never been');
  const data = async () => find((await doc(p, at + 1)).content, 'pq')[0]?.attrs.data ?? {};
  await until(p, 'what was typed after Tab was lost', async () => { const x = await data(); return x.first === 'This is my first time in London.' && x.keyWord === 'NEVER' && x.before === 'I'; }).catch(async (e) => assert.fail(e.message + JSON.stringify(await data())));
  // The bar is still in reach of the keyboard: Alt+F10, the arrows, and Escape back to the words.
  await first.click(); await p.keyboard.press('Alt+F10'); await until(p, 'the keyboard is not at Bold', async () => (await focused(p)) === 'Bold');
  await p.keyboard.press('ArrowRight'); await until(p, 'the keyboard is not at Italic', async () => (await focused(p)) === 'Italic');
  await p.keyboard.press('Escape'); await until(p, 'the keyboard is not at First sentence', async () => (await focused(p)) === 'First sentence');
  await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab'); await until(p, 'Shift+Tab does not come back', async () => (await focused(p)) === 'First sentence');

  // Options in a list: letters in Exam Prep, as on paper, and circles in the other looks. The hint says which.
  const mark = (el) => { const c = getComputedStyle(el, '::before'); return c.textTransform === 'uppercase' ? c.content.toUpperCase() : c.content; }, hint = p.locator('.el-win .el-hint', { hasText: 'to mark it correct' });
  // At rest the task is as learners see it: a click on an option opens it, once the editor is ready.
  const choose = () => until(p, 'the options do not open', async () => { await p.getByText('to study art', { exact: true }).filter({ visible: true }).first().click({ force: true, timeout: 3000 }); await hint.waitFor({ timeout: 3000 }); return true; }, 60000);
  await task('A list'); await p.waitForTimeout(500); await choose();
  assert.match(await hint.innerText(), /Click the letter beside/);
  assert.deepEqual(await p.locator('.choice-chip.is-editing .c-radio').evaluateAll((l) => l.map((e) => getComputedStyle(e, '::before').content)), ['"a"', '"b"', '"c"']);
  if (process.env.SMOKE_SHOT) await p.screenshot({ path: process.env.SMOKE_SHOT + '-list.png' });

  // “/sound” is a recording, not the chart of sounds.
  await task('A sound'); await p.waitForTimeout(500); await body.click(); await slash(p, 'sound');
  await until(p, '/sound did not add a sound', async () => find((await doc(p, at + 3)).content, 'media').length === 1 || await p.getByText('Add a recording or video').count() > 0);
  assert.equal(await p.locator('.ph-chart').count(), 0);

  const M = await s.ctx.newPage(); await M.goto(`${BASE}/dev.html?as=Mia`);
  await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await M.goto(`${BASE}/learn/typed?task=typed-2`); await M.locator('.stacked-choice .opt').nth(2).waitFor();
  assert.equal(await M.locator('.stacked-choice .radio').first().evaluate(mark), '"A"');
  await M.locator('.stacked-choice .opt').first().click();
  if (process.env.SMOKE_SHOT) await M.screenshot({ path: process.env.SMOKE_SHOT + '-learner.png' });
  await p.evaluate((c) => { const fs = JSON.parse(localStorage.mockfs); fs['classes/' + c].lessonStyle = 'adult'; localStorage.mockfs = JSON.stringify(fs); }, d.classId);
  await M.reload(); await M.locator('.stacked-choice .radio').first().waitFor();
  assert.equal(await M.locator('.stacked-choice .radio').first().evaluate(mark), 'none', 'the other looks keep their circles');
  await p.goto(`${BASE}/class/${d.classId}/lesson/typed?task=typed-2`); await task('A list'); await p.waitForTimeout(500);
  await choose(); assert.match(await hint.innerText(), /Click the circle beside/);
}

async function sameFigure(s, BASE) {
  const { p, demo: d } = s, sealed = (id, kind, instruction = '') => ({ type: 'communicativeActivity', attrs: { id, kind, instruction, sealed: true }, content: [] });
  const gap = (id) => ({ type: 'gap', attrs: { id, answers: [] } }), right = (a) => ({ kind: 'gap', answers: [a] });
  await seed(p, d, 'done', { type: 'practice', tasks: [
    { title: 'One gap', content: [para(gap('a'))], key: { a: right('x') } },
    { title: 'Two gaps', content: [para(gap('b'), text(' and '), gap('c')), sealed('t1', 'speaking'), sealed('b1', 'board', 'Play in pairs.')], key: { b: right('x'), c: right('y') } },
    { title: 'A letter', content: [{ type: 'writing', attrs: { id: 'w', points: 5, prompt: 'Write to Sam.' } }, sealed('t2', 'speaking')], key: { w: { kind: 'writing', model: '' } } },
  ] });
  await p.evaluate(({ d }) => {
    const fs = JSON.parse(localStorage.mockfs), root = `classes/${d.classId}`;
    const [key, mia] = Object.entries(fs).find(([k, v]) => k.startsWith(root + '/learners/') && k.split('/').length === 4 && v.displayName?.startsWith('Mia'));
    for (const k of Object.keys(fs)) if (k.startsWith(root + '/answers/')) delete fs[k];
    const put = (n, more) => { fs[`${root}/answers/done-${n}_${mia.authUid}`] = { learnerUid: mia.authUid, learnerId: key.split('/').pop(), itemId: 'done', taskId: 'done-' + n, checked: true, submittedAt: Date.now() - 1000, updatedAt: Date.now() - 1000 + n, ...more }; };
    put(0, { responses: { a: 'x' }, score: 1, total: 1 }); put(1, { responses: { b: 'x', c: 'z' }, score: 1, total: 2 }); put(2, { responses: { w: 'Hi Sam, my town is small.' }, score: 0, total: 0, toMark: ['w'], waiting: true });
    // A class whose only work is self-practice.
    fs['classes/evening'] = { ...fs[root], name: 'Evening class', classCode: 'EVE-111', learnerCount: 0 };
    fs['classes/evening/items/i'] = { type: 'practice', title: 'At home', order: 0, hidden: true, locked: false, taskCount: 1, createdAt: Date.now() };
    localStorage.mockfs = JSON.stringify(fs);
  }, { d });

  // Two of three right: 67%, wherever it is shown (not the middle of 100% and 50%).
  await p.goto(`${BASE}/classes`);
  const line = p.locator('.ch-act a', { hasText: 'City life' }); await line.locator('.ch-pct').waitFor();
  assert.equal(await line.locator('.ch-pct').innerText(), '67%');
  const card = p.locator('.ch-card', { hasText: 'Evening class' }); await card.waitFor();
  await until(p, 'a class with self-practice says it is empty', async () => (await card.locator('.ch-card-next').innerText()) === '1 self-practice');
  await p.goto(`${BASE}/class/${d.classId}?tab=reports`);
  const cell = p.getByRole('button', { name: /answers in “City life”/ }); await cell.waitFor(); assert.match(await cell.innerText(), /67%/);

  // Her work: no timer, and another activity only by its name.
  await cell.click(); const win = p.getByRole('dialog'); await win.locator('.detail-body').waitFor();
  const all = async () => { let words = ''; for (let i = 0; i < 3; i++) { await p.waitForTimeout(600); words += await win.innerText(); const next = win.getByRole('button', { name: 'Next', exact: true }); if (!await next.count()) break; await next.click(); } return words; };
  const words = await all(); assert.match(words, /Play in pairs\./); assert.match(words, /Hi Sam/);
  assert.doesNotMatch(words, /Save this activity|TIMER/i);
  await p.goto(`${BASE}/class/${d.classId}?tab=reports`); await p.getByRole('tab', { name: /^To mark/ }).click();
  await p.locator('.rp-marks button').first().click(); await win.locator('.mark-box').waitFor();
  assert.doesNotMatch(await win.innerText(), /Save this activity|TIMER/i); assert.equal(await win.locator('.detail-body').count(), 0, 'writing with a timer beside it shows once');
  if (process.env.SMOKE_SHOT) await p.screenshot({ path: process.env.SMOKE_SHOT + '-mark.png' });
}

export const examTeacherJourneys = {
  'Lesson editor: the word beside a gap, key words, lists and a sound are typed where they are, and Tab loses nothing': typedInPlace,
  'Classes and Reports give one figure for a result, a class with self-practice isn’t empty, and marking shows no timer': sameFigure,
};
