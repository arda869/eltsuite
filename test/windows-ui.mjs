// SOW-010 part 2 (5.03): the six shared window layouts (board 08) and the windows moved onto them,
// in a real browser with Firebase simulated (test/mock). Each window opens, keeps Tab inside, closes
// with Escape (a list inside it closes first), gives focus back to what opened it, keeps one height
// in a steady dialog, and fits a phone.
// Run: node test/windows-ui.mjs (WINDOWS_PORT to change the port, SHOTS=<folder> for pictures).
import { fillNewClass } from './make-class.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { reviewAi } from './cohesion.mjs';
const intoTask = async (p) => { // A task you left shows its answers with Edit task; that, or a click in the task, goes back to editing.
  const edit = p.getByRole('button', { name: 'Edit task', exact: true });
  if (await edit.isVisible()) await edit.click(); else await p.locator('.task-editor .ProseMirror').first().click();
  await p.locator('.task-editor .ProseMirror').first().waitFor();
};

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
  await page.waitForFunction(() => { if (!window.__mockDone) return false; return true; }, null, { timeout: 180000 });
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
  await picker.getByRole('tablist', { name: 'Source' }).waitFor();
  await shot(p, '5.03-layout-picker');
  await p.keyboard.press('Escape');
  await picker.waitFor({ state: 'detached' });
  pass('picker window');

  const toastButton = p.getByRole('button', { name: 'Show a toast', exact: true });
  await toastButton.click();
  await p.getByRole('status').filter({ hasText: 'Copied as text' }).waitFor();
  assert.equal(await toastButton.evaluate((el) => el === document.activeElement), true, 'A toast never takes focus');
  await shot(p, '5.03-layout-toast');
  await p.getByRole('status').filter({ hasText: 'Copied as text' }).waitFor({ state: 'detached', timeout: 5000 });
  pass('toast: heard, never takes focus, goes by itself');

  // 2. Share, on the shared window and people picker.
  await signIn(p);
  await p.goto(base + '/doc/sd-plan');
  const shareButton = p.getByRole('button', { name: 'Share', exact: true });
  await shareButton.waitFor({ timeout: 180000 });
  await shareButton.click();
  const share = p.getByRole('dialog', { name: /^Share “/ });
  await share.getByRole('heading', { name: 'People with access' }).waitFor();
  // The title says it all, so there is no small line above it.
  await share.getByRole('heading', { name: /^Share “/ }).waitFor();
  assert.equal(await share.locator('.win-kicker').count(), 0);
  const add = share.getByRole('combobox', { name: 'Add colleagues and learners' });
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
  pass('Share: the title, people search under the field, Escape twice, focus back');

  // 3. Page setup: a steady dialog with one height for every part.
  await p.getByRole('menuitem', { name: 'File', exact: true }).click();
  await p.getByRole('menuitem', { name: 'Page setup…', exact: true }).click();
  const setup = p.getByRole('dialog', { name: 'Page setup' });
  await setup.waitFor();
  const parts = setup.getByRole('tab');
  assert.deepEqual(await parts.allInnerTexts().then((t) => t.map((x) => x.split('\n')[0])), ['Paper', 'Margins', 'Page colour', 'Watermark and border', 'Lines and language', 'Text, header and footer']);
  await setup.getByRole('radio', { name: 'Pages', exact: true }).check();
  const sizes = [];
  for (let i = 0; i < 6; i++) { await parts.nth(i).click(); sizes.push(Math.round((await setup.boundingBox()).height)); }
  assert.equal(new Set(sizes).size, 1, 'Page setup keeps one height: ' + sizes.join(', '));
  await parts.nth(1).click();
  await setup.getByRole('textbox', { name: /^Top margin in/ }).fill('3');
  await setup.getByText(/cm at the top/).waitFor();
  await shot(p, '5.03-page-setup');
  await parts.nth(0).click();
  await setup.getByRole('radio', { name: 'Pageless', exact: true }).check();
  // Every part opens on a pageless document too, and says that pages turn on when something in it changes.
  await parts.nth(1).click();
  await setup.getByText(/turn pages on/i).first().waitFor();
  await parts.nth(0).click();
  await setup.getByRole('radio', { name: 'Pages', exact: true }).check();
  await tabStaysInside(p, 12);
  await p.keyboard.press('Escape');
  await setup.waitFor({ state: 'detached' });
  pass('Page setup: six parts, one height, Pageless, Escape');

  // 4. Add a person (Insert → Person…): the shared people picker by the text.
  await p.locator('.ProseMirror').first().click();
  await menuPick(p, 'Insert', 'Person…');
  const person = p.getByRole('dialog', { name: 'Add a person' });
  await person.getByRole('combobox', { name: 'Find a name' }).waitFor();
  await p.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Find a name');
  await shot(p, '5.03-add-a-person');
  await p.keyboard.type('zz');
  await person.getByText(/We couldn’t find “zz”/).waitFor();
  await p.keyboard.press('Escape');
  assert.equal(await person.isVisible(), true, 'Escape clears the search first');
  await p.keyboard.press('Escape');
  await person.waitFor({ state: 'detached' });
  pass('Add a person: search, Escape twice');

  // 5. New chat and New group in People: the shared people picker, grouped by class.
  await p.goto(base + '/messages');
  const newButton = p.getByRole('button', { name: 'New', exact: true });
  const newChat = async () => { await newButton.click(); await p.getByRole('menuitem', { name: 'New chat', exact: true }).click(); };
  await newChat();
  const chat = p.getByRole('dialog', { name: 'New chat' });
  await chat.getByRole('combobox', { name: 'Search names' }).waitFor();
  await chat.getByRole('button', { name: /Notes to self/ }).waitFor();
  await chat.locator('.wpp-opt').first().waitFor();
  // Pressing a person opens the chat with them, so choosing and counting are in New group.
  await chat.getByRole('button', { name: /^New group/ }).click();
  const group = p.getByRole('dialog', { name: 'New group' });
  await group.getByText('Choose at least two people').waitFor();
  for (let i = 0; i < 2; i++) await group.locator('.wpp-opt').nth(i).click();
  await group.getByText('2 people and you').waitFor();
  await shot(p, '5.03-new-message');
  await tabStaysInside(p, 10);
  await p.keyboard.press('Escape');
  await group.waitFor({ state: 'detached' });
  assert.equal(await newButton.evaluate((el) => el === document.activeElement), true, 'Focus goes back to New');
  pass('New chat: people grouped by class, chosen count, Escape, focus back');

  // 6. Move files: the files moving as chips under the title, the folders, the place at the foot.
  await p.goto(base + '/archive?show=files');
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

  // 7. Forward in Messages: the shared people picker for chats, a note, and how it will look.
  await p.goto(base + '/messages');
  await newChat();
  await p.getByRole('dialog', { name: 'New chat' }).getByRole('button', { name: /Notes to self/ }).click();
  await p.locator('[contenteditable="true"], textarea').last().click();
  await p.keyboard.type('Room 4 is free on Thursday at 10.');
  await p.keyboard.press('Enter');
  // Forward is in the message’s own menu.
  const more = p.locator('.bub').last().getByRole('button', { name: 'More', exact: true });
  await p.locator('.bub').last().hover();
  await more.click(); await p.getByRole('menuitem', { name: 'Forward…' }).click();
  const forward = p.getByRole('dialog', { name: 'Forward' });
  await forward.getByRole('combobox', { name: 'Find a chat' }).waitFor();
  await forward.getByRole('region', { name: 'How it will look' }).getByText('Room 4 is free on Thursday at 10.').waitFor();
  assert.equal(await forward.getByRole('button', { name: 'Forward', exact: true }).isDisabled(), true, 'Nothing is forwarded until a chat is chosen');
  await forward.getByRole('textbox').last().fill('For Thursday’s cover.');
  await forward.getByText('For Thursday’s cover.').last().waitFor();
  await shot(p, '5.03-forward');
  await tabStaysInside(p, 8);
  await p.keyboard.press('Escape');
  if (await forward.isVisible()) await p.keyboard.press('Escape');
  await forward.waitFor({ state: 'detached' });
  pass('Forward: chats in the people picker, a note, the preview, Escape');

  // 8. New class: one page with a name, a level and a colour; More details opens the rest, in the same height.
  await p.goto(base + '/classes');
  const classButton = p.getByRole('button', { name: /New class|Make a class/ }).first();
  await classButton.click();
  const newClass = p.getByRole('dialog', { name: 'Make a class', exact: true });
  await newClass.getByRole('heading', { name: 'Make a class' }).waitFor();
  assert.equal(await newClass.getByRole('tab').count(), 0, 'One page, with no steps');
  const className = newClass.getByLabel('Class name', { exact: true });
  await p.waitForFunction(() => document.activeElement?.closest('label')?.textContent.startsWith('Class name'));
  const makeClass = newClass.getByRole('button', { name: 'Make the class', exact: true });
  assert.equal(await makeClass.isDisabled(), true, 'Make the class waits for a class name');
  const classHeights = [];
  const classHeight = async () => classHeights.push(Math.round((await newClass.boundingBox()).height));
  await classHeight();
  await fillNewClass(newClass, 'B1 Evening', '13 to 17');
  await classHeight(); // The same size, whatever is chosen.
  assert.equal(await makeClass.isEnabled(), true);
  await newClass.locator('.nc-look').getByText('B1 Evening', { exact: true }).waitFor(); // The class as it will look.
  const colours = newClass.getByRole('radiogroup', { name: 'Colour', exact: true }).getByRole('radio');
  await colours.nth(2).click();
  assert.equal(await colours.nth(2).getAttribute('aria-checked'), 'true');
  const moreDetails = newClass.getByRole('button', { name: /^More details/ });
  assert.equal(await moreDetails.getAttribute('aria-expanded'), 'false');
  assert.equal(await newClass.getByLabel('Starts', { exact: true }).count(), 0, 'The dates wait under More details');
  await moreDetails.click();
  assert.equal(await moreDetails.getAttribute('aria-expanded'), 'true');
  await newClass.getByLabel('Starts', { exact: true }).fill('2027-01-11');
  await classHeight();
  assert.equal(await fits(newClass), true, 'New class stays on the screen with More details open');
  // Choosing a lesson style leaves the window where it is, with the top of its card out of sight too.
  const styleCards = newClass.locator('.lesson-style-option'), cardTop = () => styleCards.first().evaluate((e) => Math.round(e.getBoundingClientRect().top));
  await styleCards.first().evaluate((e) => { let s = e.parentElement; while (s && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; s.scrollTop += e.getBoundingClientRect().bottom - s.getBoundingClientRect().top - 60; });
  await p.waitForTimeout(300);
  const wasAt = await cardTop(), styleName = await styleCards.filter({ hasText: 'Exam Prep' }).locator('.lesson-style-option__label').boundingBox();
  await p.mouse.click(styleName.x + 20, styleName.y + 12); await p.waitForTimeout(600);
  assert.equal(await newClass.getByRole('radio', { name: 'Exam Prep' }).isChecked(), true);
  assert.equal(await cardTop(), wasAt, 'Make a class jumps when a lesson style is chosen');
  await tabStaysInside(p, 12);
  await moreDetails.click();
  await newClass.getByLabel('Starts', { exact: true }).waitFor({ state: 'detached' });
  await classHeight();
  assert.equal(new Set(classHeights).size, 1, 'New class keeps one height: ' + classHeights.join(', '));
  await moreDetails.click();
  assert.equal(await newClass.getByLabel('Starts', { exact: true }).getAttribute('data-day'), '2027-01-11', 'The date is kept while More details is closed');
  assert.equal(await className.inputValue(), 'B1 Evening', 'and so is the name');
  assert.equal(await colours.nth(2).getAttribute('aria-checked'), 'true', 'and the colour');
  await shot(p, '5.03-new-class');
  await tabStaysInside(p, 12);
  // A name was typed, so Escape asks before it goes, and Keep writing keeps it.
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Keep writing', exact: true }).click();
  assert.equal(await className.inputValue(), 'B1 Evening', 'Keep writing keeps the name');
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Discard', exact: true }).click();
  await newClass.waitFor({ state: 'detached' });
  assert.equal(await classButton.evaluate((el) => el === document.activeElement), true, 'Focus goes back to the button that opened New class');
  // With nothing typed, Escape and Cancel close it at once.
  for (const leave of [() => p.keyboard.press('Escape'), () => newClass.getByRole('button', { name: 'Cancel', exact: true }).click()]) {
    await classButton.click();
    await className.waitFor();
    await leave();
    await newClass.waitFor({ state: 'detached' });
    assert.equal(await classButton.evaluate((el) => el === document.activeElement), true, 'and again with nothing typed');
  }
  pass('New class: one page, More details, one height, fields kept, Escape asks, focus back');

  // 9. Class settings: sections down the left, one height, unsaved changes ask before closing.
  const demo = await p.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await p.goto(`${base}/class/${demo.classId}`);
  const classActions = p.getByRole('button', { name: 'Class actions', exact: true });
  await classActions.click();
  await p.getByRole('menuitem', { name: 'Class settings', exact: true }).click();
  const settings = p.getByRole('dialog', { name: 'Class settings' });
  const settingTabs = settings.getByRole('tab');
  // Other work adds sections after these (Printing), so the list is checked from its start.
  const settingNames = await settingTabs.allInnerTexts().then((t) => t.map((x) => x.trim()));
  assert.deepEqual(settingNames.slice(0, 9), ['About', 'Class times', 'Looks', 'Meeting link', 'Live', 'Messages', 'Discussion', 'People', 'Writing']);
  const settingHeights = [];
  for (let i = 0; i < settingNames.length; i++) { await settingTabs.nth(i).click(); assert.equal(await settings.getByRole('tabpanel').filter({ visible: true }).count(), 1); settingHeights.push(Math.round((await settings.boundingBox()).height)); }
  assert.equal(new Set(settingHeights).size, 1, 'Class settings keeps one height: ' + settingHeights.join(', '));
  await settingTabs.nth(0).click();
  await shot(p, '5.03-class-settings');
  await settings.getByLabel('Class name', { exact: true }).fill('Demo class, evenings');
  await settings.getByText('You have unsaved changes.').waitFor();
  await p.keyboard.press('Escape');
  await settings.getByText('Close without saving? You’ll lose your changes to this class. You can’t undo this.').waitFor();
  await p.keyboard.press('Escape');
  await settings.getByRole('button', { name: 'Save changes', exact: true }).waitFor();
  assert.equal(await settings.getByLabel('Class name', { exact: true }).inputValue(), 'Demo class, evenings', 'Escape twice keeps the changes');
  await settings.getByRole('button', { name: 'Cancel', exact: true }).click();
  await settings.getByRole('button', { name: 'Close without saving', exact: true }).click();
  await settings.waitFor({ state: 'detached' });
  pass('Class settings: every section, one height, unsaved changes ask first');

  // 10. Tell your class: written on the card learners will see, then who gets it and when; the rest under More choices.
  await classActions.click();
  await p.getByRole('menuitem', { name: 'Send an announcement', exact: true }).click();
  const announce = p.getByRole('dialog', { name: 'Tell your class' });
  await announce.getByRole('heading', { name: 'Tell your class' }).waitFor();
  const sendAll = announce.getByRole('button', { name: 'Send to the whole class', exact: true });
  assert.equal(await sendAll.isDisabled(), true, 'Nothing is sent until something is written');
  const announceHeights = [];
  const announceHeight = async () => announceHeights.push(Math.round((await announce.boundingBox()).height));
  await announceHeight();
  const notice = announce.locator('.an-card').getByRole('textbox', { name: 'Announcement' });
  await notice.fill('No class on Thursday 18 December. See you on Monday.');
  assert.notEqual((await announce.locator('.an-card b').innerText()).trim(), '', 'The card says who it is from, as learners see it');
  assert.equal(await sendAll.isEnabled(), true);
  // Some learners: the button says who it goes to, and waits until someone is chosen.
  await announce.getByRole('radio', { name: 'Some learners', exact: true }).click();
  assert.equal(await announce.getByRole('button', { name: 'Send', exact: true }).isDisabled(), true, 'Nobody is chosen yet');
  await announce.locator('.an-people button').first().click();
  assert.equal(await announce.getByRole('button', { name: /^Send to (?!the whole class)/ }).isEnabled(), true);
  await announce.getByRole('radio', { name: 'The whole class', exact: true }).click();
  const moreChoices = announce.getByRole('button', { name: /^More choices/ });
  await moreChoices.click();
  assert.equal(await moreChoices.getAttribute('aria-expanded'), 'true');
  await announce.getByRole('textbox', { name: 'Link (optional)' }).fill('https://school.example/monday');
  await announce.locator('.an-card').getByText('school.example/monday', { exact: true }).waitFor(); // The link is on the card too.
  await announceHeight();
  assert.equal(new Set(announceHeights).size, 1, 'Tell your class keeps one height: ' + announceHeights.join(', '));
  assert.equal(await fits(announce), true, 'Tell your class stays on the screen');
  await shot(p, '5.03-announcement');
  await tabStaysInside(p, 12);
  // Something was written, so Escape asks before it goes.
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Keep writing', exact: true }).click();
  assert.equal(await notice.inputValue(), 'No class on Thursday 18 December. See you on Monday.', 'Keep writing keeps the words');
  await announce.getByRole('textbox', { name: 'Link (optional)' }).fill('');
  await notice.fill('');
  await p.keyboard.press('Escape');
  await announce.waitFor({ state: 'detached' });
  assert.equal(await classActions.evaluate((el) => el === document.activeElement), true, 'Focus goes back to Class actions');
  pass('Tell your class: the card learners see, who gets it, More choices, one height, Escape asks, focus back');

  // 11. In the lesson editor: Lesson recap, Add to the task, Add a task and Import a task.
  await p.evaluate(async (owner) => {
    const all = JSON.parse(localStorage.getItem('mockauth')); all.teacher1.email = owner; localStorage.setItem('mockauth', JSON.stringify(all));
    const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiPilot', 'teacher1'), { enabled: true });
  }, 'ardanurioglu@gmail.com');
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.getByRole('textbox', { name: 'Task title', exact: true }).waitFor({ timeout: 60000 });
  await menuPick(p, 'File', 'Lesson recap…');
  const recap = p.getByRole('dialog', { name: 'Lesson recap' });
  await recap.getByRole('tab').first().waitFor();
  // The page is the recap as the learner sees it, and the teacher writes the comment on it.
  const recapTabs = recap.getByRole('tab');
  const recapPage = recap.getByRole('region', { name: /^The recap for / });
  await recapPage.getByText('What we did').waitFor();
  const recapHeights = [Math.round((await recap.boundingBox()).height)];
  const comment = recapPage.getByRole('textbox', { name: /^Your comment for/ });
  await comment.fill('Good work on follow-up questions today.');
  await shot(p, '5.03-lesson-recap');
  await tabStaysInside(p, 12);
  assert.ok(await recapTabs.count() > 1, 'A learner is in each row');
  const firstPage = await recapPage.getAttribute('aria-label');
  await recapTabs.nth(1).click();
  assert.equal(await recapTabs.nth(1).getAttribute('aria-selected'), 'true');
  assert.notEqual(await recapPage.getAttribute('aria-label'), firstPage, 'The page is the learner chosen');
  // Each learner has their own comment: it changes just after the page does, and is never kept with someone else.
  await p.waitForFunction(() => document.querySelector('.recap-dialog textarea')?.value === '');
  recapHeights.push(Math.round((await recap.boundingBox()).height));
  await recapTabs.nth(0).click();
  await p.waitForFunction(() => document.querySelector('.recap-dialog textarea')?.value === 'Good work on follow-up questions today.'); // Kept between learners.
  assert.equal(await p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => k.includes('/recaps/') && v.comment === 'Good work on follow-up questions today.').length), 1, 'The comment is saved for one learner only');
  recapHeights.push(Math.round((await recap.boundingBox()).height));
  assert.equal(new Set(recapHeights).size, 1, 'Lesson recap keeps one height: ' + recapHeights.join(', '));
  await p.keyboard.press('Escape');
  await recap.waitFor({ state: 'detached' });
  pass('Lesson recap: learners on the left, the comment written on the recap as the learner sees it, one height');

  // + Add to task is in the lesson's row of text tools, for the task text the cursor is in.
  await intoTask(p);
  const galleryButton = p.locator('.lesson-tools-row .tb-add').first();
  await galleryButton.click();
  const gallery = p.getByRole('dialog', { name: /^Add to/ });
  await gallery.locator('.gallery-card').first().waitFor();
  const galleryHeights = [Math.round((await gallery.boundingBox()).height)];
  await shot(p, '5.03-add-to-the-task');
  await gallery.getByRole('searchbox', { name: 'Search items to add' }).fill('match');
  await gallery.getByText(/match(es)?$/).first().waitFor();
  galleryHeights.push(Math.round((await gallery.boundingBox()).height));
  assert.equal(new Set(galleryHeights).size, 1, 'Add to the task keeps one height while you search: ' + galleryHeights.join(', '));
  // The Add window (SOW-016): Escape clears a search first, then closes.
  await p.keyboard.press('Escape');
  assert.equal(await gallery.getByRole('searchbox', { name: 'Search items to add' }).inputValue(), '', 'Escape clears the search first');
  await p.keyboard.press('Escape');
  await gallery.waitFor({ state: 'detached' });
  assert.equal(await p.locator('.task-editor .ProseMirror').first().evaluate((el) => el.contains(document.activeElement)), true, 'Focus goes back to the task text');
  pass('Add to the task: search under the title, one height, Escape clears then closes, focus back');

  await p.locator('.task-insert').last().locator('summary').click();
  const addTask = p.getByRole('dialog', { name: 'Add a task' });
  await addTask.getByRole('button', { name: 'New task', exact: true }).waitFor();
  await shot(p, '5.03-add-a-task');
  await addTask.getByRole('tab', { name: 'Import a task' }).click();
  const importTask = p.getByRole('dialog', { name: 'Import a task' });
  const importSteps = importTask.getByRole('tab'); await importSteps.first().waitFor();
  assert.deepEqual(await importSteps.allInnerTexts().then((t) => t.map((x) => x.split('\n').filter(Boolean).slice(-2)[0].trim())), ['Choose source', 'Mark the part', 'Check the task and answer key']);
  assert.equal(await importSteps.nth(1).isDisabled(), true, 'Mark the part waits for a source');
  const importHeights = [Math.round((await importTask.boundingBox()).height)];
  await importTask.getByRole('textbox', { name: 'Or paste text' }).fill('1 Yesterday I ____ (go) to the park.\n2 She ____ (see) a film.');
  await importTask.getByRole('button', { name: 'Next: mark the part', exact: true }).click();
  await importTask.getByText('1 credit · you check the task before you add it').waitFor().catch(() => importTask.locator('#mi-requirement').waitFor());
  importHeights.push(Math.round((await importTask.boundingBox()).height));
  assert.equal(new Set(importHeights).size, 1, 'Import a task keeps one height: ' + importHeights.join(', '));
  await shot(p, '5.03-import-a-task');
  await importTask.getByRole('button', { name: 'Back', exact: true }).click();
  assert.equal(await importTask.getByRole('textbox', { name: 'Or paste text' }).inputValue().then((v) => v.startsWith('1 Yesterday')), true, 'The pasted text is kept between steps');
  await importTask.getByRole('button', { name: 'Close', exact: true }).click();
  // Text has been pasted, so closing asks first.
  await p.getByRole('button', { name: 'Close import', exact: true }).click();
  await importTask.waitFor({ state: 'detached' });
  pass('Add a task and Import a task: three steps, one height, text kept between steps');

  // 12. The AI windows, from Tools: one box to ask in, the task as it is beside it, the cost on the button.
  await menuPick(p, 'Tools', 'Edit with AI…');
  const edit = p.getByRole('dialog', { name: 'Edit with AI', exact: true });
  await edit.getByText(/Your task stays as it is until you use the new version\./).waitFor();
  await edit.getByRole('region', { name: 'Your current task' }).locator('.ai-task-card').waitFor();
  const change = edit.getByRole('button', { name: 'Change the task', exact: true });
  assert.equal(await change.isDisabled(), true, 'Say what to change first');
  await edit.getByRole('textbox', { name: 'What would you like?' }).fill('Make the instructions shorter.');
  await change.getByTitle('Uses 1 AI credit', { exact: true }).waitFor(); // The cost is there before anything runs.
  assert.equal(await change.isEnabled(), true);
  await shot(p, '5.03-edit-with-ai');
  await tabStaysInside(p, 10);
  await edit.getByRole('button', { name: 'Close', exact: true }).click();
  await edit.waitFor({ state: 'detached' });
  await menuPick(p, 'Tools', 'Make a task with AI…');
  const make = p.getByRole('dialog', { name: 'Make a task with AI' });
  await make.getByText('Leave the box empty to get the task that fits this lesson best.').waitFor();
  assert.equal(await make.getByRole('group', { name: 'Ideas for this lesson' }).getByRole('button').count(), 3, 'Ideas are there at once, from the lesson');
  const makeTask = make.getByRole('button', { name: 'Make the task', exact: true });
  await makeTask.getByTitle('Uses 1 AI credit', { exact: true }).waitFor();
  assert.equal(await makeTask.isEnabled(), true, 'An empty box lets AI choose the next task');
  await shot(p, '5.03-make-a-task');
  await tabStaysInside(p, 10);
  await make.getByRole('button', { name: 'Close', exact: true }).click();
  await make.waitFor({ state: 'detached' });
  pass('AI windows: one box, the task beside it, the cost on the button before anything runs');

  // 13. How your learners are doing: a grid of learners and activities that opens the evidence.
  await menuPick(p, 'Tools', 'How learners are doing…');
  const insights = p.getByRole('dialog', { name: 'How your learners are doing' });
  await insights.getByRole('radio', { name: 'This task', exact: true }).click();
  await insights.getByRole('button', { name: 'Check this task', exact: true }).click();
  await reviewAi(p, 'How your learners are doing');
  await insights.getByText('Alex answered two of three assessed items correctly.', { exact: true }).waitFor({ timeout: 60000 });
  const grid = insights.getByRole('table');
  assert.equal(await grid.getByRole('row').count(), 3, 'A row for each learner under the headings');
  const mark = grid.getByRole('button', { name: /^Alex, .*: Partly right, 2 of 3\. See the answers$/ });
  await mark.click();
  await p.waitForFunction(() => document.activeElement?.tagName === 'ARTICLE' && !!document.activeElement.querySelector('details[open]'));
  await insights.getByText(/No time recorded/).waitFor();
  await shot(p, '5.03-learner-insights');
  await insights.getByRole('button', { name: 'Needs help first' }).click();
  assert.equal(await insights.getByRole('button', { name: 'Needs help first' }).getAttribute('aria-pressed'), 'true');
  await insights.getByRole('button', { name: 'Close', exact: true }).click();
  await insights.waitFor({ state: 'detached' });
  pass('Learner insights: the progress grid, a mark opens that learner’s evidence');

  // 14. Record together, from New in Media Editor: colleagues in the shared people picker. And menus share one hover.
  const tinted = async (menuItem) => {
    const plainBg = await menuItem.evaluate((el) => getComputedStyle(el).backgroundColor);
    await menuItem.hover();
    await p.waitForTimeout(200);
    const hoverBg = await menuItem.evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.notEqual(hoverBg, plainBg, 'A menu item is tinted under the pointer');
    assert.equal(await menuItem.evaluate((el) => getComputedStyle(el).color), await p.getByRole('menuitem').first().evaluate((el) => getComputedStyle(el).color), 'and its text stays ink');
    return hoverBg;
  };
  await p.goto(base + '/archive');
  await p.getByRole('button', { name: '+ New', exact: true }).click();
  const filesTint = await tinted(p.getByRole('menuitem', { name: 'Recording', exact: true }));
  await shot(p, '5.03-menu-hover');
  await p.goto(base + '/media');
  const newMedia = p.getByRole('button', { name: '+ New', exact: true });
  await newMedia.click();
  const menuItem = p.getByRole('menuitem', { name: 'Record together', exact: true });
  assert.equal(await tinted(menuItem), filesTint, 'The same tint in both apps');
  await menuItem.click();
  const together = p.getByRole('dialog', { name: 'Record together' });
  await together.locator('.wpp-opt').first().click();
  await together.getByText('1 chosen · everyone needs headphones').waitFor();
  assert.equal(await together.getByRole('button', { name: 'Start and send the link', exact: true }).isEnabled(), true);
  await shot(p, '5.03-record-together');
  await tabStaysInside(p, 8);
  await p.keyboard.press('Escape');
  if (await together.isVisible()) await p.keyboard.press('Escape');
  await together.waitFor({ state: 'detached' });
  assert.equal(await newMedia.evaluate((el) => el === document.activeElement), true, 'Focus goes back to + New');
  pass('Record together: colleagues in the people picker; menus share one hover');

  // 15. A phone: windows are sheets with the whole width.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const q = await phone.newPage();
  q.setDefaultTimeout(20000);
  await q.goto(base + '/test/windows-check.html');
  await q.getByRole('button', { name: 'Open steady', exact: true }).click();
  assert.equal(await fits(q.getByRole('dialog', { name: 'Page setup' })), true, 'Steady dialog fits a phone');
  await shot(q, '5.03-layout-steady-dialog-phone');
  await signIn(q);
  await q.goto(base + '/doc/sd-plan');
  // An empty document opens on a phone to be written in: Share comes back with Done.
  await q.locator('.dp-bar').getByRole('button', { name: 'Done', exact: true }).click();
  await q.getByRole('button', { name: 'Share', exact: true }).first().click();
  const phoneShare = q.getByRole('dialog', { name: /^Share “/ });
  await phoneShare.getByRole('heading', { name: 'People with access' }).waitFor();
  assert.equal(await fits(phoneShare), true, 'Share fits a phone');
  await shot(q, '5.03-share-phone');
  await q.keyboard.press('Escape');
  await phoneShare.waitFor({ state: 'detached' });
  await q.goto(base + '/classes');
  await q.getByRole('button', { name: /New class|Make a class/ }).first().click();
  const phoneClass = q.getByRole('dialog', { name: 'Make a class', exact: true });
  await fillNewClass(phoneClass, 'B1 Evening', 'Under 13');
  assert.equal(await fits(phoneClass), true, 'New class fits a phone');
  await shot(q, '5.03-new-class-phone');
  await phoneClass.getByRole('button', { name: /^More details/ }).click();
  await phoneClass.getByLabel('Starts', { exact: true }).waitFor();
  assert.equal(await fits(phoneClass), true, 'and with More details open');
  // A name was typed, so Escape asks here too, in a box that fits.
  await q.keyboard.press('Escape');
  const discard = q.getByRole('button', { name: 'Discard', exact: true });
  await discard.waitFor();
  assert.equal(await fits(q.locator('.wn').filter({ has: discard })), true, 'The question fits a phone');
  await discard.click();
  await phoneClass.waitFor({ state: 'detached' });
  const phoneDemo = await q.evaluate(() => JSON.parse(localStorage.getItem('mockdemo')));
  await q.goto(`${base}/class/${phoneDemo.classId}`);
  await q.getByRole('button', { name: 'Class actions', exact: true }).click();
  await q.getByRole('menuitem', { name: 'Class settings', exact: true }).click();
  const phoneSettings = q.getByRole('dialog', { name: 'Class settings' });
  await phoneSettings.locator('.cs-list button').first().waitFor(); // on a phone its parts are a list
  assert.equal(await fits(phoneSettings), true, 'Class settings fits a phone');
  await shot(q, '5.03-class-settings-phone');
  await phoneSettings.getByRole('button', { name: 'Close', exact: true }).click();
  await phoneSettings.waitFor({ state: 'detached' });
  await q.getByRole('button', { name: 'Class actions', exact: true }).click();
  await q.getByRole('menuitem', { name: 'Send an announcement', exact: true }).click();
  const phoneAnnounce = q.getByRole('dialog', { name: 'Tell your class' });
  await phoneAnnounce.getByRole('textbox', { name: 'Announcement' }).fill('No class on Thursday 18 December.');
  assert.equal(await fits(phoneAnnounce), true, 'Announcement fits a phone');
  await shot(q, '5.03-announcement-phone');
  pass('phone: sheets with the whole width');

  assert.deepEqual(errors, [], 'No page errors');
  console.log('windows-ui: all passed');
} finally {
  await browser?.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
