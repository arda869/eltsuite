// SOW-005 in the mock app: Hub cards show which of the teacher's classes an activity fits (3.06), editors
// set what it suits, and Adapt for my class works on every Hub activity it can handle, with the cost shown
// first and each change reviewed before anything is added to a lesson (3.07). Inside a lesson, a
// communicative task offers Ideas from the Resource Hub of the same kind, to use or adapt in place (4.03).
// node test/hub-fit-ui.mjs                 starts its own mock app
// BASE=http://127.0.0.1:5305 SHOTS=dir node test/hub-fit-ui.mjs   uses a running one and saves screenshots
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const port = Number(process.env.HUB_FIT_PORT || 5294);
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

// Each session has its own browser context: two pages of the mock app in one context share (and overwrite) its stored data.
async function seeded({ pilot = true, superAdmin = false, phone = false, ideas = false } = {}) {
  const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await context.newPage();
  p.on('pageerror', error => errors.push(error.message));
  await p.goto(`${base}/dev.html?seed&as=teacher`);
  await p.waitForFunction(() => { if (!window.__mockDone) return false; return !!localStorage.mockdemo; }, null, { timeout: 180000 });
  await p.waitForLoadState('networkidle');
  await p.waitForFunction(() => !!localStorage.mockdemo);
  const demo = await p.evaluate(async ({ pilot, ideas }) => {
    const demo = JSON.parse(localStorage.mockdemo);
    const seed = await import('/test/hub-fit-seed.ts');
    await seed.seedFitClasses(demo.classId);
    await seed.seedFitHub({ pilot });
    if (ideas) demo.tasks = await seed.seedIdeaTasks(demo.classId, demo.itemId);
    return demo;
  }, { pilot, ideas });
  if (superAdmin) await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs['superAdmins/teacher@example.com'] = { name: 'Editor', by: 'x', byName: 'The owner', at: Date.now() }; localStorage.setItem('mockfs', JSON.stringify(fs)); });
  return { p, demo, context };
}
// A lesson task's activity, by the task's name in the lesson's list.
async function openTask(p, title, kind) {
  await p.getByRole('button', { name: title }).first().click();
  const node = p.locator(`.ca-editor-node.ca-editing-${kind}`).first();
  await node.waitFor();
  return node;
}
// What the activity holds, whichever way it is drawn: its items in order, and its useful language.
const inActivity = (node, read) => node.evaluate((el, read) => {
  const { editor } = el.closest('.ProseMirror'), kind = [...el.classList].find(name => name.startsWith('ca-editing-')).slice('ca-editing-'.length);
  let found; editor.state.doc.descendants(n => { if (n.type.name === 'communicativeActivity' && n.attrs.kind === kind) found = n.toJSON(); return !found; });
  return read === 'useful' ? found.attrs.settings.useful : found.content.map(item => item.attrs.title);
}, read);
const promptRows = node => inActivity(node, 'items');
const usefulOf = node => inActivity(node, 'useful');
// A click on the activity opens its settings on the right, with the button for the Hub's ideas at the end.
async function ideasOf(p, node) {
  await node.locator('.ca-part').first().click();
  return p.locator('.ca-panel-ideas');
}

try {
  if (server) {
    let ready = false;
    for (let attempt = 0; attempt < 160; attempt++) { if (await fetch(base).then(response => response.ok, () => false)) { ready = true; break; } await new Promise(resolve => setTimeout(resolve, 250)); }
    assert(ready, 'The mock app must start');
  }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  // 3.06: the home shows what is picked for one of the teacher's classes, and Change class picks another.
  const { p, demo, context } = await seeded();
  await p.goto(`${base}/resource-hub`);
  const pickedRow = name => p.locator('.hb-row', { has: p.getByRole('heading', { name: `Picked for ${name}` }) });
  const rowTitles = async name => (await pickedRow(name).locator('.hb-card h3').allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim());
  await pickedRow('B1 Tuesday').locator('.hb-card', { hasText: 'Weekend stories' }).waitFor();
  const b1 = await rowTitles('B1 Tuesday');
  for (const title of ['Weekend stories', 'Class habits survey', 'At the hotel desk']) assert.ok(b1.some(text => text.includes(title)), `${title} is picked for B1 Tuesday`);
  assert.match(await pickedRow('B1 Tuesday').locator('.hb-row-sub').innerText(), /B1 · 12 learners · Adults · General English/);
  await shot(pickedRow('B1 Tuesday'), '3.06-hub-picked-b1-tuesday');
  await axe(p, '.hb-row', 'Picked for a class');
  // Another class changes what is picked: a one-to-one class can't do a mingle.
  // The class is chosen top right (“For B1 Tuesday”), for the whole page (SOW-029 item 15).
  await p.locator('.hb-head').getByRole('button', { name: 'For B1 Tuesday. Change class' }).click();
  await p.getByRole('menuitem', { name: /^Marta/ }).click();
  await pickedRow('Marta').locator('.hb-card', { hasText: 'At the hotel desk' }).waitFor();
  const marta = await rowTitles('Marta');
  assert.ok(marta.some(text => text.includes('Should cities ban cars?')), 'The B2 debate is picked for Marta');
  assert.ok(!marta.some(text => text.includes('Weekend stories')), 'A mingle is not picked for a one-to-one class');
  await shot(pickedRow('Marta'), '3.06-hub-picked-marta');

  // The activity page says how it fits the chosen class, then the others it fits.
  const fitOn = async id => { await p.goto(`${base}/resource-hub?activity=${id}`); const line = p.locator('.hb-act-fit'); await line.waitFor(); return (await line.innerText()).replace(/\s+/g, ' ').trim(); };
  assert.equal(await fitOn('otg-063'), 'Fits Marta and B1 Tuesday');
  assert.equal(await fitOn('otg-061'), 'Marta: not for one-to-one · Fits B1 Tuesday and A2 Teens');
  // An activity no editor has checked matches on the level only. That is our note, so a teacher isn't told.
  assert.equal(await fitOn('otg-064'), 'Fits Marta');
  await shot(p.locator('.hb-act-side'), '3.06-activity-fit-line');
  await axe(p, '.hb-act-side', 'The fit line on an activity');

  // 3.07: Adapt for my class is on every Hub activity it can handle, not only the first kit.
  for (const id of ['otg-061', 'otg-062', 'otg-063', 'otg-064']) {
    await p.goto(`${base}/resource-hub?activity=${id}`);
    await p.getByRole('button', { name: 'Adapt for my class' }).waitFor({ timeout: 20000 }).catch(() => { throw Error(`Adapt for my class is missing on ${id}`); });
  }
  await p.goto(`${base}/resource-hub?activity=otg-062`);
  await p.getByRole('button', { name: 'Adapt for my class' }).click();
  // The Preview window is a dialog with the same name; Adapt for my class opens its own over it.
  const dialog = p.locator('.rh-adapt').and(p.getByRole('dialog', { name: 'Adapt for my class' }));
  await dialog.waitFor();
  await dialog.getByRole('button', { name: /^A A2 Teens/ }).click();
  // A class below the activity's level starts with “Make it A2” chosen, and the cost shows before anything runs.
  assert.equal(await dialog.getByRole('button', { name: /^Make it A2/ }).getAttribute('aria-pressed'), 'true');
  assert.match(await dialog.locator('.rh-adapt-cost').innerText(), /Uses 1 AI credit\. Nothing runs until you press Suggest adaptation\./);
  const suggest = dialog.getByRole('button', { name: /Suggest adaptation/ });
  assert.match(await suggest.innerText(), /1/);
  await shot(dialog, '3.07-adapt-cost-before');
  await axe(p, '[role=dialog]', 'Adapt for my class, before it runs');
  await p.evaluate(() => localStorage.setItem('mockHubAdapt', JSON.stringify({
    title: 'Class habits survey · A2', changeSummary: 'Shorter questions about school and home for A2 learners. The survey works the same way.',
    changes: [
      { path: '0/content/content/0/attrs/instruction', before: 'Ask five classmates. Record their answers, then describe the results.', after: 'Ask five classmates. Tick their answers. Then say what most people do.' },
      { path: '0/content/content/0/content/0/attrs/title', before: 'How do you get to work or class?', after: 'How do you get to school?' },
      { path: '0/content/content/0/content/1/attrs/options/0', before: 'Before 7', after: 'Before 7 o’clock' },
      { path: '0/content/content/0/content/2/attrs/title', before: 'How often do you cook dinner?', after: 'How often do you help at home?' },
    ],
  })));
  await suggest.click();
  await dialog.locator('.hub-adapt-review').waitFor();
  const request = await p.evaluate(() => JSON.parse(localStorage.getItem('mockAiLastRequest')));
  assert.deepEqual([request.action, request.editionId, request.quickChanges, request.classId], ['resourceAdapt', 'fit-habits', ['level'], 'fit-teens']);
  assert.match(await dialog.locator('.hub-adapt-count').innerText(), /4 changes, all kept/);
  // Nothing is in the class yet: the teacher reviews first, and leaves one change out.
  const before = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter(key => key.startsWith('classes/fit-teens/items/')).length);
  assert.equal(before, 0);
  await dialog.getByRole('checkbox', { name: /Keep the change to “Before 7”/ }).uncheck();
  assert.match(await dialog.locator('.hub-adapt-count').innerText(), /3 of 4 changes kept/);
  await shot(dialog, '3.07-adapt-review');
  await axe(p, '[role=dialog]', 'Adapt for my class, the review');
  await dialog.getByRole('button', { name: 'Add it to the class' }).click();
  await dialog.getByText('It’s in A2 Teens').waitFor();
  const added = await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); return Object.entries(fs).filter(([key]) => /^classes\/fit-teens\/items\/[^/]+\/tasks\//.test(key)).map(([, value]) => JSON.stringify(value)).join(' '); });
  assert.match(added, /How do you get to school\?/);
  assert.match(added, /How often do you help at home\?/);
  assert.match(added, /Before 7"/, 'the change the teacher left out is not applied');
  assert.doesNotMatch(added, /Before 7 o’clock/);
  const hub = await p.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))['resourceHubPublished/fit-habits']));
  assert.match(hub, /How do you get to work or class\?/, 'the Hub activity is unchanged');
  await shot(dialog, '3.07-adapt-added');

  await context.close();

  // 4.03: Ideas from the Resource Hub, inside a communicative task in the lesson.
  const lesson = await seeded({ ideas: true });
  const t = lesson.p;
  await t.goto(`${base}/class/${lesson.demo.classId}/lesson/${lesson.demo.itemId}?as=teacher`);
  // The button shows how many Hub activities of the same kind there are.
  for (const [title, kind, count] of [['Class survey', 'survey', '1'], ['At the shop', 'cue', '1'], ['Talk about last weekend', 'findSomeone', '2']]) {
    const node = await openTask(t, title, kind);
    const button = await ideasOf(t, node);
    await button.waitFor({ timeout: 20000 });
    assert.equal(await button.innerText(), `Ideas from the Resource Hub (${count})`, `${kind}: ideas from the Hub`);
  }
  const fsw = t.locator('.ca-editor-node.ca-editing-findSomeone').first();
  const ideasButton = t.locator('.ca-panel-ideas');
  await shot(t, '4.03-ideas-button');
  await ideasButton.click();
  const drawer = t.getByRole('dialog', { name: 'Find someone who · from the Hub' });
  await drawer.waitFor();
  // The class is B1, so the B1 ideas come first: the B2 one is a press away.
  const chip = drawer.getByRole('button', { name: 'B1', exact: true });
  assert.equal(await chip.getAttribute('aria-pressed'), 'true');
  assert.equal(await drawer.locator('.hub-ideas-filters .hint').innerText(), '1 activity at B1');
  assert.deepEqual(await drawer.locator('.hub-idea-top b').allInnerTexts(), ['Weekend stories']);
  await chip.click();
  assert.equal(await chip.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await drawer.locator('.hub-idea-top b').allInnerTexts(), ['Weekend stories', 'Should cities ban cars?']);
  await chip.click();
  // Pick one: Use this, Adapt for my class and Preview, with the items as learners will read them.
  const weekendIdea = drawer.locator('.hub-ideas-list > li', { hasText: 'Weekend stories' });
  await weekendIdea.getByRole('button', { name: /Weekend stories/ }).click();
  assert.equal(await weekendIdea.locator('.hub-idea-pick').getAttribute('aria-expanded'), 'true');
  assert.match(await weekendIdea.locator('.hub-idea-preview').innerText(), /^… went to the cinema\. … cooked something new\. … met an old friend\. \+3 more$/);
  await weekendIdea.getByRole('button', { name: 'Adapt for my class' }).waitFor();
  await shot(drawer, '4.03-drawer');
  await weekendIdea.getByRole('button', { name: 'Preview', exact: true }).click();
  const full = weekendIdea.locator('.hub-idea-full');
  assert.equal(await full.locator('li').count(), 6);
  assert.match(await full.locator('.hub-idea-useful').textContent(), /^Useful language Did you…\? · Yes, I did\./);
  await shot(drawer, '4.03-drawer-preview');
  await axe(t, '.hub-ideas', 'Ideas from the Resource Hub');
  // Use this: the Hub's prompts first, the teacher's two after them, nothing else lost. Undo puts it back.
  assert.deepEqual(await promptRows(fsw), ['has a pet', 'can swim', '', '', '', '']);
  await weekendIdea.getByRole('button', { name: 'Use this' }).click();
  await drawer.waitFor({ state: 'detached' });
  const used = fsw.locator('.ca-hub-used');
  assert.equal(await used.locator('span').innerText(), 'Added 6 prompts from “Weekend stories”. Your 2 prompts are after them.');
  assert.deepEqual(await promptRows(fsw), ['went to the cinema', 'cooked something new', 'met an old friend', 'slept in a tent', 'played a sport', 'read a whole book', 'has a pet', 'can swim']);
  assert.equal(await t.evaluate(() => document.activeElement?.textContent), 'Undo');
  // The teacher's own settings stay; the activity had no useful language, so it takes the Hub's.
  assert.equal(await usefulOf(fsw), 'Did you…? · Yes, I did. · No, I didn’t. · What did you…?');
  await used.scrollIntoViewIfNeeded();
  await shot(fsw, '4.03-used');
  await axe(t, '.ca-editor-node.ca-editing-findSomeone', 'An activity with an idea in it');
  await used.getByRole('button', { name: 'Undo' }).click();
  await used.waitFor({ state: 'detached' });
  assert.deepEqual(await promptRows(fsw), ['has a pet', 'can swim', '', '', '', '']);
  assert.equal(await t.evaluate(() => document.activeElement?.classList.contains('ca-panel-ideas')), true, 'Undo hands focus back to the ideas button');
  // Escape closes the drawer and returns to the button.
  await ideasButton.click();
  await drawer.waitFor();
  // The drawer is modal: Tab and Shift+Tab go round inside it and never reach the lesson behind.
  for (const key of ['Shift+Tab', ...Array(12).fill('Tab')]) {
    await t.keyboard.press(key);
    assert.equal(await t.evaluate(() => !!document.activeElement?.closest('.hub-ideas')), true, `${key} keeps focus in the drawer`);
  }
  await t.keyboard.press('Escape');
  await drawer.waitFor({ state: 'detached' });
  assert.equal(await t.evaluate(() => document.activeElement?.classList.contains('ca-panel-ideas')), true);

  // Adapt for my class, in place: the cost first, then each change to keep, then into the activity.
  await ideasButton.click();
  await drawer.waitFor();
  await drawer.locator('.hub-ideas-list > li', { hasText: 'Weekend stories' }).getByRole('button', { name: /Weekend stories/ }).click();
  await drawer.getByRole('button', { name: 'Adapt for my class' }).click();
  await drawer.getByRole('button', { name: 'All ideas' }).waitFor();
  assert.match(await drawer.locator('.hub-ideas-adapt').innerText(), /For B1 Tuesday · B1\. Only the words change: the prompts and how it works stay the same\./);
  assert.equal(await drawer.locator('.hub-ideas-cost').innerText(), 'Uses 1 AI credit. Nothing changes until you choose what to keep.');
  const suggestChanges = drawer.getByRole('button', { name: /Suggest changes/ });
  assert.match(await suggestChanges.innerText(), /1/);
  assert.equal(await suggestChanges.isDisabled(), true, 'nothing runs until the teacher says what to change');
  await drawer.getByRole('button', { name: /^Refresh the context/ }).click();
  await shot(drawer, '4.03-adapt-cost');
  await axe(t, '.hub-ideas', 'Adapt an idea, before it runs');
  // Escape in Adapt goes back to the list, not out of the drawer.
  await t.keyboard.press('Escape');
  await drawer.locator('.hub-ideas-list').waitFor();
  await drawer.locator('.hub-ideas-list > li', { hasText: 'Weekend stories' }).getByRole('button', { name: /Weekend stories/ }).click();
  await drawer.getByRole('button', { name: 'Adapt for my class' }).click();
  await drawer.getByRole('button', { name: /^Refresh the context/ }).click();
  await t.evaluate(() => {
    localStorage.setItem('mockHubAdaptCalls', '0');
    localStorage.setItem('mockHubAdapt', JSON.stringify({
      title: 'Weekend stories · city weekend', changeSummary: 'Prompts about a weekend in the city. The activity works the same way.',
      changes: [
        { path: '0/content/content/0/content/0/attrs/title', before: 'went to the cinema', after: 'went to a concert' },
        { path: '0/content/content/0/content/0/attrs/question', before: 'Did you go to the cinema?', after: 'Did you go to a concert?' },
        { path: '0/content/content/0/content/1/attrs/title', before: 'cooked something new', after: 'tried a new café' },
        { path: '0/content/content/0/attrs/settings/useful', before: 'Did you…? · Yes, I did. · No, I didn’t. · What did you…?', after: 'Did you…? · Yes, I did. · No, I didn’t. · Where did you…?' },
      ],
    }));
  });
  await suggestChanges.click();
  await drawer.locator('.hub-adapt-review').waitFor();
  const adaptRequest = await t.evaluate(() => JSON.parse(localStorage.getItem('mockAiLastRequest')));
  assert.deepEqual([adaptRequest.action, adaptRequest.editionId, adaptRequest.nodeId, adaptRequest.resourceId, adaptRequest.classId, adaptRequest.quickChanges], ['resourceAdapt', 'fit-weekend', 'hub-fsw', 'otg-061', lesson.demo.classId, ['context']]);
  assert.equal(await t.evaluate(() => localStorage.getItem('mockHubAdaptCalls')), '1');
  // Nothing has changed in the lesson yet. The teacher leaves one change out.
  assert.deepEqual(await promptRows(fsw), ['has a pet', 'can swim', '', '', '', '']);
  assert.equal(await fsw.locator('.ca-hub-used').count(), 0);
  await drawer.getByRole('checkbox', { name: /Keep the change to “cooked something new”/ }).uncheck();
  await shot(drawer, '4.03-adapt-review');
  await axe(t, '.hub-ideas', 'Adapt an idea, the review');
  await drawer.getByRole('button', { name: 'Use the adapted version' }).click();
  await drawer.waitFor({ state: 'detached' });
  assert.equal(await used.locator('span').innerText(), 'Added 6 prompts from your adapted version of “Weekend stories”. Your 2 prompts are after them.');
  assert.deepEqual((await promptRows(fsw)).slice(0, 3), ['went to a concert', 'cooked something new', 'met an old friend']);
  assert.equal(await usefulOf(fsw), 'Did you…? · Yes, I did. · No, I didn’t. · Where did you…?');
  const hubCopy = await t.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))['resourceHubPublished/fit-weekend']));
  assert.match(hubCopy, /went to the cinema/, 'the Hub activity is unchanged');
  assert.doesNotMatch(hubCopy, /went to a concert/);
  await used.scrollIntoViewIfNeeded();
  await shot(fsw, '4.03-adapted-used');
  // Undo is only offered while the activity is as the idea left it: after another edit it would take that edit too.
  await fsw.locator('.ca-part[data-part="1:title"]').first().click();
  await t.keyboard.press('Control+a');
  await t.keyboard.type('tried a new café');
  await t.keyboard.press('Enter');
  await used.waitFor({ state: 'detached' });
  assert.deepEqual((await promptRows(fsw)).slice(0, 3), ['went to a concert', 'tried a new café', 'met an old friend']);
  // A story in strips works as a set, so the Hub's takes the place of the teacher's, and the button says so first.
  const strips = await openTask(t, 'A story in order', 'strips');
  const stripIdeas = await ideasOf(t, strips);
  await stripIdeas.waitFor({ timeout: 20000 });
  assert.deepEqual(await promptRows(strips), ['My first line', 'My second line']);
  await stripIdeas.click();
  const stripDrawer = t.getByRole('dialog', { name: 'Strip story · from the Hub' });
  await stripDrawer.waitFor();
  assert.equal(await stripDrawer.getByRole('button', { name: 'Use this', exact: true }).count(), 0);
  assert.equal(await stripDrawer.locator('.hub-ideas-foot').innerText(), 'The items here work as a set, so the Hub’s take the place of yours. Everything stays editable, and Undo puts yours back.');
  await shot(stripDrawer, '4.03-drawer-replaces');
  await stripDrawer.getByRole('button', { name: 'Replace mine with this' }).click();
  await stripDrawer.waitFor({ state: 'detached' });
  const stripUsed = strips.locator('.ca-hub-used');
  assert.equal(await stripUsed.locator('span').innerText(), 'Added 4 items from “At the hotel desk”. They took the place of your 2 items. Undo puts them back.');
  assert.deepEqual(await promptRows(strips), ['A guest arrived at the hotel late at night.', 'The receptionist could not find the booking.', 'The guest showed an email on her phone.', 'In the end she got the best room in the hotel.']);
  await stripUsed.getByRole('button', { name: 'Undo' }).click();
  await stripUsed.waitFor({ state: 'detached' });
  assert.deepEqual(await promptRows(strips), ['My first line', 'My second line']);
  // The lesson keeps it: the activity's cards are saved with the task.
  await t.waitForFunction(({ classId, itemId, taskId }) => Object.entries(JSON.parse(localStorage.mockfs)).some(([key, value]) => key.startsWith(`classes/${classId}/items/${itemId}/tasks/${taskId}`) && JSON.stringify(value).includes('went to a concert')), { classId: lesson.demo.classId, itemId: lesson.demo.itemId, taskId: lesson.demo.tasks.findSomeone }, { timeout: 15000 });
  await lesson.context.close();

  // Phone: the picked activities fit the width, nothing spills sideways.
  const { p: pp, context: phone } = await seeded({ phone: true });
  await pp.goto(`${base}/resource-hub`);
  const phoneCard = pp.locator('.hb-row', { has: pp.getByRole('heading', { name: 'Picked for B1 Tuesday' }) }).locator('.hb-card', { hasText: 'Weekend stories' });
  await phoneCard.waitFor();
  await phoneCard.scrollIntoViewIfNeeded();
  const spill = await pp.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(spill <= 1, `The Hub spills ${spill}px sideways on a phone`);
  await shot(phoneCard, '3.06-hub-card-phone');
  // The activity page on a phone: how it fits, then Adapt for my class with its cost and the review.
  const noSpill = async what => { const over = await pp.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(over <= 1, `${what} spills ${over}px sideways on a phone`); };
  await pp.goto(`${base}/resource-hub?activity=otg-062`);
  const phoneFit = pp.locator('.hb-act-fit');
  await phoneFit.waitFor();
  assert.equal((await phoneFit.innerText()).replace(/\s+/g, ' ').trim(), 'Fits B1 Tuesday');
  await phoneFit.scrollIntoViewIfNeeded();
  await noSpill('The activity page');
  await shot(phoneFit, '3.06-activity-fit-line-phone');
  await pp.getByRole('button', { name: 'Adapt for my class' }).click();
  const phoneDialog = pp.locator('.rh-adapt').and(pp.getByRole('dialog', { name: 'Adapt for my class' }));
  await phoneDialog.waitFor();
  await phoneDialog.getByRole('button', { name: /^A A2 Teens/ }).click();
  const phoneCost = phoneDialog.locator('.rh-adapt-cost');
  await phoneCost.scrollIntoViewIfNeeded();
  assert.match(await phoneCost.innerText(), /Uses 1 AI credit\. Nothing runs until you press Suggest adaptation\./);
  await noSpill('Adapt for my class');
  await shot(pp, '3.07-adapt-cost-before-phone');
  await pp.evaluate(() => localStorage.setItem('mockHubAdapt', JSON.stringify({
    title: 'Class habits survey · A2', changeSummary: 'Shorter questions about school and home for A2 learners. The survey works the same way.',
    changes: [
      { path: '0/content/content/0/content/0/attrs/title', before: 'How do you get to work or class?', after: 'How do you get to school?' },
      { path: '0/content/content/0/content/2/attrs/title', before: 'How often do you cook dinner?', after: 'How often do you help at home?' },
    ],
  })));
  await phoneDialog.getByRole('button', { name: /Suggest adaptation/ }).click();
  await phoneDialog.locator('.hub-adapt-review').waitFor();
  assert.match(await phoneDialog.locator('.hub-adapt-count').innerText(), /2 changes, all kept/);
  // The review sits under the choices on a phone, so it comes into view by itself: the teacher reads it before adding.
  const seen = await phoneDialog.locator('.rh-adapt-review-head').evaluate(el => { const box = el.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight; });
  assert.ok(seen, 'The review comes into view on a phone');
  await noSpill('The review of the changes');
  const wide = await phoneDialog.locator('.hub-adapt-review').evaluate(el => [...el.querySelectorAll('*')].filter(node => node.getBoundingClientRect().right > innerWidth + 1).length);
  assert.equal(wide, 0, 'Every change fits the width of a phone');
  await shot(pp, '3.07-adapt-review-phone');
  await phone.close();

  // Editors set what an activity suits in Publishing; Save keeps it on the draft and Publish copies it.
  const editor = await seeded({ superAdmin: true });
  await editor.p.evaluate(() => {
    const fs = JSON.parse(localStorage.getItem('mockfs'));
    fs['sharedDocs/fitl'] = { owner: 'teacher1', ownerName: 'Editor', title: 'Weekend stories', kind: 'lesson', standaloneLesson: true, docKey: 'fitl-key', members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now() };
    fs['sharedDocs/fitl/tasks/t1'] = { order: 0, kind: 'task', title: 'Find someone who', instructions: 'Stand up and ask.', hidden: false, locked: false, content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Did you go to the cinema?' }] }] } };
    fs['resourceHubDrafts/fitd'] = { id: 'fitd', title: 'Weekend stories', resourceType: 'activity', collectionId: 'otg', number: '070', summary: 'Find classmates who did each thing.', focus: 'Past simple questions', level: 'A2–B1', minutes: 20, interaction: 'Whole class', prep: 'No prep', mode: 'Face-to-face and online', energy: 2, state: 'draft', revision: 1, publishedRevision: null, publishedAt: null, sections: [], authorUid: 'teacher1', updatedAt: Date.now(), sourceFile: 'fitl' };
    localStorage.setItem('mockfs', JSON.stringify(fs));
  });
  await editor.p.goto(`${base}/resource-hub/admin/fitd`);
  const field = editor.p.locator('.rhe-suits-field');
  await field.waitFor();
  assert.match(await field.innerText(), /Not checked yet/);
  await field.getByRole('button', { name: /^Learners:/ }).click();
  await editor.p.getByRole('option', { name: 'Adults' }).click();
  await editor.p.getByRole('option', { name: 'Teenagers' }).click();
  await editor.p.keyboard.press('Escape');
  await field.getByRole('button', { name: /^Class size:/ }).click();
  await editor.p.getByRole('option', { name: 'Small groups (2–6)' }).click();
  await editor.p.getByRole('option', { name: 'Classes of 7 or more' }).click();
  await editor.p.keyboard.press('Escape');
  assert.equal(await field.getByRole('checkbox').isChecked(), true, 'choosing a kind of class marks it checked');
  await field.scrollIntoViewIfNeeded();
  await shot(field, '3.06-editor-suits');
  await axe(editor.p, '.rhe-suits-field', 'What an activity suits, in Publishing');
  // The details keep themselves, a second after the last change.
  await editor.p.waitForFunction(() => JSON.parse(localStorage.getItem('mockfs'))['resourceHubDrafts/fitd'].suits?.sizes?.length === 2);
  const saved = await editor.p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['resourceHubDrafts/fitd'].suits);
  assert.deepEqual(saved, { learners: ['adults', 'teens'], sizes: ['small', 'large'] });
  // Publish copies it to the copy teachers see, and their activity page reads it: a one-to-one class is ruled out.
  await editor.p.getByRole('button', { name: 'Publish', exact: true }).click();
  await editor.p.getByText(/Published\. Teachers see this copy/).waitFor({ timeout: 30000 }).catch(async () => { throw Error(`Publishing failed: ${(await editor.p.locator('.rhe-error').allInnerTexts()).join(' ')}`); });
  const live = await editor.p.evaluate(() => JSON.parse(localStorage.getItem('mockfs'))['resourceHubPublished/fitd'].suits);
  assert.deepEqual(live, { learners: ['adults', 'teens'], sizes: ['small', 'large'] });
  await editor.p.goto(`${base}/resource-hub?activity=otg-070`);
  const liveFit = editor.p.locator('.hb-act-fit');
  await liveFit.waitFor();
  assert.equal((await liveFit.innerText()).replace(/\s+/g, ' ').trim(), 'Fits B1 Tuesday and A2 Teens');
  await editor.context.close();

  // Without the AI pilot, the button stays away, as before.
  const plain = await seeded({ pilot: false, ideas: true });
  await plain.p.goto(`${base}/resource-hub?activity=otg-062`);
  await plain.p.getByRole('button', { name: 'Add to a class', exact: true }).waitFor();
  assert.equal(await plain.p.getByRole('button', { name: 'Adapt for my class' }).count(), 0);
  // In a task too: Use this and Preview, but no Adapt for my class.
  await plain.p.goto(`${base}/class/${plain.demo.classId}/lesson/${plain.demo.itemId}?as=teacher`);
  const plainNode = await openTask(plain.p, 'Class survey', 'survey');
  await (await ideasOf(plain.p, plainNode)).click();
  const plainDrawer = plain.p.getByRole('dialog', { name: 'Survey · from the Hub' });
  await plainDrawer.getByRole('button', { name: 'Use this' }).waitFor();
  assert.equal(await plainDrawer.getByRole('button', { name: 'Adapt for my class' }).count(), 0);
  await plain.p.keyboard.press('Escape');
  // When the Hub has no activity of a kind, the task has no ideas button.
  await plain.p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); delete fs['resourceHubPublished/fit-habits']; localStorage.setItem('mockfs', JSON.stringify(fs)); });
  await plain.p.reload();
  const cueNode = await openTask(plain.p, 'At the shop', 'cue');
  await (await ideasOf(plain.p, cueNode)).waitFor({ timeout: 20000 });
  const surveyNode = await openTask(plain.p, 'Class survey', 'survey');
  const noIdeas = await ideasOf(plain.p, surveyNode);
  await plain.p.locator('.ca-panel-foot').getByRole('button', { name: 'See it on paper' }).waitFor();
  assert.equal(await noIdeas.count(), 0);
  void demo;
  await plain.context.close();

  assert.deepEqual(errors, []);
  console.log('Hub fit and adapt: passed');
} finally {
  await browser?.close();
  server?.kill();
}
