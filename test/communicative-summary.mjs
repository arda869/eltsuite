// Tracker 4.07 in the mock app: Find someone who, surveys and cue cards show a short summary inside the task
// (board 10). At rest: one header with chips, Preview, Edit and •••, the items in two columns and the useful
// language. Editing: the items first, then the settings in a grid, then what is left to do. Then each kind is
// taught live: the teacher's controls and each learner's own view still work.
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
  { kind: 'findSomeone', label: 'Find someone who', task: 'Weekend mingle', slug: 'find-someone', chips: ['10 prompts', 'As a class', 'List', 'Extra detail'], first: 'went to the cinema', more: 'and 2 more', useful: 'Did you…? · Yes, I did. · No, I didn’t.', grid: 'Prompts', ready: 'Learners need 6 to 16 prompts. You have 10.' },
  { kind: 'survey', label: 'Survey', task: 'After class survey', slug: 'survey', chips: ['3 questions', 'As a class'], first: 'How do you get to class?', more: '', useful: 'Most of us… · Some people… · Nobody…', grid: 'Questions', ready: 'All 3 questions have at least two answers to choose from.' },
  { kind: 'cue', label: 'Cue cards', task: 'Phone shop role play', slug: 'cue-cards', chips: ['3 cards', 'As a class'], first: 'You are a customer in a shop', more: '', useful: 'Could I…? · I’m afraid… · Would you like…?', grid: 'Cards', ready: '3 cards to share out. Each learner sees only their own.' },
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
  await t.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return !!localStorage.mockdemo; }, null, { timeout: 180000 });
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

  for (const k of KINDS) {
    await t.getByRole('button', { name: k.task }).first().click();
    const node = t.locator(`.ca-editor-node.ca-editing-${k.kind}`).first();
    await node.waitFor();
    // At rest: a summary, not the game. The header names it and how it is set up.
    await node.locator('.ca-rest.ca-sum').waitFor();
    assert.equal(await node.locator('.ca-rest-stage').count(), 0, `${k.label}: at rest it is a summary, not the game`);
    assert.equal(await node.locator('.ca-sum-name').innerText(), k.label);
    assert.deepEqual(await node.locator('.ca-sum-chips > span').allInnerTexts(), k.chips);
    const items = node.locator('.ca-sum-items > li');
    assert.equal(await items.count(), Math.min(8, Number(k.chips[0].split(' ')[0])));
    assert.match(await items.first().innerText(), new RegExp(`^1\\s+${k.first.replace(/[?]/g, '\\?')}`));
    // Two columns: the second item sits beside the first.
    const [one, two] = [await items.nth(0).boundingBox(), await items.nth(1).boundingBox()];
    assert.ok(Math.abs(one.y - two.y) < 2 && two.x > one.x + 100, `${k.label}: items in two columns`);
    if (k.more) assert.equal(await node.locator('.ca-sum-more').innerText(), k.more);
    assert.equal((await node.locator('.ca-sum-useful span').innerText()).trim(), k.useful);
    // No Start, Reset or learner picker while editing: those live in Teaching.
    assert.equal(await node.getByRole('button', { name: /Start|Reset|Try the activity/ }).count(), 0);
    // The header's buttons are one height.
    const heights = await node.locator('.ca-sum-actions button').evaluateAll(buttons => buttons.map(button => Math.round(button.getBoundingClientRect().height)));
    assert.ok(heights.every(height => height === 30), `${k.label}: header buttons are 30 px (${heights})`);
    await node.scrollIntoViewIfNeeded();
    await shot(node, `4.07-${k.slug}-summary`);
    await axe(t, `.ca-editor-node.ca-editing-${k.kind}`, `${k.label}: the summary`);

    // Preview opens the same window as before, on screen or on paper.
    await node.getByRole('button', { name: 'Preview', exact: true }).click();
    await t.getByRole('menuitem', { name: 'Preview on screen' }).click();
    const preview = t.getByRole('dialog', { name: `Preview: ${k.label}` });
    await preview.waitFor();
    await preview.getByRole('button', { name: 'Close', exact: true }).click();
    assert.ok(await node.evaluate(element => element.classList.contains('ca-at-rest')), 'previewing does not open the card');
    // ••• holds Delete.
    await node.getByRole('button', { name: `More for this ${k.label.toLowerCase()}` }).click();
    await t.getByRole('menuitem', { name: 'Delete' }).waitFor();
    await t.keyboard.press('Escape');

    // Edit: the items first, then the settings, then what is left to do.
    await node.getByRole('button', { name: 'Edit', exact: true }).click();
    await node.locator('.ca-grid-wrap').waitFor();
    const order = await node.evaluate(element => [...element.children].map(child => child.className.split(' ')[0]).filter(name => ['ca-sum-head', 'ca-grid-wrap', 'ca-editor', 'ca-more-fold', 'ca-sum-ready'].includes(name)));
    assert.deepEqual(order, ['ca-sum-head', 'ca-grid-wrap', 'ca-editor', 'ca-more-fold', 'ca-sum-ready']);
    assert.equal(await node.locator('.ca-grid-head b').textContent(), k.grid);
    // Same words for the same thing: the count over the items says what the header chip says (“10 prompts”, not “10 items”).
    assert.equal(await node.locator('.ca-grid-head .hint').textContent(), k.chips[0], `${k.label}: the items' count matches the header`);
    // The Settings heading looks like the items' heading above it: same type, same letter-spacing.
    const look = selector => node.locator(selector).first().evaluate(element => { const style = getComputedStyle(element); return [style.font, style.letterSpacing, style.textTransform, style.color].join(' | '); });
    assert.equal(await look('.ca-sum-section'), await look('.ca-grid-head b'), `${k.label}: the Settings heading matches the items' heading`);
    assert.equal(await node.locator('.ca-more-fold').evaluate(fold => fold.open), false, 'More for each card is closed until needed');
    assert.equal(await node.locator('.ca-sum-ready .ok').innerText(), 'Ready to start');
    assert.equal((await node.locator('.ca-sum-ready').innerText()).replace('Ready to start', '').trim(), k.ready);
    for (const name of ['Preview on screen', 'Preview on paper', 'Done']) await node.getByRole('button', { name, exact: true }).waitFor();
    // Settings in a grid: the first two share a row. Who plays is no longer one of them (it is the task's Interaction).
    assert.equal(await node.getByText('Play with', { exact: true }).count(), 0, `${k.label}: the editor still asks who plays`);
    const tiles = node.locator('.ca-editor-side > .ca-setting');
    if (await tiles.count() > 1) { const [one, two] = [await tiles.nth(0).boundingBox(), await tiles.nth(1).boundingBox()]; assert.ok(Math.abs(one.y - two.y) < 4, `${k.label}: settings sit in a grid`); }
    // Two pictures of editing: the header with the items, then the settings down to what is left to do.
    // The text toolbar stays at the top of the task as it scrolls, so the activity starts just under it.
    await node.evaluate(element => { const scroller = element.closest('.frame-body'); const bar = scroller?.querySelector('.toolbar')?.getBoundingClientRect().bottom ?? 0; scroller?.scrollBy(0, element.getBoundingClientRect().top - bar - 12); });
    await t.waitForTimeout(200);
    const head = await node.locator('.ca-sum-head').boundingBox();
    const covered = await t.evaluate(({ x, y }) => !document.elementFromPoint(x, y)?.closest('.ca-sum-head'), { x: head.x + 60, y: head.y + head.height / 2 });
    assert.equal(covered, false, `${k.label}: the header shows while editing`);
    await shot(t, `4.07-${k.slug}-editing`);
    await node.locator('.ca-sum-ready').scrollIntoViewIfNeeded();
    await t.waitForTimeout(200);
    await shot(t, `4.07-${k.slug}-editing-settings`);
    await axe(t, `.ca-editor-node.ca-editing-${k.kind}`, `${k.label}: editing`);
    // A change in the grid shows in the summary when you're done.
    if (k.kind === 'survey') {
      await node.locator('.ig [data-cell="0:0"]').fill('How do you usually get to class?');
      await t.waitForTimeout(300);
    }
    await node.getByRole('button', { name: 'Done', exact: true }).click();
    await node.locator('.ca-rest.ca-sum').waitFor();
    if (k.kind === 'survey') assert.match(await items.first().innerText(), /How do you usually get to class\?/);
  }
  // One nobody has written yet opens ready to edit, says what is left, and rests as a summary that says how to fill it.
  await t.getByRole('button', { name: 'New mingle' }).first().click();
  const fresh = t.locator('.ca-editor-node.ca-editing-findSomeone').first();
  await fresh.locator('.ca-grid-wrap').waitFor();
  assert.equal(await fresh.evaluate(element => element.classList.contains('ca-at-rest')), false, 'an empty activity opens ready to edit');
  assert.equal(await fresh.locator('.ca-sum-ready .warm').innerText(), 'Still to do');
  await fresh.getByRole('button', { name: 'Done', exact: true }).click();
  await fresh.locator('.ca-rest.ca-sum').waitFor();
  assert.equal(await fresh.locator('.ca-rest-stage').count(), 0);
  // The Hub has a Find someone who, so its ideas are a way to start.
  await fresh.locator('.ca-sum-empty', { hasText: 'Resource Hub' }).waitFor({ timeout: 20000 });
  assert.equal(await fresh.locator('.ca-sum-empty').innerText(), 'Nothing written yet. Choose Edit to add your prompts, or start from Ideas from the Resource Hub.');
  await fresh.scrollIntoViewIfNeeded();
  await shot(fresh, '4.07-find-someone-empty');
  await axe(t, '.ca-editor-node.ca-editing-findSomeone', 'An empty Find someone who');
  // The edit is saved with the lesson (an activity's cards are kept in the task's private part).
  await t.waitForFunction(({ classId, itemId, taskId }) => Object.entries(JSON.parse(localStorage.mockfs)).some(([key, value]) => key.startsWith(`classes/${classId}/items/${itemId}/tasks/${taskId}`) && JSON.stringify(value).includes('How do you usually get to class?')), { classId: demo.classId, itemId: demo.itemId, taskId: demo.tasks.survey }, { timeout: 15000 });

  // A narrow window (teachers edit on a computer or tablet; a phone opens the lesson to teach): nothing spills sideways.
  await t.setViewportSize({ width: 768, height: 1000 });
  await t.waitForTimeout(300);
  const overflow = await t.locator('.ca-editor-node.ca-sum-kind').evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.getBoundingClientRect().width + 2).length);
  assert.equal(overflow, 0, 'the summary fits a narrow window');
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
