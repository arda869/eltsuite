// A cover teacher on screen: the class's teacher adds one, what the cover teacher sees on Home, in Classes and in the class, what
// an admin sees and can change, and the end while a page is open. Journeys of test/smoke.mjs, over the real service
// (functions/learning/covers.js). Who may do what, and when, is checked against the rules in test/cover-teacher.mjs.
// SMOKE_SHOT=<folder/> keeps pictures.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const until = async (p, what, f, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(200)) if (await f().catch(() => false)) return; assert.fail(what); };
const store = (p) => p.evaluate(() => JSON.parse(localStorage.mockfs));
const DAY = 864e5, day = (n) => { const d = new Date(Date.now() + n * DAY); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const words = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const WIDE = { width: 1440, height: 900 }, PHONE = { width: 390, height: 844 };
const pic = async (p, name) => {
  if (!process.env.SMOKE_SHOT) return;
  // Twice as sharp through the picture alone: the page keeps its size, or what closes when a window changes width (an open list) would close.
  const { width, height } = p.viewportSize(), cdp = await p.context().newCDPSession(p), sharp = width >= 500 && await p.evaluate(() => devicePixelRatio) < 2 ? 2 : 1;
  await p.waitForTimeout(700); const [was, x, y] = await p.evaluate(() => [innerWidth, scrollX, scrollY]);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', ...(sharp > 1 ? { clip: { x, y, width, height, scale: sharp } } : {}) }); writeFileSync(`${process.env.SMOKE_SHOT}${name}.png`, Buffer.from(data, 'base64'));
  assert.deepEqual([was, await p.evaluate(() => innerWidth)], [width, width], `${name}: taking a picture changed the page`);
  await cdp.detach();
};
const fits = async (p, what) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${what}: the page is wider than the screen`);

/** Harbour School with its six teachers; the person signed in teaches the demo class and is an admin. */
async function school(p, BASE) {
  await p.goto(`${BASE}/dev.html?seed&colleagues&as=teacher`); await p.waitForFunction(() => window.__mockDone && !!localStorage.getItem('mockcolleagues'), null, { timeout: 60000 });
  const d = await p.evaluate(() => {
    const fs = JSON.parse(localStorage.mockfs), d = JSON.parse(localStorage.mockdemo), C = `classes/${d.classId}`, users = JSON.parse(localStorage.mockauth);
    fs['orgs/o1'].adminEmails.push('teacher@example.com'); fs[C].cover = 'preset:waves'; fs[C].name = 'B1 Afternoon'; for (const [k, v] of Object.entries(fs)) if (k.startsWith(C) && v.title === 'Pack test') v.title = 'Stories from a trip';
    const like = Object.entries(fs).find(([k]) => k.startsWith(C + '/items/') && k.split('/').length === 4)[1];
    [['A walk by the sea', 9], ['Food we like', 6], ['My street', 2]].forEach(([title, ago], n) => { fs[`${C}/items/old${n}`] = { ...like, title, type: 'lesson', hidden: false, order: 100 + n, schedule: { at: Date.now() - ago * 864e5 } }; });
    users['t-sophie'] = { uid: 't-sophie', email: 'sophie@harbour.example', displayName: 'Sophie Laurent', password: 'x' };
    localStorage.mockauth = JSON.stringify(users); localStorage.mockfs = JSON.stringify(fs);
    return { ...d, C, name: fs[C].name };
  });
  return d;
}
const asSophie = async (ctx) => { const p = await ctx.newPage(); await p.addInitScript(() => sessionStorage.setItem('mockuid', 't-sophie')); return p; };
const onPhone = async (p, uid) => {
  const ctx = await p.context().browser().newContext({ viewport: PHONE, deviceScaleFactor: 3, hasTouch: true, isMobile: true, storageState: await p.context().storageState() }), h = await ctx.newPage();
  await h.addInitScript((uid) => sessionStorage.setItem('mockuid', uid), uid); return h;
};
const pick = async (p, win, label, name) => { await win.getByRole('button', { name: label }).or(win.getByRole('combobox', { name: label })).first().click(); await p.getByRole('option', { name }).first().click(); };
const date = async (win, label, d) => { const f = win.getByRole('textbox', { name: label }).or(win.getByRole('combobox', { name: label })).first(); await f.fill(`${words(d)} ${d.slice(0, 4)}`); await f.press('Tab'); };
const cover = async (p, C) => (await store(p))[C].coverTeachers?.['t-sophie'];

async function adding(s, BASE, axe) {
  const { p } = s; await p.setViewportSize(WIDE); const d = await school(p, BASE), last = day(5);
  await p.goto(`${BASE}/class/${d.classId}`); await p.getByRole('button', { name: 'Class actions' }).click(); await p.getByRole('menuitem', { name: 'Class settings' }).click();
  const set = p.getByRole('dialog', { name: /settings/i }).first(); await set.getByRole('button', { name: /^People/ }).or(set.getByRole('tab', { name: /^People/ })).first().click();
  const add = set.getByRole('button', { name: 'Add a cover teacher' }); await add.scrollIntoViewIfNeeded(); await pic(p, 'settings-1-before'); await add.click();
  const win = p.getByRole('dialog', { name: 'Add a cover teacher' }); await win.waitFor();
  const save = win.getByRole('button', { name: 'Add', exact: true }); assert.ok(await save.isDisabled(), 'nothing is chosen yet');
  // Those who teach the class already are listed, and the list says why they can't be chosen: its teacher and Tomás, a co-teacher.
  await win.getByRole('button', { name: 'Teacher' }).or(win.getByRole('combobox', { name: 'Teacher' })).first().click();
  const names = await p.getByRole('option').allInnerTexts(); assert.ok(names.some((n) => n.includes('Sophie') && !/Already/.test(n)) && ['Arda', 'Tomás'].every((w) => names.some((n) => n.includes(w) && n.includes('Already teaches this class'))), names.join(', '));
  const no = p.getByRole('option', { name: /Tomás/ }); assert.equal(await no.getAttribute('aria-disabled'), 'true'); await no.scrollIntoViewIfNeeded(); await pic(p, 'settings-1b-who'); await no.click({ force: true }); assert.ok(await no.isVisible(), 'a teacher of the class can be chosen');
  await p.getByRole('option', { name: /Sophie/ }).first().click();
  await date(win, 'Last day', last); await win.getByRole('textbox', { name: /What should they know/ }).fill('We’re on Unit 4. Mia needs large print.');
  await axe(p, 'Add a cover teacher'); await pic(p, 'settings-2-window');
  // No answer from the server: it says so and keeps what was written.
  await p.evaluate(() => sessionStorage.setItem('mockCoverDown', '1')); await save.click(); await win.getByRole('alert').filter({ hasText: 'We couldn’t add the cover teacher' }).waitFor();
  assert.match(await win.getByRole('textbox', { name: /What should they know/ }).inputValue(), /Unit 4/); await p.evaluate(() => sessionStorage.removeItem('mockCoverDown'));
  const other = s.errors.filter((e) => !/internal/.test(e)); assert.deepEqual(other, []); s.errors.length = 0; // the refusal asked for just now, and nothing else
  await save.click(); await win.waitFor({ state: 'detached' });
  const x = await cover(p, d.C); assert.equal(x.first, day(0)); assert.equal(x.last, last); assert.ok(x.from <= Date.now() && x.until > Date.now());
  assert.equal((await store(p))[d.C].cover, 'preset:waves', 'the class keeps its picture');
  await set.getByText('Cover teacher, ').waitFor(); await add.scrollIntoViewIfNeeded(); await pic(p, 'settings-3-added');

  // Sophie: told in her chats, and the class is on Home, in Classes and open to teach.
  const S = await asSophie(p.context()); await S.setViewportSize(WIDE);
  await S.goto(`${BASE}/people`); await S.getByText(`You’re the cover teacher of ${d.name}`).waitFor(); await pic(S, 'cover-1-told');
  const says = `Cover until ${words(last)}`;
  await S.goto(`${BASE}/`); await S.locator('.hm-cards li').filter({ hasText: d.name }).getByText(says).waitFor(); const home = S.getByRole('region', { name: 'Classes you cover' }); await home.getByText('Mia needs large print.').waitFor(); assert.match(await home.innerText(), new RegExp(`You’re covering ${d.name} for .+ until ${words(last)}`)); await axe(S, 'Home of a cover teacher'); await pic(S, 'cover-2-home');
  await S.goto(`${BASE}/classes`); await S.locator('.ch-card').filter({ hasText: d.name }).getByText(says).waitFor(); await pic(S, 'cover-3-classes');
  await S.goto(`${BASE}/class/${d.classId}`); const card = S.getByRole('region', { name: 'Your cover' }); await card.getByText('Mia needs large print.').waitFor();
  assert.match(await card.innerText(), new RegExp(says));
  const old = S.getByRole('region', { name: /Lessons before that|Last lessons/ }); assert.match(await old.innerText(), /My street[^]*Food we like[^]*A walk by the sea/);
  await S.getByRole('link', { name: 'Open the lesson' }).waitFor(); await axe(S, 'The class of a cover teacher'); await pic(S, 'cover-4-class');
  // What they can't do isn't offered.
  await S.getByRole('button', { name: 'Class actions' }).click(); const menu = S.getByRole('menu').last(); await menu.getByRole('menuitem', { name: 'Send an announcement' }).waitFor();
  for (const no of ['Class settings', 'Archive class', 'Delete class']) assert.equal(await menu.getByRole('menuitem', { name: no }).count(), 0, no); await S.keyboard.press('Escape');
  await S.locator('.cw-row').first().click({ button: 'right' }); await S.getByRole('menuitem', { name: 'Print…' }).or(S.getByRole('menuitem', { name: 'Hide from learners' })).first().waitFor();
  for (const no of ['Delete', 'Share…']) assert.equal(await S.getByRole('menuitem', { name: no, exact: true }).count(), 0, no); await S.keyboard.press('Escape');
  await S.locator('.cw-tabs').getByRole('button', { name: /^Learners/ }).click(); await S.locator('.lr-row').first().waitFor();
  assert.equal(await S.getByRole('button', { name: /PIN|Add learners/ }).count(), 0, 'no PINs and nobody to add'); await pic(S, 'cover-5-learners');

  // Its teacher ends it while Sophie has the class open: her page closes and says why.
  await S.locator('.cw-tabs').getByRole('button', { name: 'Lessons' }).click();
  await set.getByRole('button', { name: 'End Sophie Laurent’s cover' }).click(); const sure = p.getByRole('dialog', { name: /End Sophie/ }).or(p.getByRole('alertdialog')).last();
  assert.match(await sure.innerText(), /won’t be able to open the class or its chats/); await pic(p, 'settings-4-end'); await sure.getByRole('button', { name: 'End the cover' }).click();
  await until(p, 'the cover has not ended', async () => !(await cover(p, d.C)));
  await S.getByText(`Your days as cover teacher of ${d.name} have ended.`).first().waitFor(); assert.equal(new URL(S.url()).pathname, '/classes'); await pic(S, 'cover-6-ended');
}

async function theClock(s, BASE) {
  const { p } = s; await p.setViewportSize(WIDE); const d = await school(p, BASE), S = await asSophie(p.context()); await S.setViewportSize(WIDE);
  const during = (from, till) => p.evaluate(({ C, id, from, till }) => {
    const x = { name: 'Sophie Laurent', first: '2027-01-04', last: '2027-01-14', from, until: till }, fs = JSON.parse(localStorage.mockfs);
    fs[C].coverTeachers = { 't-sophie': x }; fs[`classCovers/${id}_t-sophie`] = { ...x, classId: id, className: fs[C].name, org: 'o1', uid: 't-sophie', zone: 'UTC', state: 'set', next: from }; localStorage.mockfs = JSON.stringify(fs);
  }, { C: d.C, id: d.classId, from, till });
  // Before the first day, Classes doesn't have it. When the days start it comes by itself, and at the last moment it goes.
  await during(Date.now() + 25000, Date.now() + 50000); await S.goto(`${BASE}/classes`); await S.locator('main').first().waitFor(); await S.waitForTimeout(1500);
  const card = S.locator('.ch-card').filter({ hasText: d.name }); assert.equal(await card.count(), 0, 'the class is there before the first day');
  await card.waitFor({ timeout: 40000 }); await card.getByRole('link', { name: d.name }).click(); await S.getByRole('region', { name: 'Your cover' }).waitFor();
  await S.getByText('have ended.').first().waitFor({ timeout: 45000 }); assert.equal(new URL(S.url()).pathname, '/classes'); assert.equal(await card.count(), 0);
  // A saved link to a lesson, afterwards: the class's page says that the days have ended, and nothing of the lesson is there. First
  // just after the last moment, with the class still on the device; then as the rules have it, which refuse the class.
  const item = await p.evaluate((C) => Object.keys(JSON.parse(localStorage.mockfs)).find((k) => k.startsWith(C + '/items/') && k.split('/').length === 4).split('/').pop(), d.C), link = `${BASE}/class/${d.classId}/lesson/${item}`;
  const told = async () => { await S.getByRole('heading', { name: 'Your days as cover teacher have ended' }).waitFor({ timeout: 45000 }); await S.getByText(`What you marked and wrote stays with ${d.name}.`, { exact: true }).waitFor(); assert.equal(await S.getByRole('button', { name: /Teach live/ }).count(), 0); };
  await p.evaluate(({ C, id }) => { const fs = JSON.parse(localStorage.mockfs); fs[C].coverTeachers = { 't-sophie': { name: 'Sophie Laurent', first: '2026-12-20', last: '2026-12-27', from: Date.now() - 9e8, until: Date.now() - 1e6 } }; delete fs[`classCovers/${id}_t-sophie`]; localStorage.mockfs = JSON.stringify(fs); }, { C: d.C, id: d.classId });
  await S.goto(link); await told(); await pic(S, 'cover-7-saved-link');
  await p.evaluate(({ C, id, name }) => { const fs = JSON.parse(localStorage.mockfs); fs[C].coverTeachers = {}; fs[`reportNews/cover_${id}_t-sophie_t-sophie`] = { to: 't-sophie', kind: 'cover', you: true, what: 'ended', className: name, classId: id, first: '2026-12-20', last: '2026-12-27', at: Date.now() }; localStorage.mockfs = JSON.stringify(fs); }, { C: d.C, id: d.classId, name: d.name });
  await S.evaluate((C) => sessionStorage.setItem('mockfs-faults', JSON.stringify(['listen', 'get'].map((op) => ({ op, path: C, count: 500, code: 'permission-denied' })))), d.C); await S.goto(link); await told();
  s.errors.length = 0; // the refusals asked for just now
}

async function admins(s, BASE, axe) {
  const { p } = s; await p.setViewportSize(WIDE); const d = await school(p, BASE), last = day(9);
  await p.goto(`${BASE}/org-admin?tab=classes`); await p.getByRole('button', { name: new RegExp(d.name) }).first().click(); await p.getByRole('region', { name: 'Cover' }).getByRole('button', { name: 'Add a cover teacher' }).click();
  const win = p.getByRole('dialog', { name: 'Add a cover teacher' }); await win.waitFor(); await pick(p, win, 'Teacher', /Sophie/); await date(win, 'Last day', last); await win.getByRole('button', { name: 'Add', exact: true }).click(); await win.waitFor({ state: 'detached' });
  await p.getByRole('region', { name: 'Cover' }).getByText('Sophie Laurent').waitFor(); await axe(p, 'A class with a cover teacher, for an admin'); await pic(p, 'admin-1-class');
  await p.goto(`${BASE}/org-admin?tab=classes`); await p.locator('.hq-chip', { hasText: `Cover: Sophie Laurent until ${words(last)}` }).waitFor(); await pic(p, 'admin-2-list');
  // Other days.
  await p.getByRole('button', { name: new RegExp(d.name) }).first().click(); await p.getByRole('button', { name: 'Change Sophie Laurent’s cover' }).click(); const edit = p.getByRole('dialog', { name: 'Change Sophie Laurent’s cover' }); await edit.waitFor();
  await until(p, 'the note did not load', () => edit.getByRole('textbox', { name: /What should they know/ }).isEnabled()); await date(edit, 'Last day', day(3)); await edit.getByRole('button', { name: 'Save' }).click(); await edit.waitFor({ state: 'detached' });
  assert.equal((await cover(p, d.C)).last, day(3));
  assert.deepEqual(Object.entries(await store(p)).filter(([k]) => k.startsWith('orgs/o1/log/')).map(([, v]) => v.what).filter((w) => /cover/.test(w)).sort(), ['Added a cover teacher', 'Changed a cover teacher’s days']);
}

async function phone(s, BASE, axe) {
  const { p } = s; await p.setViewportSize(WIDE); const d = await school(p, BASE), last = day(5), T = await onPhone(p, 'teacher1');
  await T.goto(`${BASE}/org-admin?tab=classes`); await T.getByText(d.name).first().click(); const add = T.getByRole('region', { name: 'Cover' }).getByRole('button', { name: 'Add a cover teacher' }); await add.scrollIntoViewIfNeeded(); await add.tap();
  const win = T.getByRole('dialog', { name: 'Add a cover teacher' }); await win.waitFor(); await pick(T, win, 'Teacher', /Sophie/); await date(win, 'Last day', last); await win.getByRole('textbox', { name: /What should they know/ }).fill('We’re on Unit 4.'); await fits(T, 'Add a cover teacher'); await axe(T, 'Add a cover teacher on a phone'); await pic(T, 'phone-1-window');
  await win.getByRole('button', { name: 'Add', exact: true }).tap(); await win.waitFor({ state: 'detached' });
  await T.goto(`${BASE}/org-admin?tab=classes`); await T.getByText(`Cover: Sophie Laurent until ${words(last)}`).first().waitFor(); await fits(T, 'Classes for an admin'); await pic(T, 'phone-2-admin');
  const S = await onPhone(T, 't-sophie'); await S.goto(`${BASE}/`); await S.getByText(`Cover until ${words(last)}`).first().waitFor(); await fits(S, 'Home'); await pic(S, 'phone-3-home');
  await S.goto(`${BASE}/classes`); await S.getByText(`Cover until ${words(last)}`).first().waitFor(); await pic(S, 'phone-4-classes');
  await S.goto(`${BASE}/class/${d.classId}`); await S.getByRole('region', { name: 'Your cover' }).getByText('We’re on Unit 4.').waitFor(); await fits(S, 'The class'); await axe(S, 'The class of a cover teacher on a phone'); await pic(S, 'phone-5-class');
  await S.context().close(); await T.context().close();
}

export const coverTeacherJourneys = {
  'A cover teacher: added in Class settings, what they see in the class, and the end while it is open': adding,
  'A cover teacher: the class comes on the first day and goes at the last moment by itself': theClock,
  'A cover teacher: an organisation’s admins see who covers what, and change the days': admins,
  'A cover teacher on a phone: adding one, Home, Classes and the class': phone,
};
