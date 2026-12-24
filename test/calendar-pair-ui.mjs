// SOW-008 4.21 Find a time together: a teacher and three learners on phones against the Firebase
// stand-ins. Each learner sees only their own week; both partners confirm the one time they share.
// Then the editor, the printed cards and the answer key.
// Uses the test server on port 5197 and starts it when it is not running.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';

const BASE = process.env.BASE_URL ?? 'http://localhost:5197';
const SHOTS = process.env.SHOTS_DIR ?? 'outputs/communicative';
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
const t = await ctx.newPage(), a = await ctx.newPage(), b = await ctx.newPage(), c = await ctx.newPage(), errors = [];
const learners = [a, b, c];
for (const p of [t, ...learners]) p.on('pageerror', e => errors.push(e.message));
for (const p of learners) await p.setViewportSize({ width: 390, height: 844 });
let checks = 0;
const pass = label => { assert.deepEqual(errors, []); checks++; console.log('PASS', label); };
const shot = (p, name) => p.screenshot({ path: `${SHOTS}/${name}.png` });
const A = ['0@14:00', '0@17:00', '1@15:00', '2@16:00', '3@14:00', '3@17:00', '4@15:00'];
const B = ['0@15:00', '1@14:00', '1@17:00', '2@14:00', '2@16:00', '3@15:00', '4@16:00'];
const TITLE = 'Meet your partner';
const NODE = { type: 'calendar', attrs: { id: 'ui-cal', title: 'Find a time together', view: 'week', start: '', days: 5, weekday: 0, from: 14, to: 18, step: 60, mode: 'slots', shared: false, review: false, slots: [], expect: [], pair: { free: { A, B } } } };
async function fitsPhone(p) {
  const wide = await p.evaluate(() => [...document.querySelectorAll('.cal-pair, .cal-pair *')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 1 && !x.closest('.cal-grid') && (r.right > innerWidth + 1 || r.left < -1); }).map(x => `${x.tagName}.${String(x.className).slice(0, 40)}`));
  assert.deepEqual(wide, [], 'Find a time together fits a 390 px phone screen');
  const grid = await p.locator('.cal-pair .cal-grid').first().evaluate(x => ({ scroll: x.scrollWidth, width: x.clientWidth, tags: [...x.querySelectorAll('.cal-free small')].filter(t => { const c = getComputedStyle(t.parentElement); return t.getBoundingClientRect().right > t.parentElement.getBoundingClientRect().right - parseFloat(c.borderRightWidth) - parseFloat(c.paddingRight) + 0.5; }).length }));
  assert.ok(grid.scroll <= grid.width + 1, `a five-day week fits without scrolling sideways (${grid.scroll} > ${grid.width})`); assert.equal(grid.tags, 0, 'labels stay inside their cells');
}
const focus = (p, selector = '.cal-pair') => p.locator(selector).first().evaluate(x => x.scrollIntoView({ block: 'start' }));

try {
  await t.goto(BASE + '/dev.html?seed&as=teacher');
  await t.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.getItem('mockdemo'); }, null, { timeout: 180000 });
  await t.waitForLoadState('networkidle');
  const d = await t.evaluate(async ({ node, title }) => {
    const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
    const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`, store = JSON.parse(localStorage.getItem('mockfs'));
    for (const k of Object.keys(store)) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
    const roster = Object.entries(store).filter(([k]) => k.startsWith(`classes/${d.classId}/learners/`));
    const keep = ['Mia', 'Leo', 'Sara'];
    for (const [k, v] of roster) if (!keep.some(name => String(v.displayName).startsWith(name))) await fs.deleteDoc(fs.doc({}, k));
    const id = name => roster.find(([, v]) => String(v.displayName).startsWith(name))[0].split('/').pop();
    d.uids = Object.fromEntries(keep.map(name => [name, String(roster.find(([, v]) => String(v.displayName).startsWith(name))[1].authUid)]));
    // Mia and Leo are a pair (Mia is Learner A); Sara has no partner yet.
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/groupSets/pairs`), { name: 'Pairs', groups: [{ id: 'p1', name: 'Pair 1', members: [id('Mia'), id('Leo')] }, { id: 'p2', name: 'Pair 2', members: [id('Sara')] }] });
    await fs.setDoc(fs.doc({}, `classes/${d.classId}/live/state`), { groupSetId: 'pairs' }, { merge: true });
    await addTask(d.classId, d.itemId, 0, 'task', { title, instructions: 'Ask and answer. Find one hour when you are both free.', content: { type: 'doc', content: [node] } });
    return d;
  }, { node: NODE, title: TITLE });
  const store = () => t.evaluate(() => JSON.parse(localStorage.getItem('mockfs')));
  // Saving keeps both weeks out of everything a learner can read.
  const saved = await store();
  const pub = Object.entries(saved).filter(([k]) => k.startsWith(`classes/${d.classId}/items/${d.itemId}/tasks/`) && !k.includes('/private/activities'));
  for (const slot of A.filter(x => !B.includes(x))) assert.ok(!JSON.stringify(pub).includes(slot), `the learners’ copy and key must not hold ${slot}`);
  pass('4.21 saving keeps both weeks in the teacher-only document');

  // One phone at a time: the Firebase stand-in keeps everything in one localStorage entry,
  // and tabs that write it at the same moment can lose each other's writes.
  await t.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`); await t.waitForLoadState('networkidle');
  for (const [p, name, ready] of [[a, 'Mia', '.cal-pair-brief'], [b, 'Leo', '.cal-pair-brief'], [c, 'Sara', '.cal-pair-note']]) {
    await p.goto(`${BASE}/learn/${d.itemId}?as=${name}`);
    const toggle = p.locator('.mobile-task-toggle[aria-expanded="false"]');
    if (await toggle.isVisible().catch(() => false)) await toggle.click();
    const open = p.getByRole('button', { name: new RegExp(TITLE) }).first();
    if (await open.isVisible().catch(() => false)) await open.click();
    await p.locator(ready).waitFor(); await p.waitForLoadState('networkidle');
  }
  assert.match(await a.locator('.cal-pair-brief').innerText(), /Learner A[\s\S]*meet Leo/i);
  assert.match(await b.locator('.cal-pair-brief').innerText(), /Learner B[\s\S]*meet Mia/i);
  assert.match(await c.locator('.cal-pair-note').innerText(), /Your teacher will put you with a partner\./);
  // Each phone shows only its own free times; the partner's free times are not on the page at all.
  const freeOn = p => p.locator('.cal-pair button.cal-free').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label')));
  assert.equal((await freeOn(a)).length, A.length); assert.equal((await freeOn(b)).length, B.length);
  assert.ok(!(await a.content()).includes('Monday, 3 pm to 4 pm, free'), 'Mia’s page must not show Leo’s Monday 3 pm');
  const views = await store();
  const viewOf = name => Object.entries(views).find(([k]) => k.startsWith(`classes/${d.classId}/activities/`) && k.endsWith(`_cal-ui-cal/views/${d.uids[name]}`))?.[1];
  const mia = viewOf('Mia'), leo = viewOf('Leo');
  assert.deepEqual(mia.calendarPair.free, A); assert.deepEqual(leo.calendarPair.free, B);
  for (const slot of B.filter(x => !A.includes(x))) assert.ok(!JSON.stringify(mia).includes(slot));
  await fitsPhone(a); await fitsPhone(b);
  await focus(a); await shot(a, '4.21-calendar-learner-a');
  await focus(c); await shot(c, '4.21-calendar-no-partner');
  pass('4.21 the role comes from the class pairs; each learner sees only their own week; Sara waits');

  // Mia suggests Monday at 2 pm. The suggestion doesn't confirm the time.
  await a.getByRole('button', { name: 'Monday, 2 pm to 3 pm, free' }).click();
  await a.getByRole('button', { name: 'Suggest Monday, 2 pm to 3 pm' }).click();
  await a.getByRole('button', { name: /^Waiting for Leo/ }).waitFor();
  await b.locator('.cal-pair-offer', { hasText: /Mia.* suggests/ }).waitFor();
  assert.match(await b.locator('.cal-pair-panel').innerText(), /You’re busy then\. Choose a free time and suggest it\./);
  assert.equal(await b.getByRole('button', { name: 'Confirm time' }).count(), 0);
  await fitsPhone(b); await focus(b, '.cal-pair-panel'); await shot(b, '4.21-calendar-learner-b-busy');
  // Leo is busy, so he suggests Wednesday at 4 pm without saying why.
  await b.getByRole('button', { name: 'Wednesday, 4 pm to 5 pm, free' }).click();
  await b.getByRole('button', { name: 'Suggest Wednesday, 4 pm to 5 pm' }).click();
  await a.locator('.cal-pair-offer', { hasText: /Leo.* suggests/ }).waitFor();
  await a.getByRole('button', { name: 'Confirm time' }).click();
  await a.locator('.cal-pair-state', { hasText: 'Waiting for your partner to confirm.' }).waitFor();
  await focus(a, '.cal-pair-panel'); await shot(a, '4.21-calendar-learner-a-waiting');
  pass('4.21 a suggestion waits for the partner; a busy partner suggests another time; the first to confirm waits');

  await b.getByRole('button', { name: 'Confirm time' }).click();
  for (const p of [a, b]) await p.locator('.cal-pair-panel.done', { hasText: 'Wednesday, 4 pm to 5 pm' }).waitFor();
  await focus(b); await shot(b, '4.21-calendar-agreed');
  // In Teaching mode the teacher sees each pair's progress, never their weeks.
  await t.locator('.mode-btn').click(); await t.getByRole('menuitemradio', { name: /Teaching/ }).click();
  const teacher = t.locator('.cal-pair-teacher');
  if (!await teacher.isVisible().catch(() => false)) await t.getByRole('button', { name: new RegExp(TITLE) }).first().click();
  await t.locator('.cal-pair-count', { hasText: '1 of 1 pair has agreed a time.' }).waitFor();
  assert.match(await t.locator('.cal-pair-rooms').innerText(), /Agreed: Wednesday, 4 pm to 5 pm/);
  await focus(t, '.cal-pair'); await shot(t, '4.21-calendar-teacher');
  // The agreed time is in Mia's answer, so checking gives her the point.
  const answered = (timeout) => a.waitForFunction(({ classId, uid }) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => k.startsWith(`classes/${classId}/answers/`) && k.endsWith('_' + uid) && v.responses?.['ui-cal']?.cal?.a === '2@16:00'), { classId: d.classId, uid: d.uids.Mia }, { timeout });
  // Mia and Leo save their answers at the same moment. The stand-in can lose one of two writes made in the
  // same instant from two tabs (Firestore can't); then opening the task again puts the agreed time back.
  if (!await answered(20000).then(() => true, () => false)) {
    await a.reload(); await a.waitForLoadState('networkidle');
    const toggle = a.locator('.mobile-task-toggle[aria-expanded="false"]');
    if (await toggle.isVisible().catch(() => false)) await toggle.click();
    const open = a.getByRole('button', { name: new RegExp(TITLE) }).first();
    if (await open.isVisible().catch(() => false)) await open.click();
    await a.locator('.cal-pair-panel.done').waitFor(); await answered(60000);
  }
  pass('4.21 both confirm the same free time: both see it, the answer has it, and the teacher sees one agreed pair');

  // The editor: Find a time together beside the other calendar modes, the two weeks, the one shared time.
  const e = await ctx.newPage(); e.on('pageerror', x => errors.push(x.message));
  await e.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
  await e.getByRole('button', { name: new RegExp(TITLE) }).first().click();
  const edit = e.getByRole('button', { name: 'Edit the lesson', exact: true });
  await e.locator('.cal-node').or(edit).first().waitFor();
  if (await edit.isVisible()) await edit.click();
  // On the page it looks as learners see it. Chosen, its two weeks and its modes are in its tab of the pane at the right.
  await e.waitForLoadState('networkidle'); await e.locator('.ProseMirror :is(.ar-rest, .cal-node)').first().click();
  await e.locator('.el-tabs [role="tab"]').nth(1).click();
  await e.locator('.cal-node .cal-pair-check').waitFor();
  assert.equal(await e.getByRole('radio', { name: 'Find a time together' }).getAttribute('aria-checked'), 'true');
  assert.match(await e.locator('.cal-pair-check').innerText(), /Both learners are free on Wednesday, 4 pm to 5 pm\./);
  await e.locator('.cal-node').evaluate(x => x.scrollIntoView({ block: 'start' })); await e.waitForTimeout(300);
  await shot(e, '4.21-calendar-editor');
  // A second shared time: the teacher is told straight away, and both weeks are kept.
  await e.getByRole('radio', { name: /Learner B’s week/ }).click();
  await e.getByRole('button', { name: /^Monday, 2 pm to 3 pm: busy for Learner B/ }).click();
  assert.match(await e.locator('.cal-pair-check').innerText(), /There are two possible times\. Leave one time free for both learners\./);
  await shot(e, '4.21-calendar-editor-two-times');
  await e.getByRole('button', { name: /^Monday, 2 pm to 3 pm: free for Learner B/ }).click();
  assert.match(await e.locator('.cal-pair-check').innerText(), /Both learners are free on Wednesday/);
  // The other modes still open as before.
  await e.getByRole('radio', { name: 'Fill the slots' }).click();
  await e.locator('.cal-node .cal-hint', { hasText: 'Click + to add an event or a blank.' }).waitFor();
  await e.getByRole('radio', { name: 'Find a time together' }).click();
  assert.match(await e.locator('.cal-pair-check').innerText(), /Both learners are free on Wednesday/, 'switching modes keeps both weeks');
  await e.close();
  pass('4.21 the editor counts shared times as the teacher changes them and keeps both weeks');

  // Paper: Learner A's card on top, Learner B's below, a dashed line to cut; the key names the time.
  const html = await t.evaluate(async ({ node, title }) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    return worksheetHtml('Find a time together', [{ kind: 'task', task: flattenTask({ title, instructions: 'Ask and answer. Find one hour when you are both free.', content: { type: 'doc', content: [node] } }) }], { header: true, key: true, paper: 'A4', columns: 1, accent: '#5b8881', className: 'Demo class', level: 'A2' });
  }, { node: NODE, title: TITLE });
  const out = await ctx.newPage();
  await out.setContent(html, { waitUntil: 'domcontentloaded' }); await out.waitForFunction(() => window.__laidOut, null, { timeout: 30000 });
  const paper = await out.evaluate(() => {
    const cards = [...document.querySelectorAll('.page .cal-pp-card')], cut = document.querySelector('.page .cal-pp-cut');
    const box = x => x.getBoundingClientRect();
    return {
      cards: cards.length, roles: cards.map(x => x.querySelector('.cal-pp-role')?.textContent), free: cards.map(x => x.querySelectorAll('.cal-pp-free').length),
      order: cards.length === 2 && cut ? box(cards[0]).bottom <= box(cut).top + 1 && box(cut).bottom <= box(cards[1]).top + 1 : false,
      samePage: cards.length === 2 && cards[0].closest('.page') === cards[1].closest('.page'),
      spill: cards.filter(x => { const r = box(x), page = box(x.closest('.page')); return r.right > page.right + 1 || r.bottom > page.bottom + 1; }).length,
      text: document.body.innerText,
      // House style for cut-out cards: each card has its own dashed border, and both are the same size.
      dashed: cards.map(x => getComputedStyle(x).borderTopStyle),
      sizes: cards.map(x => [Math.round(box(x).width), Math.round(box(x).height)]),
      // A task with one question has no number (as on screen).
      numbers: [...document.querySelectorAll('.page .cal-p-title .qn')].length,
    };
  });
  assert.equal(paper.cards, 2); assert.deepEqual(paper.roles, ['Learner A', 'Learner B']); assert.deepEqual(paper.free, [A.length, B.length]);
  assert.ok(paper.order, 'A on top, the cut line, then B'); assert.ok(paper.samePage); assert.equal(paper.spill, 0);
  assert.match(paper.text, /Both learners are free: Wednesday, 4 pm to 5 pm/);
  assert.deepEqual(paper.dashed, ['dashed', 'dashed'], 'two separate cut-out cards, each with a dashed border');
  assert.deepEqual(paper.sizes[0], paper.sizes[1], 'the two cards are the same size');
  assert.equal(paper.numbers, 0, 'a task with one question has no number on paper');
  await out.locator('.page', { has: out.locator('.cal-pp-card') }).first().screenshot({ path: `${SHOTS}/4.21-calendar-paper.png` });
  await out.close();
  pass('4.21 prints two cards to cut apart, and the key names the one shared time');
  console.log(`${checks} Find a time together screen checks passed.`);
} catch (error) {
  for (const [n, p] of [t, ...learners].entries()) await p.screenshot({ path: `${SHOTS}/failed-4.21-${n}.png` }).catch(() => {});
  throw error;
} finally {
  await browser.close();
  server?.kill();
}
