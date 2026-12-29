// Getting a lesson ready and teaching it: Check this lesson, find and replace in a lesson, its minutes, the timer’s last
// minute and its “+1 minute”, and a note to yourself. Journeys of test/smoke.mjs. READY_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';

const SHOTS = process.env.READY_SHOTS;
export const until = async (p, what, f, ms = 20000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const t = (text) => ({ type: 'text', text }), para = (...content) => ({ type: 'paragraph', content }), docOf = (...content) => ({ type: 'doc', content });
/** The seeded lesson with these tasks in it: [{ id, title, instructions, content, key, ... }]. */
async function lesson(s, tasks, { item = {}, more = {} } = {}) {
  const { p, demo: d } = s, at = `classes/${d.classId}/items/${d.itemId}`;
  await p.evaluate(({ at, tasks, item, more }) => {
    const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.startsWith(at + '/tasks/') || k.startsWith(at + '/private/')) delete fs[k];
    tasks.forEach(({ id, key, ...task }, order) => { fs[`${at}/tasks/${id}`] = { kind: 'task', instructions: '', order, hidden: false, locked: false, ...task }; if (key) fs[`${at}/tasks/${id}/private/key`] = key; });
    Object.assign(fs[at], item); Object.assign(fs, more);
    localStorage.mockfs = JSON.stringify(fs);
  }, { at, tasks, item, more });
  return at;
}
const store = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
/** The same browser again, in sharp pictures and with its own size. */
async function view(s, BASE, address, { width = 1300, height = 900, dark = false, as = 'teacher', phone = false } = {}) {
  const kept = await s.p.evaluate(() => [{ ...localStorage }, { ...sessionStorage }]);
  if (dark) kept[0].theme = 'dark';
  const ctx = await s.ctx.browser().newContext({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 2 : 1, colorScheme: dark ? 'dark' : 'light', hasTouch: phone, isMobile: phone });
  await ctx.addInitScript(([l, x]) => { if (!sessionStorage.copied) { for (const k in l) localStorage.setItem(k, l[k]); for (const k in x) sessionStorage.setItem(k, x[k]); sessionStorage.copied = '1'; } }, kept);
  const p = await ctx.newPage(); p.on('pageerror', (e) => s.errors.push(`Crash: ${e.message}`)); p.setDefaultTimeout(30000);
  if (as !== 'teacher') { await p.goto(`${BASE}/dev.html?as=${as}`); await p.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 90000 }); }
  await p.goto(BASE + address);
  await p.locator('.task-frame:visible, .ll:visible, main:visible').first().waitFor({ timeout: 180000 }); await p.getByText('Opening…').waitFor({ state: 'detached', timeout: 180000 });
  return { p, ctx };
}
const pic = async (p, name) => { if (SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${name}.png` }); } };
const tools = async (p, row) => { await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Tools', exact: true }).click(); await p.getByRole('menu', { name: 'Tools', exact: true }).getByRole('menuitem', { name: row, exact: true }).click(); };
const urlOf = (s) => `/class/${s.demo.classId}/lesson/${s.demo.itemId}`;


async function checks(s, BASE) {
  const at = await lesson(s, [
    { id: 'one', title: 'Your travels', instructions: 'Complete the sentences.', content: docOf(para(t('She '), { type: 'gap', attrs: { id: 'g1', answers: [] } }, t(' been to Japan.')), para(t('They '), { type: 'gap', attrs: { id: 'g2', answers: [] } }, t(' never met.'))), key: { g1: { kind: 'gap', answers: ['has'] }, g2: { kind: 'gap', answers: [] } } },
    { id: 'two', title: 'Listen', instructions: 'Listen and take notes.', content: docOf({ type: 'media', attrs: { media: 'gone', kind: 'audio', title: 'At the airport' } }, para(t('Write what you hear.'))) },
    { id: 'three', title: 'Talk about it', content: docOf({ type: 'paragraph' }) },
  ]);
  const { p, ctx } = await view(s, BASE, urlOf(s));
  await p.locator('.task-frame .ProseMirror').first().waitFor();
  await tools(p, 'Check this lesson…');
  const box = p.locator('.task-side .lesson-check'), rows = box.locator('.document-check-item');
  await until(p, 'the three faults', async () => (await rows.count()) === 3 || (await rows.allInnerTexts()));
  assert.deepEqual((await rows.locator('strong').allTextContents()), ['A gap has no answer', 'A sound won’t open', 'This task is empty']);
  assert.equal(await rows.first().locator('q').textContent(), 'They ___ never met.');
  // Going to one selects it, with its settings under the list. Put right, it goes from the list.
  await p.locator('.task-row').nth(2).locator('.task-pick').click(); await p.locator('.task-title').filter({ visible: true }).first().waitFor();
  await rows.first().getByRole('button', { name: 'Go to' }).click();
  await until(p, 'the gap is selected', async () => p.evaluate(() => document.activeElement?.matches('.gap-in') && document.activeElement.value === ''));
  assert.equal(await p.locator('.task-frame input.task-title').inputValue(), 'Your travels');
  await pic(p, '1-check-this-lesson');
  await p.keyboard.type('have'); await p.keyboard.press('Tab');
  await until(p, 'a gap with its answer is off the list', async () => (await rows.count()) === 2);
  // Dismissed for this lesson only, and still dismissed after opening the lesson again.
  await rows.filter({ hasText: 'A sound won’t open' }).getByRole('button', { name: 'Dismiss' }).click();
  await until(p, 'dismissed', async () => (await rows.count()) === 1);
  assert.equal((await store(p))[at + '/private/check'].dismissed.length, 1);
  await rows.first().getByRole('button', { name: 'Go to' }).click();
  await until(p, 'the empty task is open', async () => (await p.locator('.task-frame input.task-title').inputValue()) === 'Talk about it');
  await p.locator('.task-frame .frame-body .ProseMirror').click(); await p.keyboard.type('Tell your partner about a trip.');
  await box.getByText('Nothing to fix.').waitFor(); assert.match(await box.innerText(), /1 dismissed/);
  await p.keyboard.press('Control+s').catch(() => {});
  await box.getByRole('button', { name: 'Close the lesson check' }).click(); await box.waitFor({ state: 'detached' });
  // From the keyboard, by name, in Search.
  await p.locator('.task-frame input.task-title').click(); await p.keyboard.press('Control+k');
  await p.getByRole('dialog', { name: 'Search ELT Suite' }).getByRole('combobox').fill('check this');
  const hit = p.getByRole('option', { name: /Check this lesson/ }); await hit.waitFor(); await p.keyboard.press('Enter');
  await box.getByText('Nothing to fix.').waitFor();
  await box.getByRole('button', { name: 'Show it again' }).click(); await until(p, 'brought back', async () => (await rows.count()) === 1);
  await ctx.close();
  // Narrow, where there is no pane: a window that stays on the screen.
  const small = await view(s, BASE, urlOf(s), { width: 800, height: 900, dark: true });
  await small.p.locator('.task-frame .ProseMirror').first().waitFor(); await tools(small.p, 'Check this lesson…');
  const win = small.p.locator('.lesson-check'); await win.locator('.document-check-item').first().waitFor(); const b = await win.boundingBox();
  assert.ok(b.x >= 0 && b.x + b.width <= 800 && b.y >= 0 && b.y + b.height <= 900, JSON.stringify(b));
  await pic(small.p, '1-check-narrow-dark');
  await small.ctx.close();
}

const edit = async (p, row) => { await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'Edit', exact: true }).click(); await p.getByRole('menu', { name: 'Edit', exact: true }).getByRole('menuitem', { name: row }).click(); };
export const readyJourneys = {
  'Check this lesson: what isn’t ready is listed in the pane, opens where it is, goes as it is put right, and can be dismissed': checks,
};
