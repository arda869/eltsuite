// A teacher's lesson on a phone: what the editor does on a computer, with a finger. Journeys of test/smoke.mjs, with real touches.
import assert from 'node:assert/strict';
import { phone, pic, until, wide } from './phone-files.mjs';

const docAt = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k], path);
/** A class lesson, open on a phone. */
async function lesson(s, BASE, w = 390, h = 844) {
  const { demo: { classId, itemId } } = s, d = await phone(s, w, h), more = d.locator('.menu-anchor [aria-haspopup=menu]').first();
  await d.goto(`${BASE}/class/${classId}/lesson/${itemId}`); await d.locator('.task-more button').waitFor({ timeout: 60000 }); await d.locator('.wait-cover').waitFor({ state: 'detached' });
  return { d, at: `classes/${classId}/items/${itemId}`, C: `classes/${classId}`, act: async (name) => { await more.tap(); await d.getByRole('menuitem', { name, exact: typeof name === 'string' }).tap(); } };
}

// Its name, its groups and its notebook, and Back closes what is open.
async function about(s, BASE) {
  const { d, at, C, act } = await lesson(s, BASE), here = d.url();
  await act('Rename lesson'); const name = d.getByRole('dialog', { name: 'Name the lesson' }); await name.getByRole('textbox').fill('Places we know'); await name.getByRole('button', { name: 'Save' }).tap();
  await until(d, 'the lesson has its old name', async () => (await docAt(d, at)).title === 'Places we know'); await d.locator('.suite-topbar').getByText('Places we know').waitFor();
  await act('Notebook'); await d.locator('.task-frame .task-title').first().waitFor({ state: 'hidden' }); await d.waitForTimeout(400); await d.goBack(); await d.locator('.task-frame .task-title').first().waitFor(); assert.equal(d.url(), here, 'Back left the lesson with the notebook open');
  await act('Groups'); await d.getByText('I’ll choose the groups').tap(); await d.getByRole('button', { name: 'Make the groups' }).tap();
  const group = d.locator('.gd-group').first(), who = d.locator('.gd-loose .gd-chip').first(), said = (await who.innerText()).trim();
  await d.getByText('Tap a learner, then tap a group.').waitFor(); assert.ok((await who.boundingBox()).height >= 44, 'a learner is smaller than a finger'); await who.tap(); await d.getByText(`Now tap the group for ${said}.`).waitFor(); await group.tap();
  await group.getByRole('button', { name: said }).waitFor(); await wide(d, 'the groups'); await pic(d, 'lesson-groups');
  await until(d, 'the group isn’t saved', async () => Object.entries(JSON.parse(await d.evaluate(() => localStorage.mockfs))).some(([k, v]) => k.startsWith(C) && v?.groups?.[0]?.members?.length === 1));
  await d.goBack(); await d.locator('.gd-group').first().waitFor({ state: 'detached' }); assert.equal(d.url(), here); await d.context().close();
}

// An empty lesson offers the ways to begin. Tasks come from another lesson one list at a time, and Back goes through them.
async function empty(s, BASE) {
  await s.p.evaluate(async () => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'aiPilot', 'teacher1'), { enabled: true }); });
  const id = await s.p.evaluate(async () => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Arda' }, 'lesson', 'An empty one', '', { standaloneLesson: true })), d = await phone(s, 360, 740);
  await d.goto(`${BASE}/doc/${id}`); await d.getByRole('button', { name: 'Take a picture of a page' }).waitFor({ timeout: 60000 }); await d.getByRole('button', { name: 'Make a task with AI' }).waitFor(); await wide(d, 'an empty lesson');
  await d.getByRole('button', { name: 'From another lesson' }).tap(); const box = d.getByRole('dialog', { name: 'From another lesson' });
  await box.getByRole('button', { name: /^Demo class/ }).tap(); await box.getByRole('button', { name: /^Present perfect/ }).tap(); await box.getByText('Complete the email').waitFor();
  await d.goBack(); await box.getByRole('button', { name: /^Present perfect/ }).tap(); await box.getByText('Complete the email').tap(); await pic(d, 'lesson-from-another'); await box.getByRole('button', { name: /^Copy/ }).tap();
  await until(d, 'the task didn’t come', async () => (await d.locator('.task-frame .task-title').first().innerText().catch(() => '')) === 'Complete the email', 30000); await d.context().close();
}

// On an upright tablet the list of tasks is a list, one under the other.
async function tablet(s, BASE) {
  const { demo: { classId, itemId } } = s, { p } = s; await p.setViewportSize({ width: 820, height: 1180 }); await p.goto(`${BASE}/class/${classId}/lesson/${itemId}`);
  await p.locator('.panel-toggles button').first().click(); const rows = p.locator('.task-list .task-row'); await rows.nth(1).waitFor(); await p.waitForTimeout(400);
  const at = await rows.evaluateAll((all) => all.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; }));
  for (let i = 1; i < at.length; i++) assert.ok(at[i][0] === at[0][0] && at[i][1] > at[i - 1][1] && at[i][2] > 200, `the tasks aren’t under each other: ${JSON.stringify(at)}`);
}

export const phoneLessonEditorJourneys = {
  'A lesson on a teacher’s phone: rename it, put learners in groups by tapping, and Back closes the notebook': about,
  'A lesson on a teacher’s phone: an empty one offers ways to begin, and tasks come from another lesson': empty,
  'A lesson on an upright tablet: its tasks are under each other': tablet,
};
