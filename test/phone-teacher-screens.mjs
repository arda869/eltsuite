// A teacher's phone screens: the places along the bottom, teaching with one thumb, a class's page. Real touches.
// Journeys of test/smoke.mjs.
import assert from 'node:assert/strict';
import { device } from './phone-teacher.mjs';

const pic = (p, name) => (process.env.SMOKE_SHOT ? p.screenshot({ path: `${process.env.SMOKE_SHOT}-${name}.png` }) : null);
const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(150)) if (await f().catch(() => false)) return; assert.fail(what); };
const back = async (p) => { await p.evaluate(() => history.back()); await p.waitForTimeout(500); };
const at = (p) => new URL(p.url()).pathname;
/** Everything pressed at the top and the bottom has room for a finger, and the page is no wider than the screen. */
const roomy = async (p, what, where) => {
  const bad = await p.evaluate((q) => [...document.querySelectorAll(q)].flatMap((e) => { const r = e.getBoundingClientRect(); if (!r.width) return []; let w = r.width, h = r.height; for (const x of ['::before', '::after']) { const c = getComputedStyle(e, x); if (c.content !== 'none' && c.position === 'absolute') { w = Math.max(w, parseFloat(c.width) || 0); h = Math.max(h, parseFloat(c.height) || 0); } } return w < 43.5 || h < 43.5 ? [`${e.getAttribute('aria-label') || e.textContent.trim()} ${Math.round(w)}×${Math.round(h)}`] : []; }), where);
  assert.deepEqual(bad, [], `${what}: too small for a finger`);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${what}: wider than the screen`);
};
const put = (p, docs) => p.evaluate((docs) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(docs)) fs[k] = { ...fs[k], ...v }; localStorage.mockfs = JSON.stringify(fs); }, docs);
const today = (h, m = 0) => new Date().setHours(h, m, 0, 0);

async function places(s, BASE, axe) {
  const { demo: d } = s, C = `classes/${d.classId}`;
  await put(s.p, { [`${C}/items/${d.itemId}`]: { schedule: { at: today(23, 58) } }, [`${C}/items/second`]: { type: 'lesson', title: 'A second lesson', topicId: null, order: 90, hidden: false, mode: 'online', schedule: { at: today(23, 59) } } });
  const said = { by: 'mia', name: 'Mia Chan', role: 'learner', at: Date.now() - 6e4, text: 'Is the lesson at six?' };
  await put(s.p, { 'chats/touch': { kind: 'dm', title: '', members: ['teacher1', 'mia'], names: { teacher1: 'Arda', mia: 'Mia Chan' }, roles: { teacher1: 'teacher', mia: 'learner' }, createdBy: 'teacher1', classId: null, at: said.at, lastAt: said.at, last: { id: 'm1', ...said }, seen: { teacher1: said.at - 9e5 }, read: {}, got: {}, hidden: {} } });
  const f = await device(s, 390, 844), bar = f.getByRole('navigation', { name: 'Main', exact: true }), place = (name) => bar.getByText(name, { exact: true });
  const on = (name) => until(f, `${name} isn’t the one chosen`, async () => (await bar.locator('.on').allInnerTexts()).join() === name);
  await f.goto(`${BASE}/`); await bar.waitFor(); await f.locator('.hm-later a').waitFor();
  assert.deepEqual((await bar.locator('.pho-word').allInnerTexts()), ['Home', 'Classes', 'Calendar', 'People', 'Apps']); await on('Home');
  assert.equal(await f.locator('.suite-topbar').getByRole('button', { name: /All apps/ }).count() + await f.locator('.suite-topbar').getByRole('link', { name: /^Messages/ }).count(), 0, 'they are along the bottom, once');
  await roomy(f, 'Home', '.suite-topbar button, .suite-topbar a, .pho-bar > *, .pho-main, .hm-acts .btn, .hm-later a'); await pic(f, 'home'); await axe(f, 'Home on a teacher’s phone');
  await bar.getByRole('link', { name: 'People, 1 new', exact: true }).waitFor();
  // Make is only its icon while the page goes down, and the end of the page is clear of it.
  const make = f.getByRole('button', { name: 'Make', exact: true }), page = f.locator('.page-frame'), word = make.locator('span');
  assert.ok(await word.isVisible()); await page.evaluate((e) => { e.scrollTop = 1e6; }); await until(f, 'Make keeps its word', async () => !(await word.isVisible()));
  const under = await page.evaluate((e) => { const last = [...e.children].filter((x) => x.getBoundingClientRect().height).at(-1).getBoundingClientRect().bottom, b = document.querySelector('.pho-main').getBoundingClientRect().top; return [last, b]; }); assert.ok(under[0] <= under[1] + 1, `the end of Home is under Make: ${under}`);
  await page.evaluate((e) => { e.scrollTop = 0; }); await until(f, 'Make stays small', () => word.isVisible());
  await make.tap(); await f.getByRole('menuitem', { name: 'Flashcards', exact: true }).waitFor(); await back(f); assert.equal(at(f), '/');
  // A later lesson is a row of its own.
  await f.locator('.hm-later a').first().tap(); await until(f, 'the later lesson doesn’t open', async () => /\/lesson\//.test(at(f))); assert.equal(await bar.count(), 0, 'a lesson has the whole screen'); await back(f);
  for (const [name, path] of [['Classes', '/classes'], ['Calendar', '/timetable'], ['People', '/people'], ['Home', '/']]) { await place(name).tap(); await until(f, `${name} doesn’t open`, async () => at(f) === path); await on(name); }
  // Every other app is in a sheet: pulled down, or Back, it closes.
  await place('Apps').tap(); const sheet = f.getByRole('dialog', { name: 'Apps', exact: true }); await sheet.waitFor(); await pic(f, 'apps'); await axe(f, 'Apps on a teacher’s phone');
  assert.equal(await sheet.getByRole('link', { name: 'Calendar', exact: true }).count(), 0); await back(f); assert.equal(await sheet.count(), 0);
  await place('Apps').tap(); await sheet.getByRole('link', { name: 'My Files', exact: true }).tap(); await until(f, 'My Files doesn’t open', async () => at(f) === '/my-files'); await on('Apps'); assert.equal(await sheet.count(), 0);
  // An open chat has the whole screen.
  await place('People').tap(); await f.locator('.pp-row').first().tap(); await f.locator('.chat-compose').waitFor(); assert.equal(await bar.count(), 0); await back(f); await bar.waitFor();
  // The calendar: its dates on one line, on the smallest phone too.
  await place('Calendar').tap(); await f.locator('.ttb-title').waitFor(); await pic(f, 'calendar'); await axe(f, 'Calendar on a teacher’s phone');
  for (const [w, h] of [[390, 844], [360, 640]]) {
    await f.setViewportSize({ width: w, height: h }); await f.waitForTimeout(300); await roomy(f, `Calendar at ${w}`, '.ttb-bar button, .pho-bar > *, .pho-main');
    const t = await f.locator('.ttb-title').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(), box = e.closest('.ttb-bar').getBoundingClientRect(); return [b.height < 30, b.right <= box.right]; }); assert.deepEqual(t, [true, true], `the dates at ${w}`);
  }
  await f.getByRole('button', { name: 'Add', exact: true }).tap(); await f.getByRole('dialog').first().waitFor(); await back(f);
  // On its side: the bar is lower, and everything still has room.
  await f.setViewportSize({ width: 844, height: 390 }); await f.goto(`${BASE}/`); await bar.waitFor(); await f.locator('.hm-acts').waitFor(); await roomy(f, 'Home on its side', '.suite-topbar button, .suite-topbar a, .pho-bar > *'); await pic(f, 'home-sideways');
  await f.context().close();
  // A computer has none of it.
  await s.p.goto(`${BASE}/`); await s.p.locator('.hm-make').waitFor(); assert.equal(await s.p.locator('.pho-bar, .pho-main').count(), 0); await s.p.getByRole('button', { name: 'All apps', exact: true }).waitFor();
}

export const phoneTeacherScreenJourneys = {
  'A teacher’s phone: Home, Classes, Calendar, People and Apps along the bottom, and Make above them': places,
};
