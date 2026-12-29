// Small things that went wrong in live lessons, exams, Home and classes, on screen: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const asLearner = async (ctx, BASE, name) => {
  const p = await ctx.newPage(); await p.goto(`${BASE}/dev.html?as=${name}`);
  await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid'))); return p;
};
const text = (t) => ({ type: 'text', text: t }), para = (...content) => ({ type: 'paragraph', content });
const gap = (id, answer) => para(text('Yesterday I '), { type: 'gap', attrs: { id, answers: [answer] } });
const SHOWN = [
  { id: 'q1', node: { type: 'mcq', attrs: { id: 'q1', question: 'Why did she stay at home?', options: ['She was tired.', 'The weather was bad.', 'She had to work.'], correct: [1] } }, says: 'The weather was bad.' },
  { id: 'q2', node: gap('q2', 'went'), says: 'went' },
  { id: 'q3', node: para(text('She walks '), { type: 'choice', attrs: { id: 'q3', options: ['to', 'at'], correct: [0] } }), says: 'to' },
  { id: 'q4', node: { type: 'order', attrs: { id: 'q4', sentence: 'She has never been to Japan' } }, says: 'She has never been to Japan' },
];
// A lesson put in the demo class, with one task for each list of content. `more` is for the lesson itself.
const keyOf = (n) => n.type === 'gap' ? { kind: 'gap', answers: n.attrs.answers } : ['mcq', 'choice'].includes(n.type) ? { kind: 'mcq', correct: n.attrs.correct[0] } : n.type === 'order' ? { kind: 'order', answer: n.attrs.sentence } : null;
const keys = (content) => Object.fromEntries(content.flatMap((n) => [n, ...(n.content ?? [])]).filter(keyOf).map((n) => [n.attrs.id, keyOf(n)]));
const lesson = (p, d, id, tasks, more = {}) => p.evaluate(({ d, id, tasks, more, keys }) => {
  const fs = JSON.parse(localStorage.mockfs), at = `classes/${d.classId}/items/${id}`;
  fs[at] = { ...fs[`classes/${d.classId}/items/${d.itemId}`], title: 'About yesterday', type: 'lesson', order: 95, hidden: false, locked: false, topicId: null, schedule: null, taskCount: tasks.length, ...more };
  tasks.forEach((content, i) => { fs[`${at}/tasks/${id}-${i + 1}`] = { kind: 'task', title: `Yesterday ${i + 1}`, instructions: 'Complete the sentence.', order: i, hidden: false, locked: false, content: { type: 'doc', content } }; fs[`${at}/tasks/${id}-${i + 1}/private/key`] = keys[i]; });
  localStorage.mockfs = JSON.stringify(fs);
}, { d, id, tasks, more, keys: tasks.map(keys) });

async function answersAndHands(s, BASE) {
  const { p: T, ctx, demo: d } = s;
  await lesson(T, d, 'shown', [SHOWN.map((q) => q.node)]);
  await T.goto(`${BASE}/class/${d.classId}/lesson/shown?teach=1`); await T.getByRole('button', { name: 'End the lesson' }).waitFor({ timeout: 60000 });
  const M = await asLearner(ctx, BASE, 'Mia'); await M.goto(`${BASE}/learn/shown`); await M.locator('.task-frame [data-qid="q1"], .task-frame .opts').first().waitFor();
  await T.locator('.cp-way .tp-pick').click(); await T.locator('.cp-way').getByRole('option', { name: /^On their own/ }).click();
  // Only Mia is here, so only she can be “not started”.
  const roster = await T.evaluate((c) => Object.keys(JSON.parse(localStorage.mockfs)).filter((k) => new RegExp(`^classes/${c}/learners/[^/]+$`).test(k)).length, d.classId);
  assert.ok(roster > 1, 'the class needs learners who are away');
  await until(T, 'Not started counts learners who are not here', async () => /^1\D/.test((await T.locator('.lp-stat.s-waiting').innerText()).trim()) || /\D1$/.test((await T.locator('.lp-stat.s-waiting').innerText()).trim()));
  // One at a time, then all: each kind of question shows its answer to a learner on their own.
  const shown = () => M.locator('.task-frame .reveal-ans').allInnerTexts().then((x) => x.map((t) => t.trim()));
  await T.locator('.frame-foot, .task-frame').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  for (let n = 1; n <= SHOWN.length; n++) {
    await T.keyboard.press('Shift+R');
    await until(M, `after ${n} answers one at a time`, async () => (await shown()).length === n);
    assert.deepEqual(await shown(), SHOWN.slice(0, n).map((q) => q.says));
  }
  await T.keyboard.press('h'); await until(M, 'the answers did not hide again', async () => !(await shown()).length);
  await T.getByRole('button', { name: 'Show the answers' }).first().click();
  await until(M, 'not every answer is shown', async () => (await shown()).length === SHOWN.length);
  // A hand up belongs to this lesson.
  await M.getByRole('button', { name: 'Hand up' }).click();
  const up = () => T.evaluate((c) => Object.entries(JSON.parse(localStorage.mockrtdb ?? '{}')).filter(([k]) => k.includes(`sessions/${c}/signals`)).some(([, v]) => JSON.stringify(v).includes('"hand":true')) || (localStorage.mockrtdb ?? '').includes('"hand":true'), d.classId);
  await until(T, 'the hand is not up', up);
  await T.getByRole('button', { name: 'End the lesson' }).first().click(); await T.getByRole('dialog').getByRole('button', { name: 'End the lesson' }).click();
  await until(T, 'the hand is still up after the lesson', async () => !(await up()));
}

async function examStartAndHandIn(s, BASE) {
  const { p: T, ctx, demo: d } = s;
  await lesson(T, d, 'paper', [[gap('q1', 'went'), gap('q2', 'saw')], [gap('q3', 'had')]], { type: 'exam', exam: { minutes: 30 } });
  const M = await asLearner(ctx, BASE, 'Mia'); await M.goto(`${BASE}/learn/paper`);
  const start = M.getByRole('button', { name: 'Start the exam' }); await start.waitFor({ timeout: 60000 });
  const page = () => M.locator('main, .shell').first().innerText();
  assert.doesNotMatch(await page(), /Yesterday 1|Yesterday 2|Complete the sentence/);
  assert.equal(await M.getByRole('button', { name: 'Next task' }).count(), 0, 'no way to the next part before Start');
  await start.click(); await M.getByRole('textbox', { name: 'Question 1', exact: true }).fill('went');
  const handIn = M.getByRole('button', { name: 'Hand in the exam' }), main = () => handIn.evaluate((e) => e.classList.contains('primary'));
  await M.getByRole('button', { name: 'Next part' }).waitFor(); assert.equal(await handIn.count(), 0, 'Hand in waits for the last part');
  await M.getByRole('button', { name: /^Next/ }).first().click(); await until(M, 'Hand in is the main button in the last part', main);
  await handIn.click();
  const ask = M.getByRole('dialog').or(M.getByRole('alertdialog')).last(); await ask.waitFor();
  assert.match(await ask.innerText(), /2 answers are empty/);
}

async function homeAndClass(s, BASE) {
  const { p, demo: d } = s;
  // A session of the calendar comes before the lesson with a time of its own. Home waits for the calendar.
  // Tomorrow at midday: “in 26 hours” is the day after tomorrow once it is late in the evening.
  const noon = await p.evaluate(() => { const t = new Date(); t.setDate(t.getDate() + 1); return t.setHours(12, 0, 0, 0); });
  await lesson(p, d, 'later', [[gap('q1', 'went')]], { schedule: { at: noon }, title: 'The later lesson' });
  await p.evaluate(() => { const fs = JSON.parse(localStorage.mockfs); fs['sessions/first'] = { owner: 'teacher1', ownerName: 'Arda', kind: 'meeting', title: 'The first thing', classId: null, itemId: null, start: Date.now() + 3600e3, mins: 30, attendees: [], online: false, tz: 'Europe/London', at: Date.now() }; localStorage.mockfs = JSON.stringify(fs); });
  await p.addInitScript(() => { window.__desk = []; new MutationObserver(() => { const t = document.getElementById('hm-next')?.textContent; if (t && window.__desk.at(-1) !== t) window.__desk.push(t); }).observe(document, { childList: true, subtree: true, characterData: true }); });
  await p.goto(`${BASE}/`); await p.locator('#hm-next').waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
  const desk = await p.evaluate(() => window.__desk); assert.equal(desk.length, 1, `Home changed its mind: ${desk.join(' → ')}`); assert.equal(desk[0], 'The first thing');
  // The class and Home say the time the same way.
  await p.goto(`${BASE}/class/${d.classId}`); await p.locator('.ch-when').waitFor(); assert.match(await p.locator('.ch-when').innerText(), /(Today|Tomorrow), \d\d:\d\d/i);
  // Results, from a lesson low in the list, opens at its top.
  await p.setViewportSize({ width: 1200, height: 500 });
  const row = p.locator('.cw-row', { hasText: 'The later lesson' }).first(); await row.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await row.click({ button: 'right' }); await p.getByRole('menuitem', { name: 'Results' }).click(); await p.locator('.rp-back').waitFor(); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => Math.max(window.scrollY, document.querySelector('.shell')?.scrollTop ?? 0)), 0, 'Results opened part of the way down');
}
// A quick drag that ends outside the learner's words marks those words only, and still offers the codes.
async function markingDrag(s, BASE) {
  const { p, ctx, demo: d } = s;
  await lesson(p, d, 'story', [[{ type: 'writing', attrs: { id: 'w', minWords: 0, points: 10, rubric: 'none', criteria: [] } }]], { title: 'A story' });
  const M = await asLearner(ctx, BASE, 'Mia'); await M.goto(`${BASE}/learn/story`); await M.locator('.writing-q textarea').fill('Last summer I have gone to Japan with my cousin. We wanted to visit Kyoto, but we took the wrong train.');
  await M.getByRole('button', { name: 'Hand in', exact: true }).click(); await M.waitForTimeout(1500); await M.close();
  await p.goto(`${BASE}/class/${d.classId}?tab=reports`); await p.getByRole('tab', { name: /^To mark/ }).click({ timeout: 60000 });
  await p.locator('.rp-marks button').filter({ hasText: 'A story' }).first().click(); const words = p.locator('.wn .am-text').first(); await words.waitFor(); await p.waitForTimeout(900);
  const drag = async (x, y, to) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(...to); await p.mouse.up(); await p.waitForTimeout(400); };
  const inside = () => p.evaluate(() => { const g = getSelection(), r = g.rangeCount ? g.getRangeAt(0) : null, w = document.querySelector('.wn .am-text'); return !!r && !r.collapsed && w.contains(r.startContainer) && w.contains(r.endContainer); });
  let r = await words.boundingBox(); await drag(r.x + 20, r.y + 25, [r.x + 90, r.y + 25]);
  await p.locator('.cx-layer button').first().click(); await p.locator('.mk-codes-all button').first().click(); await p.locator('.am-coded').first().waitFor();
  r = await words.boundingBox(); const win = await p.locator('.wn').last().boundingBox();
  await drag(r.x + 40, r.y + 57, [win.x + win.width - 60, win.y + win.height - 90]);
  assert.ok(await inside(), 'the drag took in more than the learner’s words'); await p.locator('.cx-layer button').first().waitFor();
}
export const smallFaultJourneys = {
  'Marking: a drag past the learner’s words keeps to them, and offers the codes': markingDrag,
  'Teach live: every kind of answer shows to learners on their own, only who is here is counted, and hands go down at the end': answersAndHands,
  'An exam: nothing of it before Start, Hand in waits for the last part and says how many answers are empty': examStartAndHandIn,
  'Home waits for the calendar, a lesson is Today or Tomorrow everywhere, and Results opens at the top': homeAndClass,
};
