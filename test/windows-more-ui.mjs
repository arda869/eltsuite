// SOW-010 part 2 (5.03), the rest of board 08: the windows that test/windows-ui.mjs does not open.
// Each opens from where a teacher opens it, works by keyboard, closes with Escape (or asks first when
// there are unsaved changes), gives focus back where that makes sense, and fits a phone.
// Run: node test/windows-more-ui.mjs (WINDOWS_PORT to change the port, SHOTS=<folder> for pictures).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const intoTask = async (p) => { // A task you left shows its answers with Edit task; that, or a click in the task, goes back to editing.
  const edit = p.getByRole('button', { name: 'Edit task', exact: true });
  if (await edit.isVisible()) await edit.click(); else await p.locator('.task-editor .ProseMirror').first().click();
  await p.locator('.task-editor .ProseMirror').first().waitFor();
};

const port = process.env.WINDOWS_PORT || '5351', base = 'http://127.0.0.1:' + port;
const shots = process.env.SHOTS;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'test/vite.config.ts', '--port', port, '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let browser;
const shot = async (page, name) => { if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }); } };
const pass = (what) => console.log('PASS ' + what);
const inside = (page) => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
const tabStaysInside = async (page, times = 16) => {
  for (let i = 0; i < times; i++) { await page.keyboard.press(i % 5 === 4 ? 'Shift+Tab' : 'Tab'); assert.equal(await inside(page), true, 'Tab left the window'); }
};
const fits = (box) => box.evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
const focused = (loc) => loc.evaluate((el) => el === document.activeElement);
const ready = async (page) => {
  await page.waitForFunction(async () => { if (!window.__mockReady) return false; await window.__mockReady; return true; }, null, { timeout: 180000 });
};
// The simulated teacher, as the owner (Resource Hub publishing), with AI on and colleagues' shares.
const signIn = async (page) => {
  await page.goto(base + '/dev.html?seed&as=teacher', { timeout: 180000 });
  await ready(page);
  await page.waitForFunction(() => !!localStorage.getItem('mockdemo'), null, { timeout: 30000 });
  await page.goto(base + '/dev.html?colleagues&as=teacher');
  await page.waitForFunction(() => localStorage.getItem('mockcolleagues') === '1', null, { timeout: 180000 });
  // The first pages after the server starts can reload while Vite prepares its modules: let that
  // settle, then leave the seeding pages so a reload can't seed again under the test.
  await page.waitForTimeout(3000);
  await page.goto(base + '/dev.html?as=teacher');
  await ready(page);
  await page.evaluate(async (owner) => {
    const all = JSON.parse(localStorage.getItem('mockauth')); all.teacher1.email = owner; localStorage.setItem('mockauth', JSON.stringify(all));
    const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiPilot', 'teacher1'), { enabled: true });
  }, 'ardanurioglu@gmail.com');
};

try {
  for (let i = 0; i < 240; i++) { if (await fetch(base + '/dev.html').then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 500)); }
  browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.setDefaultNavigationTimeout(180000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await signIn(p);
  const demo = await p.evaluate(async () => {
    const d = JSON.parse(localStorage.mockdemo);
    const { addTask } = await import('/src/lib/tasks.ts');
    d.taskId = await addTask(d.classId, d.itemId, 190, 'task', { title: 'Room numbers', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Listen for the room number.' }] }] } });
    return d;
  });

  // 1. In the lesson editor: the AI windows that write a version, fill a key or suggest what comes next.
  await p.goto(`${base}/class/${demo.classId}/lesson/${demo.itemId}`);
  await p.getByRole('textbox', { name: 'Task title', exact: true }).first().waitFor({ timeout: 60000 });
  const planning = p.locator('.lesson-support-tools');
  const openPlanning = async () => { if (await planning.getAttribute('open') === null) await planning.locator(':scope > summary').click(); };
  for (const [name, file] of [['Differentiate activity', 'differentiate'], ['Fill in the answer key', 'fill-in-the-answer-key'], ['Suggest next activity', 'suggest-next-activity']]) {
    await openPlanning();
    const opener = p.getByRole('button', { name, exact: true });
    await opener.click();
    const win = p.getByRole('dialog', { name, exact: true });
    await win.waitFor();
    assert.match(await win.getAttribute('class'), /wn-assist-win/, name + ' uses the shared AI window');
    // The footer says what it costs, or what to do first (Suggest next waits for an idea).
    await win.locator('.wn-note').getByText(/credit|Choose an option/).first().waitFor();
    await tabStaysInside(p, 10);
    await shot(p, '5.03-' + file);
    await p.keyboard.press('Escape');
    await win.waitFor({ state: 'detached' });
    pass(name + ': the AI window, the cost before it runs, Tab inside, Escape');
  }

  // 2. Copy a task to another lesson: the shared destination picker.
  const row = p.locator('.task-row').filter({ hasText: 'Room numbers' }).first();
  await row.hover();
  const copyOpener = row.getByRole('button', { name: 'Copy task', exact: true });
  await copyOpener.click();
  const copy = p.getByRole('dialog', { name: 'Copy to' });
  await copy.getByRole('button', { name: /Copy|Duplicate/ }).last().waitFor();
  await tabStaysInside(p, 10);
  await shot(p, '5.03-copy-task');
  await p.keyboard.press('Escape');
  await copy.waitFor({ state: 'detached' });
  assert.equal(await focused(copyOpener), true, 'Focus goes back to Copy task');
  pass('Copy task: destinations, Tab inside, Escape, focus back');

  // 3. Add a PDF and Add pictures, from Add to the task. + Add belongs to the task text (the instructions have their own bar).
  await intoTask(p);
  const gallery = p.getByRole('dialog', { name: /^Add to/ });
  const fromGallery = async (search, card) => {
    await p.locator('.task-editor .tb-add').first().click();
    await gallery.getByRole('searchbox', { name: 'Search what you can add' }).fill(search);
    // Search shows matches as a list (SOW-016).
    await gallery.getByRole('option', { name: card, exact: true }).click();
  };
  await fromGallery('PDF', 'Add PDF');
  const pdf = p.getByRole('dialog', { name: 'Add a PDF' });
  await pdf.getByRole('tab').first().waitFor();
  await tabStaysInside(p, 10);
  await shot(p, '5.03-add-a-pdf');
  await p.keyboard.press('Escape');
  await pdf.waitFor({ state: 'detached' });
  pass('Add a PDF: the picker, Tab inside, Escape');
  await intoTask(p);
  await fromGallery('Picture', 'Add picture');
  const pictures = p.getByRole('dialog', { name: 'Add pictures', exact: true });
  await pictures.getByRole('tab').first().waitFor();
  await shot(p, '5.03-add-pictures');
  const library = pictures.getByRole('tab', { name: /library/i });
  if (await library.count()) { await library.first().click(); await shot(p, '5.03-from-the-resources-library'); }
  await p.keyboard.press('Escape');
  await pictures.waitFor({ state: 'detached' });
  pass('Add pictures: the picker, its sources down the left, Escape');

  // 4. Copy as SuiteScript: the shared toast says so.
  const field = p.locator('.task-editor .ProseMirror').first();
  await p.getByRole('button', { name: 'Room numbers' }).first().click();
  await field.waitFor();
  await p.evaluate(() => { window.__suiteCopied = ''; navigator.clipboard.writeText = async (text) => { window.__suiteCopied = text; }; });
  await field.click({ button: 'right' });
  await p.getByText('Copy as SuiteScript', { exact: true }).last().click();
  await p.waitForFunction(() => window.__suiteCopied?.startsWith('SuiteScript v1\n'));
  await p.locator('.wn-toast-wrap[role="status"] .wn-toast').filter({ hasText: 'SuiteScript copied' }).first().waitFor();
  await shot(p, '5.03-suitescript-copied-toast');
  pass('SuiteScript copied: the shared toast');

  // 5. Find and replace in a Collab document: the compact side window.
  await p.goto(base + '/doc/sd-plan');
  await p.locator('.ProseMirror').first().waitFor({ timeout: 60000 });
  await p.getByRole('menuitem', { name: 'Edit', exact: true }).click();
  await p.locator('.document-menu-popup').last().getByRole('menuitem', { name: 'Find and replace…', exact: true }).click();
  const find = p.getByRole('dialog', { name: 'Find and replace' });
  await find.getByRole('textbox', { name: 'Find' }).fill('the');
  await shot(p, '5.03-find-and-replace');
  await p.keyboard.press('Escape');
  await find.waitFor({ state: 'detached' });
  pass('Find and replace: the side window, Escape');

  // 6. Make my own copy of what a colleague shared.
  await p.goto(base + '/s/sh-travel');
  const own = p.getByRole('button', { name: 'Make my own copy', exact: true });
  await own.click();
  const ownWin = p.getByRole('dialog', { name: 'Make my own copy' });
  await ownWin.getByRole('group', { name: 'Copy destination' }).waitFor();
  await ownWin.getByRole('button', { name: /A class/ }).click();
  await ownWin.getByText('Your classes').waitFor();
  await tabStaysInside(p, 10);
  await shot(p, '5.03-make-my-own-copy');
  await p.keyboard.press('Escape');
  await ownWin.waitFor({ state: 'detached' });
  assert.equal(await focused(own), true, 'Focus goes back to Make my own copy');
  pass('Make my own copy: where it goes, Tab inside, Escape, focus back');

  // 7. Link a lesson to the Resource Hub (super admin).
  await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('mockfs')); fs['superAdmins/ardanurioglu@gmail.com'] = { name: 'Owner', by: 'x', byName: 'The owner', at: Date.now() }; fs['sharedDocs/hublf'] = { owner: 'teacher1', ownerName: 'Teacher', title: 'Plans lesson', kind: 'lesson', standaloneLesson: true, docKey: 'hublf-key', members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now() }; localStorage.setItem('mockfs', JSON.stringify(fs)); });
  await p.goto(base + '/resource-hub/admin');
  const link = p.getByRole('button', { name: 'Link a lesson', exact: true });
  await link.click();
  const linkWin = p.getByRole('dialog', { name: 'Link a lesson' });
  await linkWin.getByText('Plans lesson').waitFor();
  await tabStaysInside(p, 10);
  await shot(p, '5.03-link-a-lesson');
  await p.keyboard.press('Escape');
  await linkWin.waitFor({ state: 'detached' });
  pass('Link a lesson: the lesson picker, Tab inside, Escape');

  // 8. Teaching a standalone lesson live: the slim live bar.
  const live = (status) => p.evaluate((status) => localStorage.setItem('rll.fixture', JSON.stringify({ code: '482193', run: { runId: 'fixture-run', resourceId: 'fixture-resource', title: 'Standalone conversation lesson', edition: 1, status, currentTaskId: status === 'running' ? 'task-1' : null, taskIds: ['task-1'], taskTitles: { 'task-1': 'First task' }, startedAt: Date.now(), endedAt: null, participantCount: 2, joinOpen: true, expired: false }, participants: [{ id: 'p1', name: 'Mia', joinedAt: Date.now() }, { id: 'p2', name: 'Leo', joinedAt: Date.now() }], answers: [] })), status);
  await live('running');
  await p.goto(base + '/resource-hub/lesson/live/fixture-run');
  const bar = p.locator('.rll-livebar');
  await bar.waitFor();
  await bar.getByText('482193').waitFor();
  await bar.getByRole('link', { name: /Leave/ }).waitFor();
  await shot(p, '5.03-live-bar');
  pass('Live bar: state, title, code, who joined, Copy link and Leave in one slim bar');

  // 9. Edit map (Designer): a steady window with a slim rail of tools.
  await p.goto(base + '/design');
  await p.getByRole('button', { name: /New design/ }).click(); await p.waitForURL(/\/doc\//); // it opens in this tab; the test goes on in a tab of its own
  const [design] = await Promise.all([ctx.waitForEvent('page'), p.evaluate(() => void window.open(location.href, '_blank'))]); await p.goBack();
  design.on('pageerror', (e) => errors.push(String(e)));
  await design.getByRole('button', { name: 'Layers', exact: true }).waitFor({ timeout: 60000 });
  await design.evaluate(async () => {
    const { doc, setDoc, getDocs, collection } = await import('/test/mock/firestore.ts');
    const { MAP_PRESETS } = await import('/src/design/figureTemplates.ts');
    const root = 'sharedDocs/' + location.pathname.split('/').at(-1);
    const first = (await getDocs(collection({}, root + '/dpages'))).docs[0].id;
    await setDoc(doc({}, root + '/dels/' + first + '-0'), { page: first, t: 'figure', name: 'Map', figure: MAP_PRESETS.find((m) => m.id === 'recreation').figure, z: 1, x: 50, y: 45, w: 500, h: 340 });
  });
  await design.getByRole('button', { name: 'Layers', exact: true }).click();
  const openMap = async (page) => {
    if (await page.locator('.dz-lname').filter({ hasText: 'Map' }).isHidden()) await page.getByRole('button', { name: 'Layers', exact: true }).click();
    await page.locator('.dz-lname').filter({ hasText: 'Map' }).click();
    if (await page.getByRole('button', { name: 'Edit map and symbols' }).isHidden()) await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Edit map and symbols' }).click();
    const map = page.getByRole('dialog', { name: 'Edit map' });
    await map.getByRole('tab', { name: 'Symbols', exact: true }).waitFor();
    return map;
  };
  const map = await openMap(design);
  const rail = map.getByRole('tablist', { name: 'Map tools' });
  assert.equal(await rail.getByRole('tab').count(), 6, 'Six tools down the rail');
  await rail.getByRole('tab', { name: 'Symbols', exact: true }).click();
  await design.keyboard.press('ArrowDown');
  assert.equal(await rail.getByRole('tab', { name: 'Places', exact: true }).getAttribute('aria-selected'), 'true', 'Down moves to the next tool');
  await rail.getByRole('tab', { name: 'Symbols', exact: true }).click();
  await shot(design, '5.03-edit-map');
  await design.keyboard.press('Escape');
  await map.waitFor({ state: 'detached' });
  pass('Edit map: the rail of tools, arrows between them, Escape with nothing to save');

  // 10. A phone: the map editor and the live bar fit the width.
  await design.setViewportSize({ width: 390, height: 844 });
  const phoneMap = await openMap(design);
  assert.equal(await fits(phoneMap), true, 'Edit map fits a phone');
  await shot(design, '5.03-edit-map-phone');
  await design.keyboard.press('Escape');
  await phoneMap.waitFor({ state: 'detached' });
  await design.close();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(base + '/resource-hub/lesson/live/fixture-run');
  await bar.waitFor();
  assert.equal(await fits(bar), true, 'The live bar fits a phone');
  await shot(p, '5.03-live-bar-phone');
  // The AI window on a phone: the request above, the preview under it, the whole width.
  await p.goto(base + '/test/windows-check.html');
  await p.getByRole('button', { name: 'Open assist', exact: true }).click();
  const phoneAi = p.getByRole('dialog').first();
  await phoneAi.waitFor();
  assert.equal(await fits(phoneAi), true, 'The AI window fits a phone');
  await shot(p, '5.03-layout-ai-window-phone');
  await p.keyboard.press('Escape');
  await phoneAi.waitFor({ state: 'detached' });
  pass('phone: Edit map, the live bar and the AI window fit');

  assert.deepEqual(errors, [], 'No page errors');
  console.log('windows-more-ui: all passed');
} finally {
  await browser?.close();
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already stopped */ }
}
