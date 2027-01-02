// The answers to a survey and its dashboard (src/surveys/Answers.tsx, Dashboard.tsx, DashView.tsx). Journeys of test/smoke.mjs,
// joined in surveys-ui.mjs. The answers are sent through the server's own code (functions/surveys/core.js), as a class would.
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';

const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const idOf = (p) => new URL(p.url()).pathname.split('/')[2];
const dash = (p, id) => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`sharedDocs/${id}`]?.dash, id);
const until = async (p, ok, what) => { for (let i = 0; i < 80; i++) { if (await ok()) return; await p.waitForTimeout(100); } throw Error(`Not so: ${what}`); };
const FORM = (anonymous) => ({ v: 1, intro: '', layout: 'one', anonymous, sections: [{ id: 's1', title: '', text: '', questions: [
  { id: 'q1', type: 'single', prompt: 'How was the speed?', options: ['Too slow', 'Just right', 'Too fast'] },
  { id: 'q2', type: 'scale', prompt: 'How useful was it?', max: 5 },
  { id: 'q3', type: 'text', prompt: 'What was the best part?' },
] }], end: { title: 'Thank you', text: '' } });
/** A survey that has been sent to two classes, and a way to answer it. */
export async function sent(p, BASE, { anonymous = false } = {}) {
  await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name: /^Blank survey/ }).or(p.getByRole('button', { name: 'Make', exact: true })).first().click();
  if (!/\/doc\//.test(p.url())) await p.getByRole('button', { name: /^Blank survey/ }).first().click({ timeout: 4000 }).catch(() => {});
  await p.waitForURL(/\/doc\//); await p.locator('.svc-card').first().waitFor(); const id = idOf(p); await p.waitForTimeout(900);
  const desk = (data) => p.evaluate(async ([id, data]) => {
    const S = await import('/functions/surveys/core.js'), { adminDb: db } = await import('/test/mock/quiz-admin.ts');
    return S.surveyDeskFor({ db, caller: { uid: 'teacher1', token: {} }, data: { id, ...data }, now: Date.now() });
  }, [id, data]);
  const answer = (n, { from = 0, wrote = (k) => `Part ${k}` } = {}) => p.evaluate(async ([id, list]) => {
    const S = await import('/functions/surveys/core.js'), { adminDb: db } = await import('/test/mock/quiz-admin.ts'), s = (await db.doc(`surveys/${id}`).get()).data(), r = s.rounds.at(-1);
    for (const x of list) {
      const c = s.classIds[x.k % s.classIds.length], uid = `seat${x.k}`; await db.doc(`classes/${c}/members/${uid}`).set({ name: `Learner ${x.k}`, classId: c }, { merge: true });
      await S.surveyDoorFor({ db, uid, data: { do: 'send', id, answers: { q1: x.k % 4 ? 1 : 2, q2: 1 + (x.k % 4), ...(x.text ? { q3: x.text } : {}) }, anonymous: s.anonymous, round: r.n, form: r.form, once: `once-once-once-${x.k}` }, now: Date.now() });
    }
  }, [id, Array.from({ length: n }, (_, i) => ({ k: from + i, text: wrote(from + i) }))]);
  await p.evaluate(async ([id, form]) => {
    const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), all = Object.entries(JSON.parse(localStorage.getItem('mockfs'))), mine = all.find(([k, v]) => /^classes\/[^/]+$/.test(k) && v.teacherId === 'teacher1');
    await db.doc('classes/eveningclass').set({ ...mine[1], name: 'B1 Evening', code: 'EVEB12' }); await db.doc(`sharedDocs/${id}`).update({ survey: form, title: 'After the course' });
    window.surveyClasses = [mine[0].split('/')[1], 'eveningclass'];
  }, [id, FORM(anonymous)]);
  if (anonymous) await p.evaluate(async () => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); for (const c of window.surveyClasses) for (let k = 0; k < 6; k++) await db.doc(`classes/${c}/members/more${k}`).set({ name: `More ${k}`, classId: c }); });
  await desk({ do: 'start' }); await desk({ do: 'to', classes: await p.evaluate(() => window.surveyClasses), people: [], org: false });
  return { id, desk, answer };
}
const tab = (p, name) => p.getByRole('tab', { name }).click();
const pick = async (p, label, option) => { await p.getByLabel(label, { exact: true }).first().click(); await p.getByRole('option', { name: option }).click(); };
/** How many people the dashboard is about: said once, and beside a chart only where it is another number. */
const total = (p, n) => p.getByRole('region', { name: 'People who answered' }).getByText(String(n), { exact: true });
const block = (p, name) => p.locator('.dsh-block').filter({ has: p.getByRole('heading', { name, exact: true }) });

async function answers({ p, errors }, BASE, axe) {
  const { id, answer } = await sent(p, BASE);
  await tab(p, 'Answers'); await p.getByRole('heading', { name: 'No answers yet' }).waitFor(); await axe(p, 'Answers with none yet');
  await answer(9, { wrote: (k) => (k === 0 ? '=HYPERLINK("x")' : `Part ${k}`) });
  // By question, and one person at a time with the arrows.
  await p.getByRole('heading', { name: 'How was the speed?' }).waitFor(); await total(p, 9).waitFor(); await p.getByText(/^0 of \d+ answered, and 9 more\.$/).waitFor(); await axe(p, 'Answers by question');
  await p.getByRole('button', { name: 'By person' }).click(); await p.getByText('1 of 9').waitFor(); const first = await p.locator('.sva-person h2').textContent();
  await p.getByRole('button', { name: 'The next person' }).click(); await p.getByText('2 of 9').waitFor(); assert.notEqual(await p.locator('.sva-person h2').textContent(), first); await axe(p, 'One person’s answers');
  // Taken away, they go from the totals too.
  const gone = await p.locator('.sva-person h2').textContent();
  await p.getByRole('button', { name: 'Delete these answers' }).click(); await p.getByText('They go from every total and chart too. You can’t undo this.', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Delete the answers' }).click(); await total(p, 8).waitFor(); await p.getByText(/^0 of \d+ answered, and 8 more\.$/).waitFor();
  await p.getByRole('button', { name: 'Table', exact: true }).click(); await p.locator('.sva-scroll tbody tr').nth(7).waitFor(); assert.equal(await p.locator('.sva-scroll tbody tr').count(), 8); assert.equal(await p.getByRole('button', { name: gone, exact: true }).count(), 0); await axe(p, 'The table of answers');
  const [file] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download a spreadsheet' }).click()]); const book = new ExcelJS.Workbook(); await book.xlsx.readFile(await file.path()); const cells = []; book.eachSheet((w) => w.eachRow((r) => r.eachCell((c) => cells.push(c)))); const text = cells.map((c) => String(c.value)).join('\n');
  assert.match(file.suggestedFilename(), /^After the course.*\.xlsx$/); assert.match(text, /Answered \(.+\)/, 'the time says its zone'); assert.match(text, /How was the speed\?/); assert.ok(cells.some((c) => /HYPERLINK/.test(String(c.value))) && cells.every((c) => !c.formula && typeof c.value !== 'object'), 'nothing in it runs as a formula');
  // A reminder goes to those who haven't answered, once for each press.
  await p.getByRole('button', { name: 'Remind people' }).click(); await p.getByText(/haven’t answered yet\?|who hasn’t answered yet\?/).waitFor(); await p.getByRole('button', { name: 'Send the reminder' }).click(); await p.getByText(/^Sent to /).waitFor();
  // Another round starts with the same questions, and the one before stays.
  assert.equal(await p.getByRole('button', { name: 'Ask again' }).count(), 0, 'an open survey is closed here first'); await p.getByRole('button', { name: 'Close the survey' }).click(); await p.getByText('The survey is closed. Nobody can answer it now.', { exact: false }).waitFor();
  await p.getByRole('button', { name: 'Ask again' }).click(); await p.getByRole('dialog').or(p.getByRole('alertdialog')).getByRole('button', { name: 'Ask again' }).click(); await p.getByText('Round 2 is open.', { exact: false }).waitFor();
  await p.getByRole('heading', { name: 'No answers in this round yet' }).waitFor(); await pick(p, 'Which round', /^Round 1/); await total(p, 8).waitFor(); await p.getByText('Closed · round 1', { exact: true }).waitFor();
  assert.equal(await p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`surveys/${id}`].rounds.length, id), 2);
  assert.equal(errors.length, 0, errors.join('; '));
}

async function dashboard(s, BASE, axe) {
  const { p, errors } = s, { id, desk, answer } = await sent(p, BASE);
  await tab(p, 'Dashboard'); await p.getByText('No answers yet. The charts fill as people answer.').waitFor();
  await answer(12); await total(p, 12).waitFor(); assert.equal(await p.getByText('12 people answered').count(), 0);
  // One height along the bar.
  assert.deepEqual([...new Set(await p.locator('.dsh-bar :is(.btn, .sel)').evaluateAll((l) => l.map((x) => x.offsetHeight)))], [36]);
  { await p.locator('.dsh-block[data-star] .svd-col').first().waitFor(); const bars = await p.locator('.dsh-block[data-star] .svd-col').evaluateAll((l) => l.map((c) => [Number(c.querySelector('b').textContent), c.querySelector('i').getBoundingClientRect().height])), most = Math.max(...bars.map((b) => b[0])), high = Math.max(...bars.map((b) => b[1])); assert.ok(bars.length && high > 40); for (const [n, h] of bars) assert.ok(Math.abs(h / high - n / most) < 0.02, `a bar is as high as its number: ${JSON.stringify(bars)}`); } await axe(p, 'The dashboard a survey has by itself');
  assert.equal(await dash(p, id), undefined, 'looking at it keeps nothing');
  // A click only selects; the arrow keys on its handle and corner move it and change its size.
  const speed = block(p, 'How was the speed?'), order = () => p.locator('.dsh-block').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));
  await speed.click({ position: { x: 40, y: 8 } }); const was = await order(), at = was.indexOf('How was the speed?'); await p.waitForTimeout(900); assert.equal(await dash(p, id), undefined);
  const pane = p.getByRole('complementary', { name: 'Dashboard settings' }); await pane.getByText('What it shows').waitFor(); await axe(p, 'A block chosen');
  await speed.getByRole('button', { name: 'Move How was the speed?' }).press('ArrowUp'); assert.equal((await order()).indexOf('How was the speed?'), at - 1);
  await speed.getByRole('button', { name: 'Size of How was the speed?' }).press('ArrowRight'); await until(p, async () => (await dash(p, id))?.blocks.find((b) => b.q === 'q1').w === 3, 'the block is wider');
  // Dragged by its handle, before another one.
  const grip = await speed.getByRole('button', { name: 'Move How was the speed?' }).boundingBox(), count = await p.locator('.dsh-block').first().boundingBox();
  await p.mouse.move(grip.x + 8, grip.y + 8); await p.mouse.down(); await p.mouse.move(grip.x - 40, grip.y - 20, { steps: 4 }); await p.mouse.move(count.x + 12, count.y + 30, { steps: 6 }); await p.mouse.up(); assert.equal((await order())[0], 'How was the speed?');
  // Another look, and only looks that suit the question.
  await pane.getByLabel('How it looks').click(); const looks = await p.getByRole('option').allTextContents(); assert.ok(!looks.includes('What people wrote') && looks.includes('Table')); await p.getByRole('option', { name: 'Table' }).click(); await speed.locator('table').waitFor();
  // Text between the charts, written in place.
  await p.getByRole('button', { name: 'Add a block' }).click(); await p.getByRole('menuitem', { name: 'Heading', exact: true }).click(); await p.waitForTimeout(150); await p.keyboard.type('What we learned'); await until(p, async () => (await dash(p, id))?.blocks.some((b) => b.text === 'What we learned'), 'the heading');
  const n = await p.locator('.dsh-block').count(); await p.getByRole('button', { name: 'Remove block' }).click(); assert.equal(await p.locator('.dsh-block').count(), n - 1); await p.getByRole('button', { name: 'Undo' }).click(); await p.locator('.dsh-block textarea').waitFor();
  // Two classes, a filter, then two rounds.
  await pick(p, 'Compare', 'Classes and groups'); await block(p, 'How useful was it?').first().getByText('B1 Evening').first().waitFor(); await axe(p, 'Two classes compared');
  await pick(p, 'Compare', 'Everyone together'); await p.getByRole('button', { name: 'Filter', exact: true }).click(); await p.getByRole('menuitem', { name: 'Classes and groups' }).click(); await pick(p, 'Classes and groups: show', 'B1 Evening'); await total(p, 6).waitFor();
  await p.getByRole('button', { name: 'Remove the filter: Classes and groups' }).click(); await total(p, 12).waitFor();
  await desk({ do: 'again' }); await answer(8); await pick(p, 'Compare', 'Rounds'); await speed.getByText('20 answers').waitFor(); await axe(p, 'Two rounds compared');
  // Only the people who answered both: the first eight here. How many there are is beside each average.
  await p.getByText('Only people who answered both').click(); await p.getByText('Only the 8 people who answered every round shown.', { exact: false }).waitFor(); await speed.getByText('16 answers').waitFor(); await axe(p, 'Only those who answered both rounds'); await until(p, async () => (await dash(p, id))?.same === true, 'the choice is kept'); await p.getByText('Only people who answered both').click(); await speed.getByText('20 answers').waitFor();
  await until(p, async () => (await dash(p, id))?.compare === 'rounds', 'the comparison'); await p.reload(); await speed.getByText('20 answers').waitFor(); assert.equal((await order())[0], 'How was the speed?');
  // Shown to anyone with a link: the charts, never the names, and what people wrote only when the maker says so.
  await p.getByRole('button', { name: 'Share the dashboard' }).click(); const win = p.locator('.s2'); await win.getByLabel('Who can open it with the link').click(); await p.getByRole('option', { name: 'Anyone with the link' }).click(); await win.getByText('Anyone with the link can see the dashboard', { exact: false }).waitFor(); await axe(p, 'Sharing a dashboard');
  const token = await p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`surveys/${id}`].board.link.token, id);
  const v = await s.ctx.newPage(); await v.goto(`${BASE}/dev.html?as=signedout`); await v.waitForFunction(() => window.__mockDone, null, { timeout: 30000 }); await v.evaluate(() => sessionStorage.removeItem('mockuid'));
  await v.goto(`${BASE}/dashboard/${token}`); await v.getByRole('heading', { name: 'After the course', level: 1 }).waitFor(); await v.getByText('Written answers aren’t shown here.', { exact: false }).waitFor(); const said = await v.locator('body').innerText();
  assert.doesNotMatch(said, /Learner \d|Part \d|teacher@example/); assert.match(said, /Report this dashboard/); await axe(v, 'A dashboard as it is shared'); for (const w of [390, 320]) { await v.setViewportSize({ width: w, height: 740 }); assert.ok(await wide(v) <= 0, `sideways at ${w}`); } await axe(v, 'A shared dashboard on a phone');
  await win.getByText('Show what people wrote').click(); await until(p, () => p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`surveys/${id}`].board.words, id), 'words shown'); await v.reload(); await v.getByText('Part 1', { exact: true }).first().waitFor();
  await win.getByLabel('Who can open it with the link').click(); await p.getByRole('option', { name: 'Nobody: the link is off' }).click(); await p.getByRole('button', { name: 'Turn off the link' }).click(); await win.getByText('Turn on a link to show it to anyone', { exact: false }).waitFor(); await v.reload(); await v.getByRole('heading', { name: 'You can’t open this dashboard' }).waitFor();
  assert.equal(errors.length, 0, errors.join('; '));
}

async function anonymous({ p, errors }, BASE, axe) {
  const { id, answer } = await sent(p, BASE, { anonymous: true });
  await answer(4); await tab(p, /^Answers/); await p.getByRole('heading', { name: 'The survey is open' }).waitFor(); await p.getByText('nobody sees the answers until you close the survey', { exact: false }).waitFor(); assert.equal(await p.getByRole('button', { name: 'By person' }).count(), 0); assert.equal(await p.getByText('Part 1').count(), 0);
  await tab(p, 'Dashboard'); await p.getByRole('heading', { name: 'The survey is open' }).waitFor(); await p.getByText('nobody sees the answers until you close the survey', { exact: false }).waitFor(); assert.equal(await p.locator('.dsh-block').count(), 0); await p.getByRole('button', { name: 'Arrange the charts to come' }).click(); await p.locator('.dsh-block').first().getByText('This shows when the survey closes.').waitFor(); await p.getByRole('button', { name: 'Hide the charts to come' }).click(); assert.equal(await p.getByText('0 people').count(), 0); assert.equal(await p.getByRole('button', { name: 'Filter', exact: true }).count(), 0);
  await answer(16, { from: 4 }); await p.waitForTimeout(800); assert.equal(await p.getByText('20 people').count(), 0, 'open, it says nothing of how many have answered'); await axe(p, 'An anonymous dashboard while it is open');
  // While it is open there is nothing to compare; when it has closed, the maker is told what comparing does.
  await p.getByRole('button', { name: 'Arrange the charts to come' }).click(); await p.getByLabel('Compare', { exact: true }).first().click(); assert.deepEqual(await p.getByRole('option').allTextContents(), ['Everyone together']); await p.keyboard.press('Escape');
  await tab(p, /^Answers/); await p.getByRole('button', { name: 'Close the survey' }).click(); await p.getByText('You can’t undo this.', { exact: false }).waitFor(); await axe(p, 'Closing an anonymous survey'); await p.getByRole('dialog').or(p.getByRole('alertdialog')).getByRole('button', { name: 'Close the survey' }).click(); await total(p, 20).waitFor(); await p.getByText('Closed · anonymous', { exact: true }).waitFor(); await axe(p, 'An anonymous survey, closed');
  await p.getByRole('button', { name: 'Send', exact: true }).click(); await p.getByText('This survey is closed for good', { exact: false }).waitFor(); assert.equal(await p.getByRole('button', { name: 'Open the survey again' }).count(), 0); await p.getByRole('button', { name: 'Done', exact: true }).click();
  await tab(p, 'Dashboard'); await total(p, 20).waitFor();
  await until(p, async () => { await p.getByLabel('Compare', { exact: true }).first().click(); const l = await p.getByRole('option').allTextContents(); await p.keyboard.press('Escape'); return l.includes('Classes and groups'); }, 'classes can be compared');
  await pick(p, 'Compare', 'Classes and groups'); await p.getByText('nobody can be picked out from two of them', { exact: false }).waitFor(); await p.getByRole('button', { name: 'Compare them' }).click(); await block(p, 'How useful was it?').first().getByText('B1 Evening').first().waitFor();
  assert.equal(await p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))[`surveys/${id}`].rounds[0].final, id), true);
  assert.equal(errors.length, 0, errors.join('; '));
}

async function phone({ p, errors }, BASE, axe) {
  const { id, answer } = await sent(p, BASE); await answer(12);
  for (const width of [390, 320]) {
    await p.setViewportSize({ width, height: 700 }); await p.goto(`${BASE}/doc/${id}?tab=dashboard`); const speed = block(p, 'How was the speed?'), foot = p.getByRole('group', { name: 'Dashboard', exact: true }); await total(p, 12).waitFor(); assert.ok(await wide(p) <= 0, `dashboard sideways at ${width}`); await axe(p, `A dashboard at ${width} px`);
    await speed.locator('h3').click(); for (const b of await foot.getByRole('button').all()) { const r = await b.boundingBox(); assert.ok(r.height >= 44 && r.x >= 0 && r.x + r.width <= width, `${await b.getAttribute('aria-label')} at ${width}`); }
    const place = () => p.locator('.dsh-block').evaluateAll((l) => l.findIndex((x) => x.getAttribute('aria-label') === 'How was the speed?')), was = await place(); await foot.getByRole('button', { name: 'Move later' }).click(); assert.equal(await place(), was + 1); await foot.getByRole('button', { name: 'Move earlier' }).click(); assert.equal(await place(), was);
    await foot.getByRole('button', { name: 'Settings' }).click(); const sheet = p.getByRole('dialog', { name: 'Dashboard settings' }); await sheet.getByText('Tall', { exact: true }).click(); await until(p, async () => (await dash(p, id))?.blocks.find((b) => b.q === 'q1').h === 3, 'a taller block'); await axe(p, `A block’s settings at ${width} px`); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
    await sheet.waitFor({ state: 'detached' }); await tab(p, /^Answers/); await p.getByRole('button', { name: 'By person' }).click(); await p.getByText('1 of 12').waitFor(); assert.ok(await wide(p) <= 0, `answers sideways at ${width}`); await axe(p, `One person’s answers at ${width} px`);
    await p.getByRole('button', { name: 'Table', exact: true }).click(); await p.locator('.sva-scroll tbody tr').first().waitFor(); assert.ok(await wide(p) <= 0); await p.getByRole('button', { name: 'More for these answers' }).click(); await p.getByText('Download a spreadsheet', { exact: true }).waitFor(); await p.keyboard.press('Escape');
  }
  // Held with a finger, a block comes away from the page and goes where it is put down.
  const cdp = await p.context().newCDPSession(p); await p.setViewportSize({ width: 390, height: 844 }); await p.goto(`${BASE}/doc/${id}?tab=dashboard`); const speed = block(p, 'How was the speed?'); await total(p, 12).waitFor(); await speed.scrollIntoViewIfNeeded();
  await p.getByText(/answered, and 12 more\.$/).waitFor(); /* The band has all its lines, so nothing moves under the finger. */ const from = await speed.locator('h3').boundingBox(), first = p.locator('.dsh-block').first(); await first.evaluate((e) => { e.closest('.dsh').scrollTop += e.getBoundingClientRect().top - 130; });
  const a = await speed.locator('h3').boundingBox() ?? from, to = await first.boundingBox(), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', a.x + 20, a.y + 8); await p.waitForTimeout(600); assert.equal(await p.locator('.dsh-block[data-svy-held]').count(), 1); for (let i = 1; i <= 8; i++) { await touch('touchMove', a.x + 20, a.y + 8 + ((to.y + 6 - a.y - 8) * i) / 8); await p.waitForTimeout(30); } await touch('touchEnd');
  assert.equal(await p.locator('.dsh-block').first().getAttribute('aria-label'), 'How was the speed?');
  assert.equal(errors.length, 0, errors.join('; '));
}

// What people wrote, sorted by AI (its stand-in: test/mock/functions.ts), checked by the teacher and only then on the dashboard.
async function themes(s, BASE, axe) {
  const { p, errors } = s; await p.goto(`${BASE}/surveys`);
  await p.evaluate(async () => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), org = (await db.doc('accounts/teacher1').get()).get('org'); if (org) await db.doc(`orgs/${org}`).update({ 'policy.surveyThemes': true }); await db.doc('aiAgreements/teacher1').set({ answer: 'yes' }); });
  const { id, answer } = await sent(p, BASE), words = ['More speaking, please', 'The games with Learner 1', 'I like to speak', 'We talk a lot', 'Some games', 'Write to me: a@example.org', 'Speak more', 'Nothing'];
  await answer(8, { wrote: (k) => words[k] }); await tab(p, /^Answers/); const said = p.locator('.sva-q').filter({ hasText: 'What was the best part?' });
  await said.getByRole('button', { name: 'Find themes with AI' }).click(); const win = p.getByRole('dialog', { name: 'Check the themes' }); await win.getByLabel('Name of theme 1').waitFor({ timeout: 30000 }); await axe(p, 'Checking the themes');
  const sent1 = await p.evaluate(() => localStorage.getItem('mockSurveyThemes')); assert.doesNotMatch(sent1, /Learner|example\.org|After the course/); assert.match(sent1, /\[email\]/);
  assert.equal(await win.getByLabel('Name of theme 1').inputValue(), 'More time to speak'); const sure = win.getByRole('region', { name: 'Not sure' }); await sure.getByText('2 answers').waitFor();
  // Until it is saved it is nowhere else.
  await win.getByRole('button', { name: 'Cancel' }).click(); await said.getByText('Only you can see them until you check and save them.', { exact: false }).waitFor(); await tab(p, 'Dashboard'); await block(p, 'What was the best part?').getByText('More speaking, please').waitFor(); assert.equal(await p.locator('.svd-themes').count(), 0);
  // Moved, renamed, joined and saved.
  await tab(p, /^Answers/); await said.getByRole('button', { name: 'Check the themes' }).click(); await sure.getByRole('button', { name: 'Move “Nothing”' }).click(); await p.getByRole('menuitem', { name: 'Useful games' }).click(); await win.getByRole('region', { name: 'Useful games' }).getByText('3 answers').waitFor();
  await win.getByLabel('Name of theme 1').fill(''); await win.getByRole('button', { name: 'Save the themes' }).click(); await win.getByText('Give every theme a name. Then save.').waitFor(); await win.getByLabel('Name of theme 1').fill('Time to speak');
  await win.getByRole('button', { name: 'Add a theme' }).click(); await win.getByLabel('Name of theme 3').fill('Empty'); await win.getByRole('button', { name: 'More for Empty' }).click(); await p.getByRole('menuitem', { name: 'Join with “Useful games”' }).click();
  await win.getByRole('button', { name: 'Save the themes' }).click(); await win.waitFor({ state: 'detached' }); await said.locator('.svd-themes').getByText('Time to speak').first().waitFor(); await axe(p, 'Themes under Answers');
  await tab(p, 'Dashboard'); const b = p.locator('.dsh-block', { has: p.locator('.svd-themes') }); await b.getByText('Useful games').first().waitFor(); await b.getByText(/^Show 2 more/).first().click(); await b.getByText('We talk a lot').waitFor(); await axe(p, 'Themes on the dashboard');
  // An answer that comes later is in no theme until the teacher says so.
  await answer(1, { from: 20, wrote: () => 'Brand new idea' }); await tab(p, /^Answers/); await said.getByText('2 answers in no theme.').waitFor();
  for (const width of [390, 320]) { await p.setViewportSize({ width, height: 740 }); await p.goto(`${BASE}/doc/${id}?tab=answers`); await said.getByRole('button', { name: 'Change the themes' }).click(); const w = p.getByRole('dialog', { name: 'Change the themes' }); await w.getByLabel('Name of theme 1').waitFor(); await p.waitForTimeout(400); assert.ok(await wide(p) <= 0, `sideways at ${width}`); const m = await w.getByRole('button', { name: /^Move “/ }).first().boundingBox(); assert.ok(m.height >= 44 && m.x + m.width <= width); await axe(p, `Checking themes at ${width} px`); await w.getByRole('button', { name: 'Cancel' }).click(); }
  assert.equal(errors.length, 0, errors.join('; '));
}

// Five thousand answers, the most a round takes: the page gets totals, never the answers. A colleague reads it on screen.
async function many(s, BASE, axe) {
  const { p, errors } = s, { id, desk } = await sent(p, BASE);
  await p.evaluate(async (id) => {
    const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), s = (await db.doc(`surveys/${id}`).get()).data(), r = s.rounds[0], per = 500;
    for (let k = 0; k < 10; k++) await db.doc(`surveys/${id}/packs/${r.n}_in0_${k}`).set({ round: r.n, side: 'in', batch: 0, uids: [], rows: JSON.stringify(Array.from({ length: per }, (_, i) => ({ i: `${k}x${i}`, f: s.classIds[i % 2], d: '2026-12-01', t: 1, n: 'A person', a: { q1: i % 3, q2: i % 5, ...(i % 4 ? {} : { q3: `Said ${i % 40}` }) } }))) });
    await db.doc(`surveys/${id}`).set({ ...s, locked: true, rounds: [{ ...r, count: 5000, packs: 10, v: r.v + 1, by: { [s.classIds[0]]: 2500, [s.classIds[1]]: 2500 } }] });
  }, id);
  const open = async (q, path) => { const t = Date.now(); await q.goto(BASE + path); await total(q, 5000).waitFor(); return Date.now() - t; };
  const first = await open(p, `/doc/${id}?tab=dashboard`), later = await open(p, `/doc/${id}?tab=dashboard`), big = await p.evaluate(async (id) => { const S = await import('/functions/surveys/core.js'), { adminDb: db } = await import('/test/mock/quiz-admin.ts'), t = performance.now(), r = await S.surveyDeskFor({ db, caller: { uid: 'teacher1', token: {} }, data: { id, do: 'results' }, now: Date.now() }); return { size: JSON.stringify(r).length, ms: Math.round(performance.now() - t) }; }, id);
  assert.ok(big.size < 40000, `what the page is sent stays small: ${big.size}`); assert.ok(later < 20000, `${later} ms`); console.log(`  5000 answers: ${first} ms the first time, ${later} ms again, page and all; ${big.size} characters sent, ${big.ms} ms to get them`);
  await pick(p, 'Compare', 'Classes and groups'); await block(p, 'How useful was it?').first().getByText('B1 Evening').first().waitFor(); await axe(p, 'A dashboard of 5000 answers');
  // A colleague it was shown to opens it from their own account; one it wasn't shown to can't.
  const mate = await p.evaluate(async () => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), org = (await db.doc('accounts/teacher1').get()).get('org') ?? null, all = JSON.parse(localStorage.getItem('mockauth') ?? '{}'); for (const u of ['mate1', 'mate2']) { all[u] = { uid: u, email: `${u}@example.com`, displayName: u === 'mate1' ? 'Robin Lane' : 'Kim Park', password: 'x' }; await db.doc(`users/${u}`).set({ role: 'teacher', displayName: all[u].displayName, email: all[u].email }); await db.doc(`accounts/${u}`).set(org ? { org } : {}); } localStorage.setItem('mockauth', JSON.stringify(all)); return 'mate1'; });
  await desk({ do: 'board', people: [mate] });
  for (const [who, sees] of [['mate1', true], ['mate2', false]]) {
    const v = await s.ctx.newPage(); await v.addInitScript((u) => sessionStorage.setItem('mockuid', u), who); await v.goto(`${BASE}/surveys/${id}/dashboard`);
    if (!sees) { await v.getByRole('heading', { name: 'You can’t open this dashboard' }).waitFor(); await v.close(); continue; }
    await v.getByRole('heading', { name: 'After the course', level: 1 }).waitFor(); await total(v, 5000).waitFor(); await v.getByText('B1 Evening').first().waitFor(); assert.doesNotMatch(await v.locator('body').innerText(), /A person|Said \d/); assert.equal(await v.getByRole('button', { name: 'Add a block' }).count(), 0);
    for (const w of [1280, 390, 320]) { await v.setViewportSize({ width: w, height: 800 }); assert.ok(await wide(v) <= 0, `sideways at ${w}`); } await axe(v, 'A dashboard a colleague was shown'); await v.close();
  }
  assert.equal(errors.length, 0, errors.join('; '));
}

export const surveyResultJourneys = {
  'Surveys: AI suggests themes, the teacher checks them, then they show': themes,
  'Surveys: five thousand answers, and a colleague who is shown the dashboard': many,
  'Surveys: answers by question, by person and in a table, and another round': answers,
  'Surveys: a dashboard is made, compared and shared': dashboard,
  'Surveys: an anonymous dashboard shows nobody': anonymous,
  'Surveys: answers and a dashboard on a phone': phone,
};
