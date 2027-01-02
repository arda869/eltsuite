// A class's Recently deleted: a lesson goes out of everybody's sight, and comes back with the learners' answers. Journeys
// of test/smoke.mjs; the server's side is test/lesson-bin.mjs.
import assert from 'node:assert/strict';

const kept = (p, start) => p.evaluate((start) => Object.fromEntries(Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(start))), start);
const until = async (p, what, fn) => { for (let k = 0; k < 60; k++) { if (await fn()) return; await p.waitForTimeout(250); } throw Error('Never so: ' + what); };
const pic = async (p, name) => { if (process.env.PICS) { await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.PICS}/${name}.png` }); } };

async function deleteAndBack(s, BASE) {
  const { p, ctx, demo: d } = s, c = `classes/${d.classId}`, item = `${c}/items/${d.itemId}`, row = p.locator('#item-' + d.itemId);
  await p.setViewportSize({ width: 1300, height: 900 });
  const M = await ctx.newPage(); await M.goto(`${BASE}/dev.html?as=Mia`); await M.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  await M.goto(`${BASE}/learn/${d.itemId}`); await M.locator('.task-frame').first().waitFor({ timeout: 60000 });
  await M.evaluate((d) => { const fs = JSON.parse(localStorage.mockfs), uid = sessionStorage.mockuid; fs[`classes/${d.classId}/answers/${d.taskId}_${uid}`] = { itemId: d.itemId, taskId: d.taskId, learnerUid: uid, learnerId: fs['users/' + uid].learnerId, responses: { q1: 'been' }, checked: false }; localStorage.mockfs = JSON.stringify(fs); }, { ...d, taskId: Object.keys(await kept(p, `${item}/tasks/`))[0].split('/')[5] });
  const mine = async () => Object.keys(await kept(p, `${c}/answers/`)).length, had = await kept(p, item), answers = await mine();
  await p.goto(`${BASE}/class/${d.classId}`); await row.waitFor({ timeout: 60000 });
  const del = async () => { await row.getByRole('button', { name: /^More/ }).first().click(); await p.getByRole('menuitem', { name: 'Delete', exact: true }).click(); };
  await del(); const sure = p.getByRole('dialog'); await sure.getByText('After that, we delete the lesson for good.', { exact: false }).waitFor(); await pic(p, 'a1-confirm');
  await sure.getByRole('button', { name: 'Delete lesson' }).click(); await row.waitFor({ state: 'detached' });
  // The learner who had the lesson open, and the answers.
  await M.getByText('You can’t open this lesson now').waitFor();
  const away = () => until(p, 'the answers are put away', async () => (await mine()) < answers && (await kept(p, `${c}/deletedItems/${d.itemId}`))[`${c}/deletedItems/${d.itemId}`]?.ready);
  await away();
  await pic(p, 'a2-undo');
  await p.locator('.undo-toast', { hasText: 'is deleted.' }).getByRole('button', { name: 'Undo' }).click(); await row.waitFor();
  assert.equal(await mine(), answers); assert.deepEqual(await kept(p, item), had);
  // Again, from the lesson itself; back from Recently deleted.
  await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click({ timeout: 60000 });
  // What is there as it goes: a lesson’s words for Search are kept once it has been open for a few seconds.
  await p.getByRole('menuitem', { name: 'Delete', exact: true }).click(); await sure.waitFor(); const parts = Object.keys(await kept(p, item)).sort(); await sure.getByRole('button', { name: 'Delete lesson' }).click(); await p.waitForURL(new RegExp(`/class/${d.classId}$`)); await p.locator('.undo-toast', { hasText: 'is deleted.' }).getByRole('button', { name: 'Close' }).click();
  await p.locator('.cw-tabs').waitFor(); assert.equal(await row.count(), 0);
  await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: 'Recently deleted' }).click();
  const bin = p.getByRole('dialog', { name: 'Recently deleted' }), line = bin.getByRole('listitem').filter({ hasText: 'Present perfect: experiences' });
  await line.getByText('Lesson · Deleted for good in 30 days').waitFor(); await pic(p, 'a3-recently-deleted');
  await line.getByRole('button', { name: /^Restore/ }).click(); await line.waitFor({ state: 'detached' }); await bin.getByText(/^Nothing here/).waitFor();
  assert.equal(await mine(), answers); assert.deepEqual(Object.keys(await kept(p, item)).sort(), parts);
  await bin.getByRole('button', { name: 'Close' }).click(); await row.waitFor(); await M.reload(); await M.locator('.task-frame').first().waitFor({ timeout: 60000 });
  // For good.
  await del(); await sure.getByRole('button', { name: 'Delete lesson' }).click(); await row.waitFor({ state: 'detached' });
  await away(); // the stand-in for the server stops when the page is opened again
  await p.setViewportSize({ width: 390, height: 844 }); await p.reload(); await p.locator('.cw-bar-more button').click(); await p.getByRole('menuitem', { name: 'Recently deleted' }).click(); await line.waitFor(); await pic(p, 'a4-phone');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await line.getByRole('button', { name: /for good$/ }).click(); await p.getByText('Your learners’ answers and marks go too. You can’t undo this.', { exact: false }).waitFor(); await p.getByRole('dialog').last().getByRole('button', { name: 'Delete for good', exact: true }).click();
  await bin.getByText(/^Nothing here/).waitFor(); assert.deepEqual(await kept(p, `${c}/deletedItems/`), {}); assert.deepEqual(await kept(p, item), {});
  if (s.errors.length) throw Error(s.errors.join('; '));
}

export const deletedLessonJourneys = {
  'A deleted lesson can be undone, restored with its answers for 30 days, or deleted for good': deleteAndBack,
};
