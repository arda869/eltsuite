// SOW-010 part 2 (5.03): the six shared window layouts (board 08) and the windows moved onto them,
// in a real browser with Firebase simulated (test/mock). Each window opens, keeps Tab inside, closes
// with Escape (a list inside it closes first), gives focus back to what opened it, keeps one height
// in a steady dialog, and fits a phone.
// Run: node test/windows-ui.mjs (WINDOWS_PORT to change the port, SHOTS=<folder> for pictures).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const port = process.env.WINDOWS_PORT || '5349', base = 'http://127.0.0.1:' + port;
const shots = process.env.SHOTS;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
const shot = async (page, name) => { if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }); } };
const pass = (what) => console.log('PASS ' + what);
const inside = (page) => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
// Tab and Shift+Tab many times: focus never leaves the window.
const tabStaysInside = async (page, times = 24) => {
  for (let i = 0; i < times; i++) { await page.keyboard.press(i % 5 === 4 ? 'Shift+Tab' : 'Tab'); assert.equal(await inside(page), true, 'Tab left the window'); }
};
const fits = (dialog) => dialog.evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
// Signed in as the simulated teacher, with colleagues and a shared document (test/mock).
const signIn = async (page) => {
  await page.goto(base + '/dev.html?seed&as=teacher', { timeout: 180000 });
  await page.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return true; }, null, { timeout: 180000 });
  await page.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
  await page.goto(base + '/dev.html?colleagues&as=teacher');
  await page.waitForFunction(() => localStorage.getItem('mockcolleagues') === '1', null, { timeout: 180000 });
};
const menuPick = async (page, top, ...path) => {
  await page.getByRole('menuitem', { name: top, exact: true }).click();
  for (const [i, name] of path.entries()) {
    const menu = page.locator('.document-menu-popup').last();
    if (i < path.length - 1) { await menu.getByRole('menuitem', { name, exact: true }).click(); await page.locator('.document-submenu').nth(i).waitFor(); }
    else await menu.getByRole('menuitem', { name, exact: true }).click();
  }
};

try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/test/windows-check.tsx').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));

  // 1. The layouts on their own (test/windows-check.tsx).
  p.setDefaultNavigationTimeout(180000);
  await p.goto(base + '/test/windows-check.html');
  const opener = p.getByRole('button', { name: 'Open steady', exact: true });
  await opener.waitFor({ timeout: 180000 });
  // A fresh server may reload the page once while it prepares the libraries.
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(1500);
  await opener.waitFor({ timeout: 180000 });
  await opener.click();
  const steady = p.getByRole('dialog', { name: 'Page setup' });
  await steady.waitFor();
  await p.waitForFunction(() => !!document.activeElement?.closest('[role="dialog"]'));
  const tabs = steady.getByRole('tab');
  assert.equal(await tabs.count(), 3);
  const heights = [];
  for (let i = 0; i < 3; i++) {
    await tabs.nth(i).click();
    assert.equal(await tabs.nth(i).getAttribute('aria-selected'), 'true');
    heights.push(Math.round((await steady.boundingBox()).height));
  }
  assert.equal(new Set(heights).size, 1, 'A steady dialog keeps one height: ' + heights.join(', '));
  await tabs.nth(0).focus();
  await p.keyboard.press('ArrowDown');
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true', 'Down moves to the next section');
  assert.equal(await steady.getByRole('tabpanel').filter({ visible: true }).count(), 1, 'One section shows at a time');
  await tabStaysInside(p);
  await shot(p, '5.03-layout-steady-dialog');
  await p.keyboard.press('Escape');
  await steady.waitFor({ state: 'detached' });
  assert.equal(await opener.evaluate((el) => el === document.activeElement), true, 'Focus goes back to the button that opened it');
  pass('steady dialog: sections, one height, Tab inside, Escape, focus back');

  const peopleOpener = p.getByRole('button', { name: 'Open people', exact: true });
  await peopleOpener.click();
  const people = p.getByRole('dialog', { name: 'Add people to B1 Evening' });
  const search = people.getByRole('combobox');
  await search.waitFor();
  await p.waitForFunction(() => document.activeElement?.getAttribute('role') === 'combobox');
  await search.fill('maria');
  await p.keyboard.press('Enter');
  await people.getByRole('button', { name: 'Remove Maria López' }).waitFor();
  await search.fill('jonas@school.example');
  await p.keyboard.press('Enter');
  await people.getByRole('button', { name: 'Remove jonas@school.example' }).waitFor();
  assert.equal(await people.getByRole('button', { name: 'Add 2 people' }).isEnabled(), true);
  await shot(p, '5.03-layout-people-picker');
  await p.keyboard.press('Backspace');
  assert.equal(await people.getByRole('button', { name: 'Remove jonas@school.example' }).count(), 0, 'Backspace takes the last chip off');
  await search.fill('aiko');
  await p.keyboard.press('Escape');
  assert.equal(await search.inputValue(), '', 'Escape clears the search first');
  assert.equal(await people.isVisible(), true, 'and the window stays open');
  await p.keyboard.press('Escape');
  await people.waitFor({ state: 'detached' });
  assert.equal(await peopleOpener.evaluate((el) => el === document.activeElement), true);
  pass('people picker: search, Enter adds, email address, Backspace, Escape twice, focus back');

  await p.getByRole('button', { name: 'Open assist', exact: true }).click();
  const assist = p.getByRole('dialog', { name: 'Change this task' });
  await assist.getByText('2 credits · nothing changes until you apply').waitFor();
  await assist.getByRole('region', { name: 'Preview' }).waitFor();
  await shot(p, '5.03-layout-ai-window');
  await assist.getByRole('button', { name: 'Close' }).click();
  pass('AI window: the cost before anything runs, the preview beside the request');

  await p.getByRole('button', { name: 'Open picker', exact: true }).click();
  const picker = p.getByRole('dialog', { name: 'Add a PDF' });
  await picker.getByRole('tablist', { name: 'Where from' }).waitFor();
  await shot(p, '5.03-layout-picker');
  await p.keyboard.press('Escape');
  await picker.waitFor({ state: 'detached' });
  pass('picker window');

  const toastButton = p.getByRole('button', { name: 'Show a toast', exact: true });
  await toastButton.click();
  await p.getByRole('status').filter({ hasText: 'SuiteScript copied' }).waitFor();
  assert.equal(await toastButton.evaluate((el) => el === document.activeElement), true, 'A toast never takes focus');
  await shot(p, '5.03-layout-toast');
  await p.getByRole('status').filter({ hasText: 'SuiteScript copied' }).waitFor({ state: 'detached', timeout: 5000 });
  pass('toast: heard, never takes focus, goes by itself');

  // 2. Share, on the shared window and people picker.
  await signIn(p);
  await p.goto(base + '/doc/sd-plan');
  const shareButton = p.getByRole('button', { name: 'Share', exact: true });
  await shareButton.waitFor({ timeout: 180000 });
  await shareButton.click();
  const share = p.getByRole('dialog', { name: /^Share “/ });
  await share.getByRole('heading', { name: 'People with access' }).waitFor();
  await share.getByText('Share', { exact: true }).first().waitFor();
  const add = share.getByRole('combobox', { name: 'Add colleagues, learners and classes' });
  await add.click();
  await share.getByRole('listbox').waitFor();
  await shot(p, '5.03-share-search');
  await p.keyboard.press('Escape');
  assert.equal(await share.isVisible(), true, 'Escape closes the list of people first');
  await tabStaysInside(p);
  await shot(p, '5.03-share');
  await p.keyboard.press('Escape');
  await share.waitFor({ state: 'detached' });
  assert.equal(await shareButton.evaluate((el) => el === document.activeElement), true, 'Focus goes back to Share');
  pass('Share: kicker and title, people search under the field, Escape twice, focus back');

  // 3. Page setup: a steady dialog with one height for every part.
  await p.getByRole('menuitem', { name: 'File', exact: true }).click();
  await p.getByRole('menuitem', { name: 'Page setup…', exact: true }).click();
  const setup = p.getByRole('dialog', { name: 'Page setup' });
  await setup.waitFor();
  const parts = setup.getByRole('tab');
  assert.deepEqual(await parts.allInnerTexts().then((t) => t.map((x) => x.split('\n')[0])), ['Paper', 'Margins', 'Page colour', 'Text, header and footer']);
  await setup.getByRole('radio', { name: 'Pages', exact: true }).check();
  const sizes = [];
  for (let i = 0; i < 4; i++) { await parts.nth(i).click(); sizes.push(Math.round((await setup.boundingBox()).height)); }
  assert.equal(new Set(sizes).size, 1, 'Page setup keeps one height: ' + sizes.join(', '));
  await parts.nth(1).click();
  await setup.getByRole('textbox', { name: /^Top margin in/ }).fill('3');
  await setup.getByText(/cm at the top/).waitFor();
  await shot(p, '5.03-page-setup');
  await parts.nth(0).click();
  await setup.getByRole('radio', { name: 'Pageless', exact: true }).check();
  assert.equal(await parts.nth(1).isDisabled(), true, 'Pageless has no margins');
  await setup.getByRole('radio', { name: 'Pages', exact: true }).check();
  await tabStaysInside(p, 12);
  await p.keyboard.press('Escape');
  await setup.waitFor({ state: 'detached' });
  pass('Page setup: four parts, one height, Pageless, Escape');

  // 4. Add a person (Insert → Person…): the shared people picker by the text.
  await p.locator('.ProseMirror').first().click();
  await menuPick(p, 'Insert', 'Person…');
  const person = p.getByRole('dialog', { name: 'Add a person' });
  await person.getByRole('combobox', { name: 'Find a name' }).waitFor();
  await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Find a name');
  await shot(p, '5.03-add-a-person');
  await p.keyboard.type('zz');
  await person.getByText(/No one found for “zz”/).waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await person.isVisible(), true, 'Escape clears the search first');
  await p.keyboard.press('Escape');
  await person.waitFor({ state: 'detached' });
  pass('Add a person: search, Escape twice');

  // 5. New message and New group in Messages: the shared people picker, grouped by class.
  await p.goto(base + '/messages');
  const newButton = p.getByRole('button', { name: '+ New', exact: true });
  await newButton.click();
  const chat = p.getByRole('dialog', { name: 'New message' });
  await chat.getByRole('combobox', { name: 'Search names' }).waitFor();
  await chat.getByRole('button', { name: /Notes to self/ }).waitFor();
  await chat.locator('.wpp-opt').first().waitFor();
  await chat.locator('.wpp-opt').first().click();
  await chat.getByText('1 chosen').waitFor();
  await shot(p, '5.03-new-message');
  await tabStaysInside(p, 10);
  await p.keyboard.press('Escape');
  await chat.waitFor({ state: 'detached' });
  assert.equal(await newButton.evaluate((el) => el === document.activeElement), true, 'Focus goes back to + New');
  pass('New message: people grouped by class, chosen count, Escape, focus back');

  // 6. Move files: the files moving as chips under the title, the folders, the place at the foot.
  await p.goto(base + '/archive');
  await p.locator('.ma-card').first().waitFor({ timeout: 60000 });
  // The first of your own files (a class's lessons can't be moved).
  const moveItem = p.getByRole('menuitem', { name: 'Move to…', exact: true });
  for (let i = 0; i < Math.min(12, await p.locator('.ma-card').count()); i++) {
    await p.locator('.ma-card').nth(i).click({ button: 'right' });
    await p.getByRole('menuitem').first().waitFor();
    if (await moveItem.count()) break;
    await p.keyboard.press('Escape');
  }
  await moveItem.click();
  const move = p.getByRole('dialog', { name: 'Move' });
  await move.getByRole('heading', { name: 'Move to a folder' }).waitFor();
  await move.locator('.ma-move-chip').first().waitFor();
  await move.getByText('Move to', { exact: false }).last().waitFor();
  assert.equal(await move.getByRole('button', { name: 'Move here' }).count(), 1);
  await shot(p, '5.03-move-files');
  await p.keyboard.press('Escape');
  await move.waitFor({ state: 'detached' });
  pass('Move files: chips, folders, the place at the foot, Escape');

  // 7. A phone: windows are sheets with the whole width.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const q = await phone.newPage();
  q.setDefaultTimeout(20000);
  await q.goto(base + '/test/windows-check.html');
  await q.getByRole('button', { name: 'Open steady', exact: true }).click();
  assert.equal(await fits(q.getByRole('dialog', { name: 'Page setup' })), true, 'Steady dialog fits a phone');
  await shot(q, '5.03-layout-steady-dialog-phone');
  await signIn(q);
  await q.goto(base + '/doc/sd-plan');
  await q.getByRole('button', { name: 'Share', exact: true }).first().click();
  const phoneShare = q.getByRole('dialog', { name: /^Share “/ });
  await phoneShare.getByRole('heading', { name: 'People with access' }).waitFor();
  assert.equal(await fits(phoneShare), true, 'Share fits a phone');
  await shot(q, '5.03-share-phone');
  await q.keyboard.press('Escape');
  await phoneShare.waitFor({ state: 'detached' });
  pass('phone: sheets with the whole width');

  assert.deepEqual(errors, [], 'No page errors');
  console.log('windows-ui: all passed');
} finally {
  await browser?.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
