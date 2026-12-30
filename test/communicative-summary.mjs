// Find someone who, surveys and cue cards in the mock app. In the lesson editor each is shown as learners see
// it, at rest and while editing (editing an activity never changes its look): its words are typed on it, and
// the edit window beside it has the chosen part, the whole activity, More settings and everything as a list,
// with Try it, See it on paper and the Hub's ideas at its foot. Then each kind is taught live: the teacher's controls and each learner's own view still work.
// node test/communicative-summary.mjs               starts its own mock app
// BASE=http://127.0.0.1:5305 SHOTS=dir node test/communicative-summary.mjs   uses a running one and saves screenshots
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const port = Number(process.env.SUMMARY_PORT || 5296);
const base = process.env.BASE || `http://127.0.0.1:${port}`;
const shots = process.env.SHOTS || '';
const server = process.env.BASE ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'pipe' });
let browser;
const errors = [];
// Accessibility (WCAG 2 A and AA) of one part of the page, with axe.
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const axe = async (page, selector, what) => {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: axeSource });
  const violations = await page.evaluate(async scope => (await window.axe.run(scope, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => ({ id: v.id, impact: v.impact, targets: v.nodes.slice(0, 3).map(n => n.target) })), selector);
  assert.deepEqual(violations, [], `${what}: accessibility`);
};
// A picture of one thing, or of the whole window. For a thing taller than the window the browser would
// resize the window itself, and for a moment the page is as narrow as a phone, which turns the lesson
// editor into the learner's view. So the window is made taller first, and put back after.
const shot = async (target, name) => {
  if (!shots) return;
  const page = typeof target.page === 'function' ? target.page() : null;
  const view = page?.viewportSize();
  const box = page ? await target.boundingBox() : null;
  const tall = !!(box && view && box.height > view.height);
  if (tall) { await page.setViewportSize({ width: view.width, height: Math.ceil(box.height) + 520 }); await target.scrollIntoViewIfNeeded(); }
  await target.screenshot({ path: `${shots}/${name}.png` });
  if (tall) await page.setViewportSize(view);
};
const KINDS = [
  { kind: 'findSomeone', label: 'Find someone who', task: 'Weekend mingle', slug: 'find-someone', chips: ['10 prompts', 'Whole class', 'List', 'Extra detail'], first: 'went to the cinema', more: 'and 2 more', useful: 'Did you…? · Yes, I did. · No, I didn’t.', grid: 'Prompts', ready: 'Learners need 6 to 16 prompts. You have 10.' },
  { kind: 'survey', label: 'Class survey', task: 'After class survey', slug: 'survey', chips: ['3 questions', 'Whole class'], first: 'How do you get to class?', more: '', useful: 'Most of us… · Some people… · Nobody…', grid: 'Questions', ready: 'All 3 questions have two answers or more.' },
  { kind: 'cue', label: 'Cue cards', task: 'Phone shop role play', slug: 'cue-cards', chips: ['3 cards', 'Whole class'], first: 'You are a customer in a shop', more: '', useful: 'Could I…? · I’m afraid… · Would you like…?', grid: 'Cards', ready: '3 cards to share out. Each learner only sees their own.' },
];

try {
  if (server) {
    let ready = false;
    for (let attempt = 0; attempt < 160; attempt++) { if (await fetch(base).then(response => response.ok, () => false)) { ready = true; break; } await new Promise(resolve => setTimeout(resolve, 250)); }
    assert(ready, 'The mock app must start');
  }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  // The teacher and learners share one browser context, as the mock app's live journeys do.
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const t = await context.newPage();
  for (const page of [t]) page.on('pageerror', error => errors.push(error.message));
  await t.goto(`${base}/dev.html?seed&as=teacher`);
  await t.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.mockdemo; }, null, { timeout: 180000 });
  await t.waitForLoadState('networkidle');
  await t.waitForFunction(() => !!localStorage.mockdemo);
  const demo = await t.evaluate(async () => {
    const demo = JSON.parse(localStorage.mockdemo);
    const seed = await import('/test/hub-fit-seed.ts');
    demo.tasks = await seed.seedSummaryTasks(demo.classId, demo.itemId);
    // The Hub holds only published activities: these include a Find someone who.
    await seed.seedFitHub();
    return demo;
  });
  await t.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);

  const win = t.locator('.el-win');
  for (const k of KINDS) {
    await t.getByRole('button', { name: k.task }).first().click();
    const node = t.locator(`.ca-editor-node.ca-editing-${k.kind}`).first();
    await node.waitFor();
    // The activity is shown as learners see it, at rest and while editing: never a summary in its place.
    const look = node.locator('.ca-typing-look');
    await look.waitFor();
    assert.equal(await node.locator('.ca-sum, .ca-grid-wrap').count(), 0, `${k.label}: the activity is its own look, not a summary or a table`);
    await look.getByText(k.first, { exact: false }).first().waitFor();
    // No Start, Reset or learner picker while editing: those live in Teaching.
    assert.equal(await node.getByRole('button', { name: /Start|Reset|Try the activity/ }).count(), 0);
    // Nothing left to do on a finished activity.
    assert.equal(await node.locator('.ca-rest-missing').count(), 0, `${k.label}: a finished activity says something is still to do`);
    // A click on its words chooses it: the edit window opens beside it, named after the activity.
    await node.locator('.ca-part').first().click();
    await win.waitFor();
    assert.equal(await win.getAttribute('aria-label'), `${k.label} settings`);
    await win.locator('.el-sec').first().waitFor();
    const sections = await win.locator('.el-sec').evaluateAll(list => list.map(sec => sec.getAttribute('aria-label') ?? sec.querySelector('.el-more-toggle')?.textContent?.trim() ?? ''));
    // The chosen part first, then the whole activity, More settings, and everything as a list.
    assert.match(sections[0], /^This /); assert.equal(sections[1], 'The whole activity'); assert.equal(sections[2], 'More settings');
    // Same words for the same thing: the list is counted in the activity's own noun (“10 prompts”, not “10 items”).
    assert.equal(sections[3], `See all ${k.chips[0]} as a list`, `${k.label}: the list's count`);
    assert.equal(await win.locator('.el-sec-more .el-more-toggle').first().getAttribute('aria-expanded'), 'false', 'More settings is closed until needed');
    // Who plays is not one of the settings (it is the task's Interaction), and the window never says who sees it.
    assert.equal(await win.getByText('Play with', { exact: true }).count(), 0, `${k.label}: the editor still asks who plays`);
    assert.equal(await win.getByText(/Only you (can )?see this/).count(), 0);
    // The window's buttons at its foot are one height.
    const heights = await win.locator('.ca-panel-foot button').evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().height)));
    assert.ok(heights.length >= 2 && heights.every(height => height === heights[0]), `${k.label}: the window's foot buttons are one height (${heights})`);
    await node.scrollIntoViewIfNeeded();
    await shot(t, `4.07-${k.slug}-editing`);
    await axe(t, `.ca-editor-node.ca-editing-${k.kind}`, `${k.label}: the look`);
    await axe(t, '.el-win', `${k.label}: the edit window`);

    // See it on paper opens a window; As a learner is the lesson's devices (devices-ui.mjs).
    assert.equal(await win.getByRole('button', { name: 'As a learner', exact: true }).count(), 1);
    for (const name of ['See it on paper']) {
      if ((await win.count()) === 0) { await node.locator('.ca-part').first().click(); await win.waitFor(); }
      await win.getByRole('button', { name, exact: true }).click();
      const preview = t.getByRole('dialog', { name: `On paper: ${k.label}` });
      await preview.waitFor();
      await preview.getByRole('button', { name: 'Close', exact: true }).click();
      await preview.waitFor({ state: 'detached' });
    }
    // ••• holds Delete.
    if ((await win.count()) === 0) { await node.locator('.ca-part').first().click(); await win.waitFor(); }
    await t.locator('.el-quick .el-more').click();
    await t.getByRole('menuitem', { name: 'Delete' }).waitFor();
    await t.keyboard.press('Escape');
    // A change in the list shows on the look straight away.
    if (k.kind === 'survey') {
      if ((await win.count()) === 0) { await node.locator('.ca-part').first().click(); await win.waitFor(); }
      await win.locator('.ca-panel-list .el-more-toggle').click();
      await t.locator('.ca-list-win .ig [data-cell="0:0"]').fill('How do you usually get to class?');
      await look.getByText('How do you usually get to class?').first().waitFor();
      // The list is a window of its own: Done closes it.
      await t.locator('.ca-list-win').getByRole('button', { name: 'Done', exact: true }).click();
      await t.locator('.ca-list-win').waitFor({ state: 'detached' });
    }
    await t.keyboard.press('Escape');
  }
  // One nobody has written yet: its look is there to type on, it says what is left to do, and the window offers ideas.
  await t.getByRole('button', { name: 'New mingle' }).first().click();
  const fresh = t.locator('.ca-editor-node.ca-editing-findSomeone').first();
  await fresh.locator('.ca-typing-look').waitFor();
  assert.equal(await fresh.locator('.ca-sum, .ca-grid-wrap').count(), 0);
  assert.match(await fresh.locator('.ca-rest-missing').innerText(), /^Still to do: /);
  // Still what learners will see, not the teacher's controls.
  assert.equal(await fresh.getByRole('button', { name: /Start|Reset/ }).count(), 0, 'an empty activity shows the teacher’s controls in the editor');
  assert.equal(await fresh.getByText('Class summary').count(), 0);
  await fresh.locator('.ca-typing').click({ position: { x: 40, y: 40 } });
  await win.waitFor();
  // The Hub has a Find someone who, so its ideas are a way to start.
  await win.locator('.ca-panel-ideas', { hasText: 'Ideas from the Resource Hub' }).waitFor({ timeout: 20000 });
  await win.getByRole('button', { name: 'Add a prompt', exact: true }).waitFor();
  await fresh.scrollIntoViewIfNeeded();
  await shot(t, '4.07-find-someone-empty');
  await axe(t, '.ca-editor-node.ca-editing-findSomeone', 'An empty Find someone who');
  await t.keyboard.press('Escape');
  // The edit is saved with the lesson (an activity's cards are kept in the task's private part).
  await t.waitForFunction(({ classId, itemId, taskId }) => Object.entries(JSON.parse(localStorage.mockfs)).some(([key, value]) => key.startsWith(`classes/${classId}/items/${itemId}/tasks/${taskId}`) && JSON.stringify(value).includes('How do you usually get to class?')), { classId: demo.classId, itemId: demo.itemId, taskId: demo.tasks.survey }, { timeout: 15000 });

  // A narrow window (teachers edit on a computer or tablet; a phone opens the lesson to teach): nothing spills sideways.
  await t.setViewportSize({ width: 768, height: 1000 });
  await t.waitForTimeout(300);
  const overflow = await t.locator('.ca-editor-node.ca-typed').evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.getBoundingClientRect().width + 2).length);
  assert.equal(overflow, 0, 'the activity fits a narrow window');
  await t.setViewportSize({ width: 1440, height: 900 });

  // Teaching: the teacher's controls and each learner's own view, for each kind.
  await t.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}?as=teacher`);
  await t.locator('.mode-btn').click();
  await t.getByRole('menuitemradio', { name: /Teaching/ }).click();
  const mia = await context.newPage(), leo = await context.newPage();
  for (const page of [mia, leo]) page.on('pageerror', error => errors.push(error.message));
  await Promise.all([mia.goto(`${base}/learn/${demo.itemId}?as=Mia`), leo.goto(`${base}/learn/${demo.itemId}?as=Leo`)]);
  for (const k of KINDS) {
    for (const page of [t, mia, leo]) await page.getByRole('button', { name: new RegExp(`^(\\d+\\s*)?${k.task}`) }).first().click();
    // No Start step: the activity starts when the task is opened.
    await t.locator('.ca-live-host .ca-stage-main, .ca-live-host .ca-inline').first().waitFor({ timeout: 60000 });
    await shot(t, `4.07-${k.slug}-teaching-ready`);
    await mia.locator(`.ca-kind-${k.kind}`).waitFor();
    await leo.locator(`.ca-kind-${k.kind}`).waitFor();
    await mia.locator('.ca-wait').waitFor({ state: 'hidden' });
    if (k.kind === 'findSomeone') {
      await mia.getByRole('button', { name: 'Add a name', exact: true }).first().click();
      // The classmate is picked from the Choose a classmate window's list.
      await mia.getByRole('dialog', { name: 'Choose a classmate' }).getByRole('option', { name: /Leo/ }).click();
      await t.locator('.ca-class-summary').getByText(/Leo/).first().waitFor();
    } else if (k.kind === 'survey') {
      await Promise.all([mia.getByRole('radio', { name: 'Bus', exact: true }).first().click(), leo.getByRole('radio', { name: 'Walk', exact: true }).first().click()]);
      await t.locator('.ca-bar').filter({ hasText: 'Bus' }).first().waitFor();
    } else {
      // Each learner sees only their own card.
      assert.equal(await mia.locator('.ca-cues .ca-private').count(), 1);
      assert.equal(await leo.locator('.ca-cues .ca-private').count(), 1);
    }
    // The live controls are in the right-hand pane: a learner's row offers to show their screen, the header
    // says the activity is live, and Reset and End are in its commands.
    const pane = t.locator('.live-panel .lr');
    await pane.locator('.lr-head .lr-dot.live').waitFor();
    await pane.locator('.lr-row').first().click();
    await pane.getByRole('button', { name: 'Show this screen to the class', exact: true }).waitFor();
    await pane.locator('.lr-row').first().click();
    await pane.getByRole('button', { name: 'Activity commands' }).click();
    await t.getByRole('menuitem', { name: 'Reset', exact: true }).waitFor();
    await t.getByRole('menuitem', { name: 'End', exact: true }).waitFor();
    await t.keyboard.press('Escape');
    // Show the finished state, after the box has opened.
    for (const page of [t, mia]) await page.locator('.gb-is-opening').waitFor({ state: 'detached', timeout: 10000 });
    await shot(t, `4.07-${k.slug}-teaching-running`);
    // Mia's own view on a phone: her card, nothing sideways.
    await mia.setViewportSize({ width: 390, height: 844 });
    await mia.locator(`.ca-kind-${k.kind}`).waitFor();
    await mia.waitForTimeout(300);
    const spill = await mia.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(spill <= 1, `${k.label}: the learner's phone view spills ${spill}px sideways`);
    await shot(mia, `4.07-${k.slug}-learner-phone`);
    await mia.setViewportSize({ width: 1440, height: 900 });
  }
  assert.deepEqual(errors, []);
  console.log('Communicative summary and live check: passed');
} finally {
  await browser?.close();
  server?.kill();
}
