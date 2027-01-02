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
    'Tests: a test set for one learner is on that learner’s Home and on nobody else’s': async (b) => {
      const s = await session(b), { p, demo: d } = s, due = Date.now() + 30 * 3600e3, [mia, ken] = await clear(p, d, [{ id: 'unit', title: 'Unit 4 test', tasks: [GAPS, LETTER], due, ...asTest() }, { id: 'all', title: 'For everyone', tasks: [GAPS] }]), I = `classes/${d.classId}/items/unit`;
      const set = (to) => p.evaluate(({ I, to }) => { const fs = JSON.parse(localStorage.mockfs); for (const n of [0, 1]) { const k = `${I}/tasks/unit-${n}`, body = fs[k].content ?? fs[`${k}/private/body`].content; if (to) { fs[`${k}/private/body`] = { content: body }; fs[k] = { ...fs[k], content: null, restricted: true, allowed: to }; } else fs[k] = { ...fs[k], content: body, restricted: false, allowed: null }; } localStorage.mockfs = JSON.stringify(fs); }, { I, to });
      await set([ken.id]); await p.goto(`${BASE}/class/${d.classId}/lesson/unit`); await until(p, 'the lesson doesn’t say who it is for', async () => JSON.stringify((await store(p, I)).work?.only) === JSON.stringify([ken.id]));
      // The teacher: nobody waits for the others.
      await reports(p, d); await until(p, 'no results page', async () => /For everyone|No results yet|Nobody/.test(await says(p))); await p.goto(`${BASE}/class/${d.classId}`); await until(p, 'it counts the whole class', async () => /Unit 4 test.{0,80}0 of 1 done/.test(await says(p)));
      const home = async (name, yes) => {
        const M = await learner(s, name); await M.goto(`${BASE}/`); await M.getByText('For everyone').first().waitFor({ timeout: 60000 }).catch(() => {}); await M.getByRole('tab', { name: 'Self-practice' }).or(M.getByRole('button', { name: 'Self-practice', exact: true })).first().click().catch(() => {}); await M.waitForTimeout(800);
        const later = M.getByRole('dialog').getByRole('button', { name: 'Later' }); await later.click({ timeout: 4000 }).catch(() => {}); const t = await says(M); assert.ok(t.includes('For everyone'), `${name} has no self-practice at all`); assert.equal(t.includes('Unit 4 test'), yes, `${name}: ${t.slice(0, 600)}`); if (yes !== (name === 'Mia')) await shot(M, `test-for-one-${yes ? 'theirs' : 'others'}`); return M;
      };
      await (await home(ken.first, true)).close(); const M = await home('Mia', false);
      // Opened by its address, it says so.
      await M.goto(`${BASE}/learn/unit`); await M.getByText('There is nothing for you to do here.').waitFor({ timeout: 60000 }); assert.equal(await M.getByText('hasn’t added tasks').count(), 0); await M.close();
      // Set for everyone again: it is there.
      await set(null); await p.goto(`${BASE}/class/${d.classId}/lesson/unit`); await until(p, 'it still says it is for one', async () => !(await store(p, I)).work?.only); await (await home('Mia', true)).close(); return s;
    },
    'Tests: after a reload a learner goes on in the part they were in, and the teacher goes from who handed in to the results': async (b) => {
      const s = await session(b), { p, demo: d } = s, [mia] = await clear(p, d, [{ id: 'unit', title: 'Unit 4 test', tasks: [GAPS, { ...GAPS, title: 'The weekend before' }, LETTER], due: +new Date('2027-05-06T23:59'), ...asTest() }]), run = async () => store(p, `classes/${d.classId}/examRuns/i_unit_${mia.uid}`);
      const M = await learner(s, 'Mia'), part = async () => quietly(await M.locator('.task-row.on, [aria-current="step"], [aria-current="true"], [aria-current="page"]').first().innerText()), clock = async () => { const [m, sec] = (await M.locator('.exam-clock, .exam-timer, [role=timer]').first().innerText()).match(/(\d+):(\d+)/).slice(1).map(Number); return m * 60 + sec; };
      await M.goto(`${BASE}/learn/unit`); await M.getByRole('button', { name: 'Start the test' }).click({ timeout: 60000 }); await M.locator('.gap-input').first().fill('went'); const began = (await run()).startMs;
      await M.getByRole('button', { name: /A message to a friend/ }).first().click(); const words = M.locator('textarea, .writing-box [contenteditable=true]').first(); await words.click(); await M.keyboard.type('Dear Anna, we went to the sea.'); const left = await clock();
      // At once, before anything has had time to be saved by itself.
      await M.reload(); await words.waitFor({ timeout: 60000 }); await until(M, 'another part is open', async () => (await part()).includes('A message to a friend')); await until(M, 'the words are lost', async () => /Dear Anna, we went to the sea\./.test(await words.evaluate((x) => x.value ?? x.innerText)));
      const now = await clock(); assert.ok(now <= left && now > left - 90, `the clock: ${left}, then ${now}`); assert.equal((await run()).startMs, began); await shot(M, 'test-goes-on-after-a-reload');
      await M.getByRole('button', { name: /Last weekend/ }).first().click(); await until(M, 'the first part lost its answer', async () => (await M.locator('.gap-input').first().inputValue()) === 'went');
      await put(p, { [`classes/${d.classId}/examRuns/i_unit_${mia.uid}`]: { submittedMs: Date.now() } }); await M.close();
      // The teacher: “1 handed in” opens the results of this test.
      await pane(p, d, 'unit'); const link = p.getByRole('link', { name: '1 handed in' }); await link.scrollIntoViewIfNeeded(); await shot(p, 'handed-in-is-a-link'); await link.click(); await p.waitForURL(/tab=reports&item=unit/); await until(p, 'not the results of the test', async () => /of \d+ handed in the test/.test(await says(p)));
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
    'Writing a task: words typed under the last question have a line of their own, wherever the click under it was': async (b) => {
      const s = await session(b), { p, demo: d } = s, long = para(text('Rosa decided to live without plastic for a year. '.repeat(9))), at = `classes/${d.classId}/items/typed/tasks/typed-0`;
      await p.setViewportSize({ width: 1366, height: 768 }); await clear(p, d, [{ id: 'typed', title: 'Typed', tasks: [{ title: 'True or false', content: [long, para(text('Her husband liked the plan.'))] }] }]);
      await p.goto(`${BASE}/class/${d.classId}/lesson/typed`); const body = p.locator('.frame-body .task-editor .ProseMirror').first(), ask = p.locator('.frame-body .task-editor .ask-here').last(); await body.waitFor({ timeout: 60000 }); await body.locator('p').last().click(); await p.locator('.frame-body .task-editor .ProseMirror-focused').waitFor();
      const question = async () => { await p.keyboard.type('/not given', { delay: 30 }); await p.locator('.slash-float').first().waitFor(); await p.waitForTimeout(600); await p.keyboard.press('Enter'); await ask.waitFor(); await p.waitForTimeout(800); };
      const lines = async () => (await store(p, at)).content.content.map((x) => (x.content ?? []).map((n) => n.text ?? `[${n.type}]`).join('')).slice(1);
      // In the space under the options, which is still the question's own.
      await question(); let box = await ask.boundingBox(); await p.mouse.click(box.x + 300, box.y + box.height - 4); await p.keyboard.type('She told her friends.');
      await until(p, 'the words join the question’s line, or are lost', async () => (await lines()).slice(0, 3).join('|') === 'Her husband liked the plan.|[choice]|She told her friends.');
      // In the card's empty space, under its last line.
      await p.keyboard.press('Enter'); await question(); await shot(p, 'under-the-last-question'); const card = await p.locator('.frame-body').first().boundingBox(); await p.mouse.click(card.x + 300, card.y + card.height - 3); await p.keyboard.type('They laughed.');
      await until(p, 'the words in the empty space are lost: ' + JSON.stringify(await lines()), async () => (await lines()).slice(-3).join('|') === '[choice]|They laughed.|');
      if (s.errors.length) throw Error(s.errors.join('; ')); return s;
    },
    'Writing a task: a true, false or not given question stays one when its answer is marked': async (b) => {
      const s = await session(b), { p, demo: d } = s; await p.setViewportSize({ width: 1366, height: 900 }); await clear(p, d, [{ id: 'typed', title: 'Typed', tasks: [{ title: 'True or false', content: [para(text('Her husband liked the plan.'))] }] }]);
      await p.goto(`${BASE}/class/${d.classId}/lesson/typed`); const body = p.locator('.frame-body .task-editor .ProseMirror').first(); await body.waitFor({ timeout: 60000 }); await body.locator('p').last().click(); await p.locator('.frame-body .task-editor .ProseMirror-focused').waitFor(); await p.keyboard.press('End');
      await p.keyboard.type('/not given', { delay: 30 }); await p.locator('.slash-float').first().waitFor(); await p.waitForTimeout(600); await p.keyboard.press('Enter'); const pane = p.locator('.task-side, .sh-right').first(), as = pane.getByLabel('Show as', { exact: true }), says = async (t) => until(p, `Show as isn’t ${t}`, async () => new RegExp(`^${t}$`, 'i').test(quietly(await as.evaluate((e) => e.value !== undefined && e.options ? e.options[e.selectedIndex].text : e.innerText))));
      await says('True, false or not given'); await pane.getByLabel('Mark the answer', { exact: true }).click(); await p.getByRole('option', { name: 'False', exact: true }).click(); await p.waitForTimeout(500); await says('True, false or not given'); await shot(p, 'not-given-marked');
      // Another kind keeps the answer.
      await as.click(); await p.getByRole('option', { name: 'True or false', exact: true }).click(); await says('True or false');
      const at = `classes/${d.classId}/items/typed/tasks/typed-0`; await until(p, 'the answer is lost', async () => /\["True","False"(,"")?\]/.test(JSON.stringify((await store(p, at)).content)) && Object.values(await store(p, at + '/private/key')).some((k) => k.correct === 1));
      return s;
    },
    'Writing a task: Undo is one list for the whole task, with what was typed in an option': async (b) => {
      const s = await session(b), { p, demo: d } = s; await p.setViewportSize({ width: 1366, height: 900 }); await clear(p, d, [{ id: 'typed', title: 'Typed', tasks: [{ title: 'Soup', content: [para(text('What did they have?'), { type: 'choice', attrs: { id: 'c1', display: 'radio', options: ['tea', 'coffee'], correct: 0 } })] }] }]);
      await p.goto(`${BASE}/class/${d.classId}/lesson/typed`); const body = p.locator('.frame-body .task-editor .ProseMirror').first(); await body.waitFor({ timeout: 60000 });
      const now = () => body.evaluate((e) => { let o = ''; e.editor.state.doc.descendants((n) => { if (n.type.name === 'choice') o = n.attrs.options.join(','); }); return e.editor.state.doc.textContent.trim() + ' ' + o; }), is = (t, why) => until(p, `${why}, not ${t}`, async () => (await now()) === t), undo = p.getByRole('button', { name: 'Undo', exact: true });
      await body.locator('p').first().click({ position: { x: 20, y: 8 } }); await p.locator('.frame-body .task-editor .ProseMirror-focused').waitFor(); await p.keyboard.press('Home'); await p.keyboard.type('So: '); await is('So: What did they have? tea,coffee', 'typing in the sentence'); await p.waitForTimeout(700);
      await body.locator('.choice-node').getByText('tea', { exact: true }).click(); const field = body.locator('.choice-node [contenteditable="true"]').first(); await field.waitFor(); await p.waitForTimeout(400); await p.keyboard.press('End'); await p.keyboard.type(' and cake'); await is('So: What did they have? tea and cake,coffee', 'typing in the option'); await p.waitForTimeout(700);
      // From inside the option: its words first, then the sentence. Then all of it again.
      await p.keyboard.press('Control+z'); await is('So: What did they have? tea,coffee', 'Undo in the option'); await undo.waitFor(); assert.equal(await undo.isDisabled(), false, 'Undo is off with more to take back');
      await p.keyboard.press('Control+z'); await is('What did they have? tea,coffee', 'Undo goes on past the option');
      await p.keyboard.press('Control+y'); await p.keyboard.press('Control+y'); await is('So: What did they have? tea and cake,coffee', 'Redo');
      // The button, and a click outside before the keys: the same list.
      await undo.click(); await is('So: What did they have? tea,coffee', 'the Undo button'); await body.locator('p').first().click({ position: { x: 20, y: 8 } }); await p.keyboard.press('Control+z'); await is('What did they have? tea,coffee', 'Undo after a click outside');
      if (s.errors.length) throw Error(s.errors.join('; ')); return s;
    },
    'Marking: short and long forms are both right in a gap, what was marked before stays, and a teacher can turn it off': async (b) => {
      const s = await session(b), { p, demo: d } = s, C = `classes/${d.classId}`, FORMS = { title: 'At home', content: [para(gap('g0'), text(' been to Rome.')), para(text('I '), gap('g1'), text(' like it.'))], key: { g0: { kind: 'gap', answers: ['She has'] }, g1: { kind: 'gap', answers: ['don’t'] } } };
      const [mia, ana] = await clear(p, d, [{ id: 'forms', title: 'Short forms', tasks: [FORMS] }]), answer = (l) => store(p, `${C}/answers/forms-0_${l.uid}`);
      // Ana’s work was checked before both counted: her result says nothing of it.
      await put(p, { [`${C}/answers/forms-0_${ana.uid}`]: { learnerUid: ana.uid, learnerId: ana.id, itemId: 'forms', taskId: 'forms-0', responses: { g0: 'She’s', g1: 'don’t' }, checked: true, score: 1, total: 2, toMark: [], ungradedIds: [], submittedAt: Date.now() - 86400000, attempts: 1 } });
      const M = await learner(s, 'Mia'); await M.goto(`${BASE}/learn/forms`); const gaps = M.locator('.task-frame .gap-input'); await gaps.first().waitFor({ timeout: 60000 }); await gaps.nth(0).fill('She’s'); await gaps.nth(1).fill('do not');
      await M.getByRole('button', { name: /^Check/ }).first().click(); await until(p, 'the other form is wrong', async () => { const a = await answer(mia); return a.checked && a.score === 2; }); await until(M, 'not shown as right', async () => /Both right|2 of 2|2 \/ 2/.test(await says(M))); await shot(M, 'short-forms-both-right');
      // The answers are changed: everyone is marked again, and her “She’s” stays as it was.
      await p.evaluate(async (c) => { const { doc, updateDoc, getFirestore } = await import('/test/mock/firestore.ts'); await updateDoc(doc(getFirestore(), c, 'items', 'forms', 'tasks', 'forms-0', 'private', 'key'), { 'g1.answers': ['don’t', 'really'] }); }, C);
      await p.waitForTimeout(4000); assert.equal((await answer(ana)).score, 1, 'a result from before changed by itself'); assert.equal((await answer(mia)).score, 2);
      const A = await learner(s, ana.name.split(' ')[0]); await A.goto(`${BASE}/learn/forms`); await A.getByText(/of 2 right/).first().waitFor({ timeout: 60000 }); await until(A, 'her page says another score than the results', async () => /1 of 2|One right/i.test(await says(A))); await A.close();
      // The task’s settings: off, and only the form in the answer is right.
      await p.goto(`${BASE}/class/${d.classId}/lesson/forms`); const both = p.getByRole('checkbox', { name: 'Short and long forms are both right' }); await both.waitFor({ timeout: 60000 }); assert.ok(await both.isChecked()); await both.click();
      await p.getByText('Only the form in your answer is right.').waitFor(); await shot(p, 'short-forms-setting'); await until(p, 'not kept', async () => (await store(p, `${C}/items/forms/tasks/forms-0/private/key`)).g0?.exact === true);
      await until(p, 'not marked again', async () => (await answer(mia)).score === 0); assert.ok(!JSON.stringify((await store(p, `${C}/items/forms/tasks/forms-0`)).content).includes('exactForms'), 'learners’ copy says so');
      return s;
    },
    'Reports: a wrong answer that is right too is accepted for everyone, and Undo takes it back': async (b) => {
      const s = await session(b), { p, demo: d } = s, C = `classes/${d.classId}`, people = await clear(p, d, [{ id: 'trip', title: 'Last weekend', tasks: [GAPS] }]), [mia, ana, third] = people;
      const answer = (l) => store(p, `${C}/answers/trip-0_${l.uid}`), mine = (l, g1, score) => [`${C}/answers/trip-0_${l.uid}`, { learnerUid: l.uid, learnerId: l.id, itemId: 'trip', taskId: 'trip-0', responses: { g0: 'went', g1 }, checked: true, score, total: 2, toMark: [], ungradedIds: [], submittedAt: Date.now(), attempts: 1 }];
      await put(p, Object.fromEntries([mine(mia, 'watched', 1), mine(ana, 'Watched', 1), ...(third ? [mine(third, 'looked', 1)] : [])]));
      // While the server marks again, long enough here to look at: every old number makes way, for the teacher and the learner.
      await p.evaluate(() => { localStorage['mock.remarkMs'] = '7000'; });
      const page = () => p.evaluate(() => ({ average: document.querySelector('.rp-summary strong[role=status]')?.textContent, rows: Object.fromEntries([...document.querySelectorAll('.rp-table tbody tr')].map((r) => [r.cells[0].innerText.trim(), r.cells[3].innerText.trim()])), download: document.querySelector('.rp-dl .btn')?.innerText.trim() }));
      const counted = (...scores) => { const sum = scores.reduce((x, y) => x + y, 0) / (2 * scores.length); return { average: `${Math.round(sum * 100)}%`, rows: people.slice(0, scores.length).map((l, i) => [l.name, `${scores[i]} / 2 · ${scores[i] * 50}%`]) }; };
      const same = async (want, when) => { await until(p, `${when}: the page doesn’t say ${want.average}`, async () => { const got = await page(); return got.average === want.average && want.rows.every(([n, x]) => Object.entries(got.rows).find(([k]) => k.startsWith(n))?.[1] === x) && got.download === 'Download'; });
        // The file says what the page says.
        await p.locator('.rp-dl .btn').click(); const [got] = await Promise.all([p.waitForEvent('download'), p.getByRole('menuitem', { name: 'CSV' }).click()]), { readFileSync } = await import('node:fs'), file = readFileSync(await got.path(), 'utf8');
        for (const [n, x] of want.rows) { const line = file.split('\n').find((l) => l.startsWith(n)) ?? ''; assert.ok(line.includes(x.split(' · ')[0]) && line.includes(x.split(' · ')[1]), `${when}, the file: ${line}`); } if (/average/i.test(file)) assert.ok(file.includes(want.average), `${when}, the file’s average: ${file}`); };
      const working = async (when) => { await until(p, `${when}: old scores stand there`, async () => { const got = await page(); return got.average === 'Marking again…' && got.download === 'Marking again…' && people.slice(0, third ? 3 : 2).every((l) => Object.entries(got.rows).find(([k]) => k.startsWith(l.name))?.[1] === 'Marking again…'); }); };
      const M = await learner(s, 'Mia'), H = await learner(s, 'Mia'); await M.goto(`${BASE}/learn/trip`); await M.getByText(/of 2 right/).first().waitFor({ timeout: 60000 }); await put(p, { [`users/${mia.uid}`]: { avatar: 'cat' } }); await H.goto(BASE + '/'); await H.getByRole('tab', { name: /^Self-practice/ }).or(H.getByRole('button', { name: /^Self-practice/ })).first().click(); const last = (x) => until(H, `Home doesn’t say ${x}`, async () => (await says(H)).includes(x)).catch(async (e) => { throw Error(`${e.message}: ${(await says(H)).slice(0, 600)}`); }), foot = (x) => until(M, `the lesson doesn’t say ${x}`, async () => x.test(await says(M)));
      await last('Last: 50%'); await foot(/1 of 2|One right/i); const old = third ? [1, 1, 1] : [1, 1], better = third ? [2, 2, 1] : [2, 2];
      await reports(p, d); await p.getByRole('tab', { name: 'Results' }).click(); await p.locator('.rp-th', { hasText: 'Last weekend' }).click();
      const accept = p.getByRole('button', { name: /^Accept “watched” as a right answer$/i }); await accept.waitFor({ timeout: 30000 }); await same(counted(...old), 'before'); await axe(p, 'Accept this answer', A11Y_FOUND); await shot(p, 'accept-this-answer'); await accept.click();
      const toast = p.locator('.undo-toast', { hasText: 'is a right answer now. The 2 learners who wrote it get the point.' }); await toast.waitFor(); await toast.hover();
      await working('after Accept'); await shot(p, 'accept-marking-again'); await last('Marking again…'); await foot(/Both right|2 of 2/i);
      await until(p, 'not marked again', async () => (await answer(mia)).score === 2 && (await answer(ana)).score === 2 && (!third || (await answer(third)).score === 1)); await same(counted(...better), 'after Accept'); await accept.waitFor({ state: 'detached' }); { const g = (await store(p, `${C}/items/trip/tasks/trip-0/private/key`)).g1; assert.deepEqual([g.answers, g.also], [['saw', 'watched'], ['watched']], 'it isn’t kept apart from the answers as written'); } await toast.hover(); await shot(p, 'accept-with-undo'); await last('Last: 100%');
      await p.locator('.undo-toast').getByRole('button', { name: 'Undo' }).click(); await working('after Undo'); await until(p, 'Undo doesn’t take it back', async () => (await answer(mia)).score === 1 && (await store(p, `${C}/items/trip/tasks/trip-0/private/key`)).g1.answers.join() === 'saw'); await same(counted(...old), 'after Undo'); await last('Last: 50%'); await foot(/1 of 2|One right/i);
      // Undone before the server has begun: the last change is the one that counts.
      await accept.click(); await toast.waitFor(); await working('the second time'); await p.locator('.undo-toast').getByRole('button', { name: 'Undo' }).click(); await p.waitForTimeout(9000); await same(counted(...old), 'undone at once'); assert.deepEqual((await store(p, `${C}/items/trip`)).remarking ?? {}, {}); await p.evaluate(() => { localStorage.removeItem('mock.remarkMs'); });
      // The same from one learner’s work.
      await accept.waitFor(); await p.getByRole('button', { name: new RegExp(`^${mia.name}’s answers`) }).first().click().catch(() => {});
      const box = p.getByRole('dialog'); await box.getByText('Is one of these right too?').waitFor(); await shot(p, 'accept-in-the-learners-work'); await box.getByRole('button', { name: 'Accept “watched” as a right answer' }).click(); await box.getByText('2 of 2 right').waitFor(); await until(p, 'not marked again', async () => (await answer(mia)).score === 2);
      return s;
    },
    'Settings: Download my work has the files, the lessons and the marks, from an archived class too': async (b) => {
      const s = await session(b), { p, demo: d } = s, C = `classes/${d.classId}`, [mia] = await clear(p, d, [{ id: 'trip', title: 'Last weekend', tasks: [GAPS] }]);
      await put(p, { [C]: { status: 'archived' }, [`${C}/answers/trip-0_${mia.uid}`]: { learnerUid: mia.uid, learnerId: mia.id, itemId: 'trip', taskId: 'trip-0', responses: { g0: 'went', g1: 'saw' }, checked: true, score: 2, total: 2, submittedAt: Date.now() } });
      await p.goto(`${BASE}/settings#set-account`); const row = p.locator('.set-row', { hasText: 'Download my work' }); await row.waitFor({ timeout: 60000 }); await row.scrollIntoViewIfNeeded(); await axe(p, 'Settings with Download my work', A11Y_FOUND); await shot(p, 'download-my-work');
      await p.getByRole('button', { name: 'Delete…' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Download my work' }).waitFor(); await shot(p, 'delete-account-download-first'); await p.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
      const [got] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), row.getByRole('button', { name: 'Download' }).click()]), { unzipSync } = await import('fflate'), { readFileSync } = await import('node:fs');
      const names = Object.keys(unzipSync(new Uint8Array(readFileSync(await got.path())))); assert.ok(names.some((n) => /^Archived classes\/[^/]+\/Marks\.xlsx$/.test(n)), names.join()); assert.ok(names.some((n) => /^Archived classes\/[^/]+\/(.+\/)?Last weekend.*\.docx$/.test(n)), names.join());
      return s;
    },
    'A class: the card about a copy stands clear of the lessons’ menus': async (b) => {
      const s = await session(b), { p, demo: d } = s, C = `classes/${d.classId}`; await clear(p, d, Array.from({ length: 12 }, (_, n) => ({ id: 'l' + n, title: 'Lesson ' + (n + 1), tasks: [GAPS] })));
      await p.evaluate((c) => { const fs = JSON.parse(localStorage.mockfs); fs['classes/tuesday'] = { ...fs[c], name: 'Tuesday group', classCode: 'ONLY01' }; localStorage.mockfs = JSON.stringify(fs); }, C);
      await p.goto(`${BASE}/class/${d.classId}`); const menus = p.locator('.cw-row').getByRole('button', { name: /^(More|Lesson) |actions|options|menu/i }); await p.getByText('Lesson 1', { exact: true }).first().waitFor({ timeout: 60000 });
      await p.getByText('Lesson 1', { exact: true }).first().click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Copy to another class…' }).click(); const win = p.getByRole('dialog'); await win.getByRole('radio', { name: /Tuesday group/ }).or(win.getByText('Tuesday group')).first().click(); await win.getByRole('button', { name: 'Copy', exact: true }).click();
      await p.locator('.fj li[data-state="done"]').waitFor({ timeout: 30000 }); await p.waitForTimeout(400); const card = await p.locator('.fj').boundingBox(); assert.ok(await menus.count() >= 12, 'no menus found: ' + await menus.count());
      for (const m of await menus.all()) { const x = await m.boundingBox(); assert.ok(!x || x.x >= card.x + card.width || x.x + x.width <= card.x || x.y >= card.y + card.height || x.y + x.height <= card.y, 'the card is over a lesson’s menu'); }
      await shot(p, 'copy-card-clear-of-the-menus'); return s;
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
      const DECK = { setId: 'deck-trip', title: 'Words for a trip', cfg: { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' }, cards: [['ticket', 'what you buy before a trip'], ['platform', 'where you wait for a train']].map(([word, meaning], i) => ({ id: 'c' + i, order: i, f: { word, meaning } })), copiedAt: Date.now() };
      await put(p, { [`${C}/items/trip`]: { type: 'flashcards', title: 'Words for a trip', order: 9, topicId: null, hidden: false, locked: false, createdAt: Date.now(), deckUse: { ways: ['flashcards'], who: 'individual', ask: 'back', done: { k: 'known' } }, deck: DECK } });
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
      // Flashcards open still, to practise.
      await M.goto(`${BASE}/learn/trip`); await M.getByText('This class has ended. You can still practise these cards, but we don’t save your practice.').waitFor({ timeout: 60000 }); await M.getByText('ticket').or(M.getByText('platform')).first().waitFor(); await shot(M, 'cards-class-has-ended');
      return s;
    },
  };
};
