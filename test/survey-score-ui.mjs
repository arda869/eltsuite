// SOW-008 4.18, scored questionnaires: a teacher gives points to answers and a description to each score
// range in the lesson editor, learners on phones answer and see their profile, nothing is marked wrong,
// the teacher sees how many learners are in each range, and the questionnaire prints with its key.
// Against the Firebase stand-ins. Uses the test server on port 5197 and starts it when it is not running.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE_URL ?? 'http://localhost:5197';
const SHOTS = process.env.SHOTS_DIR ?? 'outputs/survey-score';
mkdirSync(SHOTS, { recursive: true });
const up = () => fetch(BASE).then(r => r.ok, () => false);
let server;
if (!await up()) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', new URL(BASE).port], { stdio: 'ignore' });
  for (let n = 0; n < 120 && !await up(); n++) await new Promise(r => setTimeout(r, 500));
  if (!await up()) { server.kill(); throw Error('The test server did not start.'); }
}
const browser = await chromium.launch({ headless: true, executablePath: process.env.SMOKE_BROWSER_PATH || undefined, ...(process.platform === 'darwin' ? { channel: 'chrome' } : {}) });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
ctx.setDefaultTimeout(90000);
const t = await ctx.newPage(), a = await ctx.newPage(), b = await ctx.newPage(), errors = [];
for (const p of [t, a, b]) p.on('pageerror', e => errors.push(e.message));
await a.setViewportSize({ width: 390, height: 844 });
await b.setViewportSize({ width: 390, height: 844 });
let current = 'setup', checks = 0;
const pass = label => { assert.deepEqual(errors, []); checks++; console.log('PASS', label); };
const shot = (p, name, options = {}) => p.screenshot({ path: `${SHOTS}/${name}.png`, ...options });
const TITLE = 'Are you a planner?';
const q = (id, type, prompt, more) => ({ id, type, prompt, ...more });
const SURVEY = {
  type: 'survey',
  attrs: {
    id: 'sv-planner', title: TITLE, anonymous: false, mode: 'scored',
    questions: [
      q('q1', 'single', 'You have a free Saturday. What do you do?', { options: ['I wake up and see what happens.', 'I have one or two ideas.', 'I planned it on Monday.'], points: [1, 2, 3] }),
      q('q2', 'single', 'You’re going on a trip next month. Your bag is…', { options: ['packed an hour before I leave.', 'packed the night before.', 'on a list already.'], points: [1, 2, 3] }),
      q('q3', 'scale', 'How often do you arrive early?', { max: 5, low: 'Never', high: 'Always', points: [1, 2, 3, 4, 5] }),
      q('q4', 'text', 'What’s your best tip for a busy week?'),
    ],
    profiles: [
      { id: 'r1', from: 3, to: 5, name: 'The free spirit', text: 'You decide on the day. Life is full of surprises for you, and you like it that way.' },
      { id: 'r2', from: 6, to: 8, name: 'The balancer', text: 'You plan the important things and leave room for the rest.' },
      { id: 'r3', from: 9, to: 11, name: 'The planner', text: 'You like to know what’s coming. Lists and diaries are your friends.' },
    ],
  },
};
const CONTENT = [{ type: 'paragraph', content: [{ type: 'text', text: 'Answer every question. Then read your result.' }] }, SURVEY, { type: 'paragraph' }];
const WRONG = /\b(wrong|incorrect|not right|try again)\b/i;

// A learner answers: a choice for each choice question, a number on the scale, and a tip.
async function answer(p, [c1, c2, n], tip) {
  const block = p.locator('.sv-block[data-survey-id="sv-planner"]');
  await block.scrollIntoViewIfNeeded();
  const qs = block.locator('.sv-q');
  await qs.nth(0).locator('.sv-choice').nth(c1).click();
  await qs.nth(1).locator('.sv-choice').nth(c2).click();
  await qs.nth(2).getByRole('radio', { name: String(n), exact: true }).click();
  await qs.nth(3).getByRole('textbox').fill(tip);
}

async function openLearner(p, who) {
  await p.goto(`${BASE}/learn/${d.itemId}?as=${who}`);
  const toggle = p.locator('.mobile-task-toggle[aria-expanded="false"]');
  await p.locator('.mobile-task-toggle, .sv-block').first().waitFor();
  if (await toggle.isVisible()) { await toggle.click(); await p.getByRole('button', { name: new RegExp('Are you a planner\\?(?:$|\\s)') }).first().click(); }
  await p.locator('.sv-block[data-survey-id="sv-planner"] .sv-q').nth(3).waitFor();
}

let d;
try {
  await t.goto(BASE + '/dev.html?seed&as=teacher');
  await t.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await t.waitForLoadState('networkidle');
  d = await t.evaluate(async ({ content, title }) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix) || k.startsWith(`classes/${d.classId}/survey`)) await fs.deleteDoc(fs.doc({}, k));
    d.taskId = await addTask(d.classId, d.itemId, 0, 'task', { title, instructions: 'Answer every question. Then read your result.', content: { type: 'doc', content } });
    return d;
  }, { content: CONTENT, title: TITLE });
  const stored = () => t.evaluate(({ classId, itemId, taskId }) => { const s = JSON.parse(localStorage.getItem('mockfs')); return s[`classes/${classId}/items/${itemId}/tasks/${taskId}`]; }, d);
  const savedSurvey = async () => (await stored()).content.content.find(n => n.type === 'survey').attrs;

  // The teacher opens the task in the editor: points for each answer, and what each score range means.
  current = 'editor';
  const openSettings = async () => { const win = t.locator('.el-win'), button = t.locator('.el-quick').getByRole('button', { name: 'Settings', exact: true }); await win.or(button).first().waitFor(); if (!await win.count()) await button.click(); await win.first().waitFor(); };
  const named = () => t.locator('.el-tabs [role="tab"][aria-selected="true"], .el-win .el-name').getByText('Scored questionnaire', { exact: true }).waitFor();
  await t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  await t.getByRole('button', { name: new RegExp('Are you a planner\\?(?:$|\\s)') }).first().click();
  await t.getByRole('button', { name: 'Edit task', exact: true }).click();
  // It shows as learners see it; clicking it chooses it, and its form is in its settings (from the small bar's
  // “Settings” where the pane is closed).
  await t.getByRole('button', { name: 'Questionnaire. Click to choose it', exact: true }).first().click();
  await openSettings();
  // Its form is in the pane at the right, under the name of what is chosen.
  const node = t.locator('.el-win').first(), ranges = node.getByRole('region', { name: 'What the score means' });
  await named();
  assert.equal(await node.getByRole('checkbox', { name: 'Add up a score and say what it means' }).isChecked(), true);
  await ranges.getByText('Scores run from 3 to 11.', { exact: true }).waitFor();
  assert.equal(await ranges.locator('.sv-range').count(), 3);
  assert.equal(await node.locator('.sv-range-issues').count(), 0, 'three ranges cover every total, with no overlap');
  // One question is open at a time.
  const question = async (words) => { const row = node.getByRole('button', { name: words }); if (await row.getAttribute('aria-expanded') !== 'true') await row.click(); await node.locator('.el-q-body').waitFor(); assert.equal(await node.locator('.el-q-body').count(), 1); };
  // The open answer says it has no points.
  await question(/best tip for a busy week/);
  await node.getByText('An open answer has no points.', { exact: true }).waitFor();
  // Give the third choice of the first question 4 points: the highest total becomes 12, which no range holds yet.
  await question(/You have a free Saturday/);
  await node.getByRole('spinbutton', { name: 'Points for answer 3' }).fill('4');
  await ranges.getByText('Scores run from 3 to 12.', { exact: true }).waitFor();
  await node.locator('.sv-range-issues').getByText('No range covers a score of 12.', { exact: true }).waitFor();
  await ranges.getByRole('spinbutton', { name: 'Range 3: to' }).fill('12');
  await node.locator('.sv-range-issues').waitFor({ state: 'detached' });
  // The scale's points can be turned round.
  await question(/How often do you arrive early/);
  const turn = node.getByRole('group', { name: 'Points for each answer' }).getByRole('button', { name: 'Reverse the points', exact: true });
  await turn.click();
  assert.equal(await node.getByRole('spinbutton', { name: 'Points for 1' }).inputValue(), '5');
  await turn.click();
  assert.equal(await node.getByRole('spinbutton', { name: 'Points for 1' }).inputValue(), '1');
  // A description for the middle range.
  await ranges.getByRole('textbox', { name: 'Range 2: description' }).fill('You plan the important things and leave room for the rest. People can count on you.');
  await t.waitForFunction(({ classId, itemId, taskId }) => { const a = JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}`]?.content?.content?.find(n => n.type === 'survey')?.attrs; return a?.questions?.[0]?.points?.[2] === 4 && a?.profiles?.[2]?.to === 12 && a?.profiles?.[1]?.text.includes('count on you'); }, d);
  const attrs = await savedSurvey();
  assert.deepEqual(attrs.questions[0].points, [1, 2, 4]);
  assert.deepEqual(attrs.questions[2].points, [1, 2, 3, 4, 5]);
  assert.equal(attrs.mode, 'scored');
  // Nothing about a scored questionnaire goes in the answer key: it is not a marked question.
  const key = await t.evaluate(({ classId, itemId, taskId }) => JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}/private/key`] ?? {}, d);
  assert.equal(JSON.stringify(key).includes('sv-planner'), false, 'the questionnaire has nothing in the answer key');
  await node.evaluate(x => x.scrollIntoView({ block: 'start' })); await t.waitForTimeout(300);
  await shot(t, '4.18-questionnaire-editor');
  await ranges.evaluate(x => x.scrollIntoView({ block: 'center' })); await t.waitForTimeout(300);
  await shot(t, '4.18-questionnaire-editor-ranges');
  pass('4.18 the teacher gives points to answers and a description to each score range');

  // The Add window has a scored questionnaire of its own.
  current = 'gallery';
  await t.locator('.task-editor .ProseMirror > p').last().click();
  await t.locator('.lesson-tools-row .tb-add').first().click();
  const gallery = t.getByRole('dialog', { name: 'Add to task', exact: true });
  // Look-alikes are one card with kinds (SOW-016): Questionnaire, with the scored one on its own page.
  await gallery.getByRole('searchbox', { name: 'Search items to add' }).fill('questionnaire');
  await gallery.getByRole('option', { name: 'Add questionnaire', exact: true }).waitFor();
  await gallery.getByRole('searchbox', { name: 'Search items to add' }).fill('');
  await gallery.getByRole('tab', { name: 'Speaking and writing', exact: true }).click();
  await gallery.getByRole('button', { name: 'Questionnaire: choose from 2 kinds', exact: true }).click();
  await gallery.locator('.gallery-card:has([data-preview="survey-scored"])').waitFor();
  await t.waitForTimeout(300);
  await shot(t, '4.18-questionnaire-gallery');
  await gallery.locator('.gallery-card:has([data-preview="survey-scored"])').click();
  await gallery.waitFor({ state: 'detached' });
  const items = t.getByRole('button', { name: 'Questionnaire. Click to choose it', exact: true }), added = t.locator('.el-win');
  await items.nth(1).waitFor(); await items.nth(1).click();
  await openSettings();
  await named();
  assert.equal(await added.getByRole('button', { name: /You have a free Saturday/ }).count(), 0, 'the new one is chosen');
  assert.equal(await added.locator('.sv-range').count(), 3, 'a new scored questionnaire starts with three ranges to name');
  // Delete is with the settings (and in the small bar's ⋯ menu, which the open settings cover here).
  await t.locator('.el-win .block-menu.is-inline').getByRole('button', { name: /^Delete/ }).click();
  await items.nth(1).waitFor({ state: 'detached' });
  await t.waitForFunction(({ classId, itemId, taskId }) => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))[`classes/${classId}/items/${itemId}/tasks/${taskId}`].content).split('"type":"survey"').length === 2, d);
  pass('4.18 the Add window adds a scored questionnaire');

  // A learner on a phone answers and sees their profile. Nothing says right or wrong.
  current = 'learner';
  await openLearner(a, 'Mia');
  const block = a.locator('.sv-block[data-survey-id="sv-planner"]');
  await block.locator('.eyebrow').getByText('Questionnaire', { exact: true }).waitFor();
  const send = block.getByRole('button', { name: 'Send and see my result', exact: true });
  assert.equal(await send.isDisabled(), true, 'nothing to send yet');
  await a.getByText('Answer every question to see your result. There are no right or wrong answers.', { exact: true }).waitFor();
  // Two of three questions with points: still not enough for a result.
  await block.locator('.sv-q').nth(0).locator('.sv-choice').nth(2).click();
  await block.locator('.sv-q').nth(1).locator('.sv-choice').nth(1).click();
  await block.locator('.sv-q').nth(3).getByRole('textbox').fill('I write a list on Sunday evening.');
  assert.equal(await send.isDisabled(), true, 'every question with points needs an answer');
  await block.locator('.sv-q').nth(2).getByRole('radio', { name: '4', exact: true }).click();
  assert.equal(await send.isDisabled(), false);
  const wide = await a.evaluate(() => [...document.querySelectorAll('.sv-block, .sv-block *')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1); }).length);
  assert.equal(wide, 0, 'the questionnaire fits a 390 px phone screen');
  await block.locator('.sv-q').nth(1).evaluate(x => x.scrollIntoView({ block: 'start' })); await a.waitForTimeout(200);
  await shot(a, '4.18-questionnaire-learner');
  await send.click();
  // 4 + 2 + 4 = 10: the planner.
  const result = block.locator('.sv-result');
  await result.getByText('You scored 10', { exact: true }).waitFor();
  await result.getByText('The planner', { exact: true }).waitFor();
  await result.getByText('You like to know what’s coming. Lists and diaries are your friends.', { exact: true }).waitFor();
  await result.getByText('There are no right or wrong answers.', { exact: true }).waitFor();
  assert.equal(WRONG.test((await block.innerText()).replace('There are no right or wrong answers.', '')), false, 'no personal answer is marked wrong');
  assert.equal(await a.locator('.sv-block .is-wrong, .sv-block .wrong, .sv-block [aria-invalid="true"]').count(), 0);
  await result.evaluate(x => x.scrollIntoView({ block: 'center' })); await a.waitForTimeout(200);
  await shot(a, '4.18-questionnaire-learner-result');
  const responses = await t.evaluate(({ classId }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(`classes/${classId}/surveyResponses/`)).map(([, v]) => v), d);
  assert.equal(responses.length, 1);
  assert.deepEqual(responses[0].answers, { q1: 2, q2: 1, q3: 3, q4: 'I write a list on Sunday evening.' });
  assert.equal('score' in responses[0] || 'correct' in responses[0] || 'checked' in responses[0], false, 'the answers are kept as they are, with no marks');
  const marked = await t.evaluate(({ classId, taskId }) => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(k => k.startsWith(`classes/${classId}/answers/${taskId}_`)).length, d);
  assert.equal(marked, 0, 'a questionnaire is not a marked answer');
  // Opened again later, the result is still there.
  await a.reload();
  await openLearner(a, 'Mia').catch(() => {});
  await a.locator('.sv-block[data-survey-id="sv-planner"] .sv-result').getByText('The planner', { exact: true }).waitFor();
  pass('4.18 a learner on a phone answers and sees their profile, and nothing is marked wrong');

  // A second learner lands in another range.
  current = 'learner2';
  await openLearner(b, 'Leo');
  await answer(b, [0, 0, 2], 'I don’t plan. I just go.');
  await b.locator('.sv-block[data-survey-id="sv-planner"]').getByRole('button', { name: 'Send and see my result', exact: true }).click();
  // 1 + 1 + 2 = 4: the free spirit.
  await b.locator('.sv-result').getByText('You scored 4', { exact: true }).waitFor();
  await b.locator('.sv-result').getByText('The free spirit', { exact: true }).waitFor();
  pass('4.18 another learner sees another profile');

  // The teacher's results: how many learners in each range, and each learner's result.
  current = 'teacher';
  await t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click();
  await t.getByRole('button', { name: new RegExp('Are you a planner\\?(?:$|\\s)') }).first().click();
  const teacherBlock = t.locator('.sv-block[data-survey-id="sv-planner"]');
  await teacherBlock.locator('.sv-profile-bars').waitFor();
  const bars = await teacherBlock.locator('.sv-profile-bars .sv-bar-row').evaluateAll(rows => rows.map(r => [r.querySelector('.sv-bar-label').childNodes[0].textContent.trim(), r.querySelector('.sv-bar-n').childNodes[0].textContent.trim()]));
  assert.deepEqual(bars, [['The free spirit', '1'], ['The balancer', '0'], ['The planner', '1']]);
  const list = teacherBlock.getByRole('list', { name: 'Each learner’s result' });
  await list.getByText('The planner', { exact: true }).waitFor();
  await list.getByText('The free spirit', { exact: true }).waitFor();
  assert.equal(WRONG.test(await teacherBlock.innerText()), false, 'the teacher’s results mark nothing wrong either');
  await teacherBlock.evaluate(x => x.scrollIntoView({ block: 'start' })); await t.waitForTimeout(300);
  await shot(t, '4.18-questionnaire-teacher-results');
  pass('4.18 the teacher sees how many learners are in each range and each learner’s result');

  // Paper: lettered choices, then the key to add up the score and what each range means.
  current = 'paper';
  const html = await t.evaluate(async ({ survey, title }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    return worksheetHtml('Personality quiz', [{ kind: 'task', task: flattenTask({ title, instructions: 'Answer every question. Then add up your score and read your result.', content: { type: 'doc', content: [survey] } }) }], { header: true, key: true, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Demo class', level: 'B1' });
  }, { survey: SURVEY, title: TITLE });
  const out = await ctx.newPage();
  await out.setContent(html, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, null, { timeout: 30000 });
  const first = await out.locator('.page').first().innerText();
  assert.match(first, /The free spirit/); assert.match(first, /The planner/);
  assert.match(first, /There are no right or wrong answers\./);
  assert.equal(WRONG.test(first.replace('There are no right or wrong answers.', '')), false, 'nothing on the sheet marks an answer wrong');
  const keyPages = await out.locator('.page').evaluateAll(ps => ps.slice(1).map(p => p.innerText).join(' '));
  assert.equal(/Answer key/i.test(keyPages) && /The planner/.test(keyPages), false, 'the questionnaire puts nothing in the answer key');
  await out.locator('.page').first().screenshot({ path: `${SHOTS}/4.18-questionnaire-paper.png` });
  await out.close();
  pass('4.18 the questionnaire prints with the points and what each score range means');

  console.log(`${checks} scored questionnaire screen checks passed.`);
} catch (error) {
  for (const [n, p] of ctx.pages().entries()) await shot(p, `FAIL-survey-${current}-${['teacher', 'mia', 'leo'][n] ?? 'page-' + n}`).catch(() => {});
  throw error;
} finally { await browser.close(); server?.kill(); }
