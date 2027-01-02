// Test, under Checking in self-practice, and the first try beside the latest:
//  - a teacher turns Test on, with a time limit and extra time for one learner, before and while they write;
//  - a learner reads the rules, has one try and hands it in. No marks and no right answers until the results are released;
//  - work that has been started can't change under a learner; a copy of a test is a test;
//  - answers written without a connection are kept, and handed in once there is one;
//  - self-practice done again shows the first try and the latest, and averages use the first.
// Run: node test/test-choice.mjs [--only=part of the name] [--shots=folder]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const port = Number(process.env.SMOKE_PORT || 7212), base = `http://127.0.0.1:${port}`;
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const only = arg('only')?.toLowerCase(), shots = arg('shots');
if (shots) await mkdir(shots, { recursive: true });
const load = async (file) => {
  const out = await build({ stdin: { contents: `export * from '${file}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'neutral', mainFields: ['module', 'main'], format: 'esm', write: false, logLevel: 'error' });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
};
const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) { try { if (await f()) return; } catch (e) { last = e; } } assert.fail(what + (last ? ': ' + last.message : '')); };
const para = (...content) => ({ type: 'paragraph', content }), text = (t) => ({ type: 'text', text: t }), gap = (id) => ({ type: 'gap', attrs: { id } });


const quietly = (s) => s.replace(/\s+/g, ' ').trim();

const plain = {
  async 'the first try is kept once, and never made up for older work'() {
    const { firstTry, firstAgain } = await load('./functions/learning/first-try.js'), qs = [{ id: 'g1', type: 'gap' }, { id: 'w1', type: 'writing' }];
    const kept = firstTry({ attempts: 1, score: 2, total: 8, responses: { g1: 'goed', w1: 'My day' } }, qs);
    assert.deepEqual(kept, { score: 2, total: 8, responses: { g1: 'goed' } }, 'only what is scored is kept again');
    assert.equal(firstTry({ attempts: 3, first: kept, score: 8, total: 8 }, qs), kept);
    assert.equal(firstTry({ attempts: 3, score: 8, total: 8 }, qs), null, 'a third try was called the first');
    assert.equal(firstTry({ score: 8, total: 8 }, qs), null);
    assert.equal(firstAgain(kept, () => ({ score: 2, total: 8 })), null);
    assert.deepEqual(firstAgain(kept, () => ({ score: 3, total: 8 })), { ...kept, score: 3 });
  },
  async 'a result counts the first try, and says both when they differ'() {
    const { itemResult, averageOf, triesSay, scoreSays, nowPct } = await load('./src/lib/reports.ts'), item = { id: 'i', type: 'practice', taskCount: 2 };
    const a = (taskId, o) => ({ itemId: 'i', taskId, learnerUid: 'u', learnerId: 'l', checked: true, responses: { q: 'x' }, ...o });
    const r = itemResult(item, [a('1', { score: 4, total: 4, attempts: 2, first: { score: 1, total: 4 } }), a('2', { score: 4, total: 4, attempts: 2, first: { score: 1, total: 4 } })], 'l');
    assert.deepEqual([r.pct, nowPct(r), triesSay(r), scoreSays(r), averageOf([r]).pct], [25, 100, 'First 2 of 8, now 8 of 8', 'First 2 of 8, now 8 of 8', 25]);
    // One task whose first try isn't known: the latest score, as before.
    const old = itemResult(item, [a('1', { score: 4, total: 4, attempts: 2, first: { score: 1, total: 4 } }), a('2', { score: 4, total: 4, attempts: 5 })], 'l');
    assert.deepEqual([old.pct, old.first, scoreSays(old)], [100, undefined, '8 / 8']);
    const same = itemResult(item, [a('1', { score: 3, total: 4, attempts: 2, first: { score: 3, total: 4 } })], 'l');
    assert.deepEqual([same.first, scoreSays(same)], [undefined, '3 / 4']);
  },
  async 'a copy of a test is a test, and a copy of an older exam is self-practice'() {
    const { copyOfItem, kindOfItem, kindLabel, groupOf } = await load('./src/lib/itemKind.ts');
    const test = copyOfItem({ title: 'T', type: 'exam', exam: { minutes: 45, test: true }, examReleased: true });
    assert.deepEqual([test.type, test.exam, test.examReleased, kindOfItem(test), groupOf(test)], ['exam', { minutes: 45, test: true }, false, 'test', 'test']);
    const exam = copyOfItem({ title: 'E', type: 'exam', exam: { minutes: 45 }, examReleased: true });
    assert.deepEqual([exam.type, exam.exam, kindOfItem(exam), kindOfItem({ type: 'exam', exam: { minutes: 45 } })], ['practice', undefined, 'self', 'exam']);
  },
};

// ------------------------------------------------------------------ in the browser, with Firebase simulated

const shot = async (p, name) => { if (shots) { await p.waitForTimeout(500); await p.screenshot({ path: `${shots}/${name}.png` }); } };
const store = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
/** The demo class with only these items and answers in it. Its learners: Mia first. */
const clear = (p, d, items) => p.evaluate(({ d, items }) => {
  const fs = JSON.parse(localStorage.mockfs), root = `classes/${d.classId}`, was = fs[`${root}/items/${d.itemId}`];
  for (const k of Object.keys(fs)) if (k.startsWith(`${root}/answers/`) || k.startsWith(`${root}/items/`) || k.startsWith(`${root}/feedbackChecks/`) || k.startsWith(`${root}/attendance/`)) delete fs[k];
  items.forEach(({ id, type = 'practice', title, tasks, own, ...more }, order) => {
    fs[`${root}/items/${id}`] = { ...was, type, title, order, topicId: null, hidden: false, locked: false, schedule: null, due: null, taskCount: tasks.length, ...more,
      ...(own ? { work: { of: id, n: tasks.length, units: tasks.map((t, n) => ({ t: [`${id}-${n}`], own })) } } : {}) };
    tasks.forEach((t, n) => {
      fs[`${root}/items/${id}/tasks/${id}-${n}`] = { kind: 'task', title: t.title, instructions: t.instructions ?? 'Answer.', order: n, hidden: false, locked: false, ...(own ? { afterCheck: 'none' } : {}), content: { type: 'doc', content: t.content } };
      fs[`${root}/items/${id}/tasks/${id}-${n}/private/key`] = t.key ?? {};
    });
  });
  localStorage.mockfs = JSON.stringify(fs);
  return Object.entries(fs).filter(([k]) => k.startsWith(`${root}/learners/`) && k.split('/').length === 4).map(([k, v]) => ({ id: k.split('/')[3], uid: v.authUid, name: v.displayName })).sort((a, b) => (b.name.startsWith('Mia') ? 1 : 0) - (a.name.startsWith('Mia') ? 1 : 0) || a.name.localeCompare(b.name));
}, { d, items });
const answers = (p, d, list) => p.evaluate(({ d, list }) => {
  const fs = JSON.parse(localStorage.mockfs);
  for (const { l, itemId, taskId, ...a } of list) fs[`classes/${d.classId}/answers/${taskId}_${l.uid}`] = { itemId, taskId, learnerUid: l.uid, learnerId: l.id, learnerName: l.name, checked: true, submittedAt: Date.now() - 6e5, updatedAt: { __ts: Date.now() - 6e5 }, ...a };
  localStorage.mockfs = JSON.stringify(fs);
}, { d, list });
const reports = async (p, d) => { await p.goto(`${base}/class/${d.classId}?tab=reports`); await p.getByRole('tab', { name: /^To mark/ }).waitFor({ timeout: 60000 }); };
const GAPS = { title: 'Last weekend', instructions: 'Complete the sentences.', content: ['went', 'saw'].map((_, n) => para(text('Last weekend we '), gap('g' + n), text([' to the sea.', ' a film.'][n]))), key: { g0: { kind: 'gap', answers: ['went'] }, g1: { kind: 'gap', answers: ['saw'] } } };
const LETTER = { title: 'A message to a friend', instructions: 'Write to a friend about your weekend.', content: [{ type: 'writing', attrs: { id: 'w1', points: 10, rubric: 'none', criteria: [], prompt: '' } }], key: { w1: { kind: 'writing' } } };
const item = (d, id) => `classes/${d.classId}/items/${id}`;
/** The one record under a path that starts so, for a learner. */
const runOf = async (p, d, id, l) => store(p, `classes/${d.classId}/examRuns/i_${id}_${l.uid}`);
const learner = async (s, name = 'Mia', size = { width: 1280, height: 900 }) => {
  const M = await s.ctx.newPage(); await M.setViewportSize(size);
  await M.goto(`${base}/dev.html?as=${name}`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  return M;
};
const says = async (p, where = 'main') => quietly(await p.locator(where).first().innerText());
/** The app's own notice, its title and the words under it. */
const said = async (p, words, name) => { const box = p.locator('.ask'); await until(p, `it doesn’t say “${words}”`, async () => quietly(await box.innerText()).startsWith(words)); if (name) await shot(p, name); await box.getByRole('button', { name: 'Got it' }).click(); };
const open = async (p, d, id) => { await p.goto(`${base}/class/${d.classId}/lesson/${id}`); await p.locator('.tp-label', { hasText: /^Test$/ }).waitFor({ timeout: 60000 }); };
const testRow = (p) => p.locator('label.tp-switch').filter({ hasText: 'For all the tasks in this self-practice' }).locator('input');
/** Releasing is asked about first. */
const release = async (p) => { await p.getByRole('button', { name: 'Release the results' }).click(); await p.locator('.ask').getByRole('button', { name: 'Release the results' }).click(); };
const asTest = (minutes = 45, more = {}) => ({ type: 'exam', exam: { minutes, test: true }, examReleased: false, ...more });

const journeys = {
  async 'a test from the teacher’s switch to the learner’s results'(s) {
    const { p, demo: d } = s, [mia, other] = await clear(p, d, [{ id: 'unit', title: 'Unit 4 test', tasks: [GAPS, LETTER] }]);
    await open(p, d, 'unit'); const pane = p.locator('[data-setting="check"]');
    await pane.scrollIntoViewIfNeeded(); await shot(p, '1-settings-off');
    assert.match(await says(p, '[data-setting="check"]'), /^Checking .*Test For all the tasks in this self-practice\. Learners have one try, and see no marks or answers until you release them\.$/);
    await testRow(p).click();
    await until(p, 'it is not a test', async () => { const i = await store(p, item(d, 'unit')); return i.type === 'exam' && i.exam?.test === true && i.exam.minutes === null; });
    await pane.getByText('0 started · 0 handed in. Each learner can take the test once.').waitFor();
    assert.equal(await pane.getByRole('button', { name: /^Checking/ }).count(), 0, 'a test still lets each task choose its checking');
    assert.equal(await pane.getByText('Extra time').count(), 0, 'extra time without a time limit');
    const limit = pane.getByPlaceholder('none'); await limit.fill('45'); await limit.press('Enter');
    await until(p, 'the time limit is not saved, or it isn’t a test any more', async () => JSON.stringify((await store(p, item(d, 'unit'))).exam) === JSON.stringify({ minutes: 45, test: true }));
    // Extra time before they start: a percentage.
    await pane.getByRole('button', { name: 'Give extra time…' }).click(); const box = p.getByRole('dialog', { name: 'Give extra time' });
    await box.getByRole('button', { name: 'Learner' }).click(); await p.getByRole('option', { name: mia.name }).click();
    await box.getByText('57 minutes in all, not 45.').waitFor(); await shot(p, '2-extra-time');
    await box.getByRole('button', { name: 'Give extra time' }).click(); await box.waitFor({ state: 'detached' });
    await until(p, 'the extra time is not listed', async () => (await says(p, '.extra-time')).includes(`${mia.name} 25% more, 57 minutes in all`));
    await pane.scrollIntoViewIfNeeded(); await shot(p, '3-settings-on');

    // The learner: what it is, then the rules, and only then the questions.
    const M = await learner(s); await M.goto(base); await M.getByText('Unit 4 test').first().waitFor();
    await until(M, 'Home doesn’t call it a test', async () => /Test/.test(await says(M)) && /Open the test|Tests/.test(await says(M))); assert.doesNotMatch(await says(M), /\bexam/i);
    await M.goto(`${base}/learn/unit`); const start = M.getByRole('button', { name: 'Start the test' }); await start.waitFor({ timeout: 60000 });
    await until(M, 'the extra time is not on the Start screen', async () => /You have 57 minutes, from when you start/.test(await says(M, '.exam-start')));
    assert.match(await says(M, '.exam-start'), /^TEST Unit 4 test Time .* Parts 2 parts Results Your teacher will share the answers\. You won’t see them before then\. You have one try\. When you hand in the test or the time is up, you can’t change your answers any more\. Start the test$/i);
    assert.equal(await M.locator('.gap-input').count(), 0, 'the questions show before Start'); await shot(M, '4-start');
    const O = await learner(s, other.name.split(' ')[0]); await O.goto(`${base}/learn/unit`); await O.locator('.exam-start').waitFor(); await O.waitForTimeout(1500);
    assert.match(await says(O, '.exam-start'), /Time You have 45 minutes, from when you start/, 'a classmate sees someone else’s extra time'); await O.close();
    await start.click(); const gaps = M.locator('.gap-input'); await gaps.first().waitFor(); const clock = M.locator('.exam-clock');
    await until(M, 'the clock leaves out the extra time', async () => /5[67]:\d\d left/.test(await clock.innerText()));
    await gaps.nth(0).fill('went'); await gaps.nth(1).fill('seen'); await gaps.nth(1).blur();
    // More time while they write: minutes instead of a percentage. The learner hears it.
    await until(p, 'the teacher doesn’t see that they started', async () => /1 started · 0 handed in/.test(await says(p, '[data-setting="check"]')));
    await pane.getByRole('button', { name: `Change ${mia.name}’s extra time` }).click(); const change = p.getByRole('dialog', { name: `${mia.name}’s extra time` });
    await change.getByRole('button', { name: 'Percent or minutes' }).click(); await p.getByRole('option', { name: 'minutes' }).click(); await change.locator('input').fill('20');
    await change.getByText(`65 minutes in all, not 45. ${mia.name} has started. The new time counts at once.`).waitFor(); await change.getByRole('button', { name: 'Save' }).click(); await change.waitFor({ state: 'detached' });
    await M.getByText('Your teacher has given you 8 more minutes.').waitFor(); await until(M, 'the clock has not moved', async () => /1:0[45]:\d\d left/.test(await clock.innerText()));
    await shot(M, '5-writing'); assert.equal(await M.locator('.frame-foot').getByRole('button', { name: 'Check', exact: true }).count(), 0);
    // It can't stop being a test now.
    await testRow(p).click(); await said(p, 'Learners have started “Unit 4 test”, so it stays a test. To use its tasks another way, make a copy.'); assert.equal(await testRow(p).isChecked(), true);

    await M.locator('.frame-foot').getByRole('button', { name: 'Next part' }).click(); await M.locator('.writing-q textarea').fill('Dear Anna, we went to the sea.');
    await M.getByRole('button', { name: 'Hand in the test' }).click(); await until(M, 'handing in is not asked first', async () => quietly(await M.getByRole('dialog').innerText()).startsWith('Hand in the whole test? You can’t change your answers after you hand in.')); await shot(M, '6-hand-in');
    await M.getByRole('dialog').getByRole('button', { name: 'Hand in', exact: true }).click(); await M.getByText(/^Your test is handed in, /).waitFor(); await shot(M, '7-handed-in');
    assert.match(await says(M), /Your teacher has your test\. When your teacher shares the results, you will see them here\./);
    // Nothing of the marks or the key is where the learner can read it.
    const own = await store(p, `classes/${d.classId}/answers/unit-0_${mia.uid}`); assert.ok(!own.checked && own.score === undefined, 'the score is on the learner’s answer before the release');
    await M.goto(`${base}/learn/unit?task=unit-0`); await M.locator('.gap-input').first().waitFor(); await M.waitForTimeout(1200);
    assert.equal(await M.locator('.task-frame :is(.right, .wrong, .tick, .the-answer)').count(), 0, 'right or wrong shows before the release'); assert.equal(await M.locator('.gap-input').first().isEditable(), false, 'an answer can change after handing in');
    await shot(M, '8-before-release');

    // The teacher: marks the writing, sees the score, and releases it all at once.
    await p.goto(`${base}/class/${d.classId}`); await until(p, 'Classes doesn’t say there is work to mark', async () => /1 answer to mark in “Unit 4 test”/.test(await says(p))); await shot(p, '9-class');
    await reports(p, d); await p.getByRole('tab', { name: /^To mark/ }).click(); await p.locator('.rp-marks button').filter({ hasText: 'Unit 4 test' }).first().click();
    await p.getByLabel(/^Mark, out of/).fill('8'); await p.getByRole('dialog').getByRole('button', { name: 'Done', exact: true }).click(); await p.waitForTimeout(800);
    await reports(p, d); await p.locator('.rp-results').getByRole('button', { name: /Unit 4 test/ }).first().click();
    await until(p, 'the teacher doesn’t see 9 of 12', async () => /handed in the test[^]*9 \/ 12/.test(await says(p))); await shot(p, '10-teacher-results');
    assert.doesNotMatch(await says(p), /\bexam/i);
    await M.waitForTimeout(500); assert.ok(!(await store(p, `classes/${d.classId}/answers/unit-0_${mia.uid}`)).checked);
    await open(p, d, 'unit'); await release(p); await p.getByRole('button', { name: 'Results released · hide again' }).waitFor();
    await M.goto(`${base}/learn/unit`); await M.getByText(/^Your results, /).waitFor({ timeout: 60000 }); await shot(M, '11-after-release'); assert.match(await says(M), /Last weekend/);
    await M.goto(`${base}/learn/unit?task=unit-0`); await until(M, 'the right answer doesn’t show after the release', async () => /saw/.test(await says(M, '.task-frame'))); await shot(M, '12-task-after-release');

    // Once more, for one learner.
    await reports(p, d); await p.locator('.rp-results').getByRole('button', { name: /Unit 4 test/ }).first().click();
    await p.getByRole('button', { name: new RegExp(`^Open ${mia.name.split(' ')[0]}’s test again`) }).click(); await p.getByText('Open the test again', { exact: true }).waitFor(); await shot(p, '13-open-again');
    await p.getByLabel(/^Minutes to finish/).fill('5'); await p.getByRole('button', { name: 'Open the test again' }).click();
    await M.goto(`${base}/learn/unit`); await M.getByText('Your teacher opened this test again').waitFor({ timeout: 60000 });
    assert.match(await says(M, '.exam-start'), /You have 5 minutes, from when you start/); await M.waitForTimeout(3000); await M.getByRole('button', { name: 'Start the test' }).click(); await clock.waitFor();
    await until(M, 'five minutes are not five', async () => /(5:00|4:\d\d) left/.test(await clock.innerText())); assert.equal(await M.locator('.task-frame .the-answer').count(), 0);
  },

  async 'a test and a learner’s own support: their time, and the script only where it is allowed'(s) {
    const { p, demo: d } = s, sound = { type: 'media', attrs: { media: 'walk', title: 'The Sunday walk', scriptMode: 'karaoke' } };
    const [mia, other] = await clear(p, d, [{ id: 'hear', title: 'Listening test', ...asTest(20), tasks: [{ ...GAPS, content: [sound, ...GAPS.content] }] }]);
    await p.evaluate(({ d, id }) => {
      const fs = JSON.parse(localStorage.mockfs), c = `classes/${d.classId}`, n = 8000 * 4, b = new Uint8Array(44 + n), v = new DataView(b.buffer), str = (at, s) => [...s].forEach((ch, i) => { b[at + i] = ch.charCodeAt(0); });
      str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
      fs[`${c}/media/walk`] = { kind: 'link', url: 'data:audio/wav;base64,' + btoa(Array.from(b, (x) => String.fromCharCode(x)).join('')), duration: 4, size: 0, title: 'The Sunday walk', public: true };
      fs[`${c}/mediaScripts/walk`] = { script: [{ t: 0, e: 4, who: 'Nina', text: 'We walked by the river.' }], aiGenerated: false };
      fs[`${c}/support/${id}`] = { extra: 50, script: true }; localStorage.mockfs = JSON.stringify(fs);
    }, { d, id: mia.id });
    await open(p, d, 'hear'); const pane = p.locator('[data-setting="check"]');
    await until(p, 'what Mia always has is not listed', async () => (await says(p, '.extra-time')).includes(`${mia.name} 50% more, as in every test, 30 minutes in all`));
    const M = await learner(s), begin = async (L) => { await L.goto(`${base}/learn/hear`); const go = L.getByRole('button', { name: 'Start the test' }); await go.waitFor({ timeout: 60000 }); return go; }, script = M.getByRole('button', { name: 'Show the script' });
    const go = await begin(M); await until(M, 'her time is not on the Start screen', async () => /You have 30 minutes, from when you start/.test(await says(M, '.exam-start'))); await go.click();
    await until(M, 'the clock leaves out her time', async () => /(30:00|29:\d\d) left/.test(await M.locator('.exam-clock').innerText())); await M.waitForTimeout(1500);
    assert.equal(await script.count(), 0, 'a test of listening gave the script');
    assert.equal((await runOf(p, d, 'hear', mia)).extra, undefined, 'her time is on the run, which a teacher who can only look reads');
    // The teacher allows it here: only she has it, and the test stays as it was.
    await until(p, 'the list changes when she starts', async () => (await says(p, '.extra-time')).includes(`${mia.name} 50% more, as in every test, 30 minutes in all`));
    const allow = pane.getByRole('checkbox', { name: /^Allow scripts as support/ }); assert.equal(await allow.isChecked(), false); await allow.check(); await allow.scrollIntoViewIfNeeded(); await shot(p, '14-with-support');
    await until(p, 'the test changed with it', async () => JSON.stringify(Object.entries((await store(p, item(d, 'hear'))).exam).sort()) === JSON.stringify([['minutes', 20], ['scripts', true], ['test', true]]));
    await M.reload(); await script.first().click(); await M.getByText('We walked by the river.').waitFor(); await M.waitForTimeout(500); await shot(M, '15-script-in-a-test');
    const O = await learner(s, other.name.split(' ')[0]), start = await begin(O); assert.match(await says(O, '.exam-start'), /You have 20 minutes/); await start.click(); await O.locator('.gap-input').first().waitFor(); await O.waitForTimeout(1500);
    assert.equal(await O.getByRole('button', { name: 'Show the script' }).count(), 0, 'a classmate got the script'); assert.match(await O.locator('.exam-clock').innerText(), /(20:00|19:\d\d) left/); await O.close();
    await allow.uncheck(); await until(p, 'it stays allowed', async () => (await store(p, item(d, 'hear'))).exam.scripts === false); await M.reload(); await M.locator('.gap-input').first().waitFor(); await M.waitForTimeout(1500); assert.equal(await script.count(), 0, 'the script stayed after it was turned off');
    // Her time in this test alone is changed while she writes. Every other test keeps it.
    await pane.getByRole('button', { name: `Change ${mia.name}’s extra time` }).click(); const box = p.getByRole('dialog', { name: `${mia.name}’s extra time` }); await box.getByRole('button', { name: 'Take it away' }).click(); await box.waitFor({ state: 'detached' });
    await until(M, 'her clock still has it', async () => /(20:00|1\d:\d\d) left/.test(await M.locator('.exam-clock').innerText())); assert.equal((await store(p, `classes/${d.classId}/support/${mia.id}`)).extra, 50);
    await until(p, 'it is still listed', async () => !(await says(p, '.extra-time')).includes(mia.name));
  },

  async 'work that has begun doesn’t change under a learner, and a copy of a test is a test'(s) {
    const { p, demo: d } = s, [mia] = await clear(p, d, [{ id: 'old', title: 'Weekend practice', tasks: [GAPS] }, { id: 'fresh', title: 'Unit 5 test', tasks: [GAPS] }, { id: 'made', title: 'Older paper', tasks: [GAPS], type: 'exam', exam: { minutes: 30 } }]);
    await answers(p, d, [{ l: mia, itemId: 'old', taskId: 'old-0', responses: { g0: 'went' }, checked: false }]);
    await open(p, d, 'old'); await testRow(p).click(); await said(p, 'Learners have already answered “Weekend practice”, so it can’t become a test. Make a copy of it in Classes and turn on Test there. Their answers stay here.', '20-already-answered');
    assert.equal((await store(p, item(d, 'old'))).type, 'practice');
    await open(p, d, 'fresh'); await testRow(p).click(); await until(p, 'it is not a test', async () => (await store(p, item(d, 'fresh'))).type === 'exam'); await until(p, 'the switch is not on', () => testRow(p).isChecked());
    await testRow(p).click(); await until(p, 'it is still a test', async () => { const i = await store(p, item(d, 'fresh')); return i.type === 'practice' && !i.exam; }); await until(p, 'the switch is not off', async () => !(await testRow(p).isChecked()));
    await testRow(p).click(); await until(p, 'it is not a test again', async () => (await store(p, item(d, 'fresh'))).exam?.test === true);
    const id = await p.evaluate(async (c) => (await import('/src/lib/copy.ts')).copyLesson(c, 'fresh', c, { title: 'Unit 5 test (copy)' }), d.classId);
    const copy = await store(p, item(d, typeof id === 'string' ? id : id.id ?? id.itemId)); assert.deepEqual([copy.type, copy.exam, copy.examReleased], ['exam', { minutes: null, test: true }, false]);
    // An exam made before keeps its name and its own settings, with no Test switch.
    await p.goto(`${base}/class/${d.classId}/lesson/made`); const set = p.locator('[data-setting="exam"]'); await set.getByText('This whole lesson is an exam.').waitFor({ timeout: 60000 });
    assert.equal(await p.locator('.tp-label', { hasText: /^Test$/ }).count(), 0); await set.getByRole('button', { name: 'Give extra time…' }).waitFor(); await shot(p, '21-older-exam');
    const M = await learner(s); await M.goto(`${base}/learn/made`); await M.getByRole('button', { name: 'Start the exam' }).waitFor({ timeout: 60000 }); assert.match(await says(M, '.exam-start'), /^EXAM Older paper/i);
    await M.goto(base); await M.getByText('Older paper').first().waitFor(); assert.match(await says(M), /Exams/); assert.match(await says(M), /Tests/);
  },

  async 'answers written without a connection are kept, and the test goes in when it is back'(s) {
    const { p, ctx, demo: d } = s, [mia] = await clear(p, d, [{ id: 'cut', title: 'Unit 6 test', tasks: [GAPS], ...asTest(30) }]), M = await learner(s);
    await M.goto(`${base}/learn/cut`); await M.getByRole('button', { name: 'Start the test' }).click({ timeout: 60000 }); const gaps = M.locator('.gap-input'); await gaps.nth(0).fill('went'); await gaps.nth(0).blur();
    const path = `classes/${d.classId}/answers/cut-0_${mia.uid}`; await until(M, 'the first answer is not saved', async () => (await store(M, path))?.responses?.g0 === 'went');
    // No connection: nothing is saved on the server, and the test can't go in.
    await M.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify(['set', 'update', 'transaction', 'commit'].map((op) => ({ op, path: 'answers', count: 999, code: 'unavailable' })))));
    await ctx.setOffline(true); await gaps.nth(1).fill('saw'); await gaps.nth(1).blur(); await M.waitForTimeout(1200);
    await M.getByRole('button', { name: 'Hand in the test' }).click(); await M.getByRole('dialog').getByRole('button', { name: 'Hand in', exact: true }).click();
    await M.getByText('We couldn’t save some of your answers, so your test isn’t handed in yet. Check your connection and try again.').waitFor({ timeout: 30000 }); await shot(M, '30-no-connection');
    assert.equal((await runOf(p, d, 'cut', mia)).submittedMs, null); assert.equal((await store(p, path)).responses.g1, undefined);
    await M.evaluate(() => sessionStorage.removeItem('mockfs-faults')); await ctx.setOffline(false); await M.waitForTimeout(1500);
    await M.getByRole('button', { name: 'Hand in the test' }).click(); await M.getByRole('dialog').getByRole('button', { name: 'Hand in', exact: true }).click(); await M.getByText(/^Your test is handed in, /).waitFor({ timeout: 30000 });
    assert.equal((await store(p, path)).responses.g1, 'saw', 'what was written without a connection is lost'); assert.ok((await runOf(p, d, 'cut', mia)).submittedMs);
  },

  async 'on a phone: the settings, Start, writing, Hand in and the results'(s) {
    const { p, ctx, demo: d } = s, size = { width: 390, height: 844 }, [mia] = await clear(p, d, [{ id: 'pocket', title: 'Unit 7 test', tasks: [GAPS] }]);
    const T = await ctx.newPage(); await T.setViewportSize(size); await T.goto(`${base}/dev.html?as=teacher`); await T.waitForFunction(() => window.__mockDone); await T.goto(`${base}/class/${d.classId}/lesson/pocket`);
    await T.getByRole('button', { name: 'Edit', exact: true }).click({ timeout: 60000 }); await T.getByRole('button', { name: 'Menu', exact: true }).click(); await T.getByRole('menuitem', { name: 'Task settings' }).click(); const sheet = T.getByRole('dialog', { name: 'Task settings' }), sw = testRow(sheet); await sw.waitFor(); await sw.scrollIntoViewIfNeeded(); await sw.click();
    const limit = sheet.getByPlaceholder('none'); await limit.fill('20'); await limit.press('Enter'); await sheet.getByRole('button', { name: 'Give extra time…' }).waitFor(); await sheet.getByRole('button', { name: 'Release the results' }).scrollIntoViewIfNeeded(); await shot(T, '40-phone-settings');
    const fits = async (x, what) => assert.ok((await x.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, `${what} is wider than the phone`);
    await fits(T, 'the settings'); await sheet.getByRole('button', { name: 'Give extra time…' }).click(); await T.getByRole('dialog', { name: 'Give extra time' }).waitFor(); await shot(T, '41-phone-extra'); await fits(T, 'extra time');
    const M = await learner(s, 'Mia', size); await M.goto(`${base}/learn/pocket`); await M.getByRole('button', { name: 'Start the test' }).waitFor({ timeout: 60000 }); await shot(M, '42-phone-start'); await fits(M, 'Start');
    await M.getByRole('button', { name: 'Start the test' }).click(); await M.locator('.gap-input').first().fill('went'); await M.locator('.gap-input').nth(1).fill('seen'); await M.locator('.gap-input').nth(1).blur(); await shot(M, '43-phone-writing');
    await M.getByRole('button', { name: 'Hand in the test' }).click(); await M.getByText(/^Hand in the whole test\?/).waitFor(); await shot(M, '44-phone-hand-in'); await M.getByRole('button', { name: 'Hand in', exact: true }).last().click();
    await M.getByText(/^Your test is handed in, /).waitFor(); await shot(M, '45-phone-before-release'); await fits(M, 'the end');
    await open(p, d, 'pocket'); await release(p); await M.getByText(/^Your results, /).waitFor({ timeout: 60000 }); await until(M, 'the score is not there', async () => /1\/2/.test(await says(M))); await shot(M, '46-phone-after-release');
    void mia;
  },

  async 'self-practice done again: the first try and the latest, on every page'(s) {
    const { p, ctx, demo: d } = s, eight = { title: 'Past simple', instructions: 'Complete the sentences.', content: ['went', 'saw', 'ate', 'had', 'made', 'took', 'gave', 'met'].map((_, n) => para(text(`${n + 1}. We `), gap('g' + n), text(' it.'))), key: Object.fromEntries(['went', 'saw', 'ate', 'had', 'made', 'took', 'gave', 'met'].map((w, n) => ['g' + n, { kind: 'gap', answers: [w] }])) };
    const [mia, b, c] = await clear(p, d, [{ id: 'verbs', title: 'Past verbs', tasks: [eight] }]), M = await learner(s), right = Object.values(eight.key).map((k) => k.answers[0]), path = `classes/${d.classId}/answers/verbs-0_${mia.uid}`;
    await M.goto(`${base}/learn/verbs`); const gaps = M.locator('.gap-input'); await gaps.first().waitFor({ timeout: 60000 });
    const answer = async (of) => { for (const [n, w] of of.entries()) await gaps.nth(n).fill(w); await gaps.last().blur(); await M.locator('.frame-foot').getByRole('button', { name: 'Check answers', exact: true }).click(); };
    await answer(right.map((w, n) => (n < 2 ? w : 'x'))); await until(M, 'the first try is not checked', async () => (await store(M, path))?.score === 2);
    await M.getByRole('button', { name: /again/i }).first().click(); const sure = M.getByRole('dialog').getByRole('button').last(); if (await sure.isVisible().catch(() => false)) await sure.click();
    await until(M, 'the first try is not kept', async () => { const a = await store(M, path); return a.checked === false && a.first?.score === 2 && a.first.total === 8; });
    await answer(right); await until(M, 'the second try is not checked', async () => { const a = await store(M, path); return a.checked && a.score === 8 && a.attempts === 2 && a.first.score === 2; });
    // One classmate did it once; another's first try was never kept.
    await answers(p, d, [{ l: b, itemId: 'verbs', taskId: 'verbs-0', responses: { g0: 'went' }, score: 4, total: 8, attempts: 1 }, { l: c, itemId: 'verbs', taskId: 'verbs-0', responses: { g0: 'went' }, score: 6, total: 8, attempts: 3 }]);
    await reports(p, d); const row = (l) => p.locator('.rp-table tr').filter({ hasText: l.name }).first(); await until(p, 'the class table doesn’t have both', async () => /25% from 1 piece of work 25% ?now 100%/.test(quietly(await row(mia).innerText())));
    assert.match(quietly(await row(b).innerText()), /50% from 1 piece of work 50%$/); assert.match(quietly(await row(c).innerText()), /75% from 1 piece of work 75%$/); assert.equal(await p.getByText('Averages count the first try.').count(), 1); await shot(p, '50-class');
    await p.locator('.rp-results').getByRole('button', { name: /Past verbs/ }).first().click(); await until(p, 'the lesson’s results don’t have both', async () => /First 2 of 8, now 8 of 8/.test(quietly(await row(mia).innerText())));
    assert.match(await says(p), /Class average 50%/); assert.match(quietly(await row(c).innerText()), /6 \/ 8 · 75%/); assert.equal(await p.getByText('Averages count the first try.').count(), 1); await shot(p, '51-lesson');
    // The download says the same.
    await p.getByRole('button', { name: 'Download' }).click(); const [file] = await Promise.all([p.waitForEvent('download'), p.getByText('CSV', { exact: false }).first().click()]);
    const csv = await (await import('node:fs/promises')).readFile(await file.path(), 'utf8'); assert.match(csv, /"?First 2 of 8, now 8 of 8"?,25%/); assert.match(csv, /6 \/ 8,75%/);
    // The learner's own page, and the phone.
    await p.goto(`${base}/class/${d.classId}?tab=learners`); await p.getByText(mia.name).first().click(); await until(p, 'the learner’s page doesn’t have both', async () => /1 of 1 tasks · First 2 of 8, now 8 of 8/.test(await says(p))); assert.match(await says(p), /25% average score from 1 piece of work/); await shot(p, '52-learner');
    const f = await ctx.newPage(); await f.setViewportSize({ width: 390, height: 844 }); await f.goto(`${base}/dev.html?as=teacher`); await f.waitForFunction(() => window.__mockDone); await f.goto(`${base}/class/${d.classId}?tab=reports`);
    await f.locator('.pc-list li').filter({ hasText: mia.name }).first().waitFor({ timeout: 60000 }); assert.equal(await f.getByText('Averages count the first try.').count(), 1); await shot(f, '53-phone-class');
    await f.locator('.pc-list li').filter({ hasText: mia.name }).first().locator('button').first().click(); await f.getByText(/First 2 of 8, now 8 of 8/).first().waitFor(); await shot(f, '54-phone-learner');
    assert.ok((await f.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, 'the page is wider than the phone');
    await f.goto(`${base}/class/${d.classId}?tab=reports`); await f.getByRole('radio', { name: 'Lessons' }).click(); await f.locator('.pc-list li').filter({ hasText: 'Past verbs' }).first().locator('button').first().click(); await f.getByText(/First 2 of 8, now 8 of 8/).first().waitFor(); await shot(f, '55-phone-lesson');
    // Mia's own Home still tells her the newest.
    await M.goto(base); await M.getByText('Past verbs').first().waitFor(); assert.doesNotMatch(await says(M), /25%/);
  },
};

// ------------------------------------------------------------------ run

const pick = (list) => Object.entries(list).filter(([n]) => !only || n.toLowerCase().includes(only));
let bad = 0;
const run = async (name, f) => { const at = Date.now(); try { await f(); console.log(`ok   ${name} (${Math.round((Date.now() - at) / 100) / 10} s)`); } catch (e) { bad++; console.log(`FAIL ${name}\n     ${e.stack?.split('\n').slice(0, 6).join('\n     ')}`); } };
for (const [name, f] of pick(plain)) await run(name, f);
if (pick(journeys).length) {
  const up = () => fetch(base).then((r) => r.ok, () => false);
  const vite = (await up()) ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 400 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
  const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  try {
    for (const [name, f] of pick(journeys)) await run(name, async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: shots ? 2 : 1 }), p = await ctx.newPage(), crashed = [];
      ctx.on('page', (x) => x.on('pageerror', (e) => crashed.push(e.message))); p.on('pageerror', (e) => crashed.push(e.message));
      let demo;
      for (let i = 0; !demo; i++) try { await p.goto(`${base}/dev.html?seed&as=teacher`); await p.waitForFunction(() => window.__mockDone && localStorage.getItem('mockdemo'), null, { timeout: 120000 }); demo = await p.evaluate(() => JSON.parse(localStorage.mockdemo)); } catch (e) { if (i > 3) throw e; }
      await p.waitForTimeout(1000); await p.goto(`${base}/dev.html?as=teacher`); await p.waitForFunction(() => window.__mockDone); demo = await p.evaluate(() => JSON.parse(localStorage.mockdemo));
      try { await f({ p, ctx, demo }); assert.deepEqual(crashed, [], 'the page crashed'); } catch (e) { if (shots) for (const [n, x] of ctx.pages().entries()) await x.screenshot({ path: `${shots}/FAILED-${n}-${name.slice(0, 20)}.png` }).catch(() => {}); throw e; } finally { await ctx.close(); }
    });
  } finally { await browser.close(); vite?.kill(); }
}
console.log(bad ? `${bad} failed` : 'All passed');
process.exit(bad ? 1 : 0);
