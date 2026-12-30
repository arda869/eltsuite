// The public pages, signing in, shared links and both admins on a phone: Back goes up one step, everything fits, and a finger has room.
// Journeys of test/smoke.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { device } from './phone-teacher.mjs';

const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };
const back = async (p) => { await p.evaluate(() => void setTimeout(() => history.back(), 0)); await p.waitForTimeout(500); };
const where = (p) => p.evaluate(() => location.pathname);
const put = (p, docs) => p.evaluate((docs) => { const fs = JSON.parse(localStorage.mockfs); for (const [k, v] of Object.entries(docs)) fs[k] = { ...fs[k], ...v }; localStorage.mockfs = JSON.stringify(fs); }, docs);
/** Nothing runs off the side of the screen, and the page doesn't move sideways. */
const fits = async (p, what) => assert.deepEqual(await p.evaluate(() => {
  const inBox = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(x).overflowX)) return true; return false; };
  const off = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > innerWidth + 1.5 && e.checkVisibility() && !inBox(e); }).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`);
  return [document.documentElement.scrollWidth > innerWidth, off.slice(0, 5)];
}), [false, []], `${what}: something is wider than the screen`);
/** Buttons and links with less than 44 px of room (a link inside a sentence doesn't count). */
const room = async (p, box, what) => assert.deepEqual(await p.locator(box).first().evaluate((root) => [...root.querySelectorAll('button, a[href], input, select, textarea, [role=switch], [role=tab]')].flatMap((e) => {
  const lab = /checkbox|radio/.test(e.type ?? '') ? e.closest('label') : null, r = (lab ?? e).getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || e.disabled || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || (e.tagName === 'A' && e.closest('p'))) return [];
  return r.height >= 43.5 && r.width >= 43.5 ? [] : [`${(e.getAttribute('aria-label') || e.innerText || e.className).trim().slice(0, 40)} ${Math.round(r.width)}×${Math.round(r.height)}`];
})), [], `${what}: too small for a finger`);
const visitor = async (s, w = 390, h = 844) => { const p = await device(s, w, h); await p.addInitScript(() => sessionStorage.setItem('mockuid', '')); return p; };

async function signIn(s, BASE, axe) {
  const now = Date.now();
  await put(s.p, { 'inviteCodes/ABCD-EF23': { code: 'ABCD-EF23', by: 'teacher1', byName: 'Arda', createdAt: now, uses: 0, maxUses: 5, left: 5, expiresAt: now + 9e8, org: null, orgName: '' } });
  const p = await visitor(s), title = (t) => p.getByRole('heading', { level: 1, name: t }).waitFor(), top = (l) => l.evaluate((e) => e.getBoundingClientRect().top);
  await p.goto(BASE + '/'); const menu = p.locator('.pub-menu'), open = p.locator('#public-nav.is-open'); await menu.waitFor();
  await menu.tap(); await open.waitFor(); await room(p, '.pub-header', 'the public menu'); await back(p); assert.equal(await open.count(), 0, 'Back closes the menu'); assert.equal(await where(p), '/');
  await menu.tap(); await open.waitFor(); await p.touchscreen.tap(200, 790); await open.waitFor({ state: 'detached' }); assert.equal(await where(p), '/', 'a press on the page only closes the menu');
  await room(p, '.pub-footer', 'the footer');
  await p.locator('.pub-header').getByRole('link', { name: 'Sign in', exact: true }).tap(); await title('Welcome back');
  assert.ok(await top(p.getByLabel('Email', { exact: true })) < 300, 'the form is at the top of the page'); await fits(p, 'sign-in'); await room(p, '#teacher-sign-in', 'sign-in'); await pic(p, 'admin-signin'); await axe(p, 'Sign-in on a phone');
  const pass = p.getByLabel('Password', { exact: true }); await pass.fill('secret12'); await p.getByRole('button', { name: 'Show the password' }).tap(); assert.equal(await pass.getAttribute('type'), 'text'); await p.getByRole('button', { name: 'Hide the password' }).tap(); assert.equal(await pass.getAttribute('type'), 'password');
  await p.getByRole('button', { name: 'Forgot password?' }).tap(); await title('Reset your password'); await p.waitForFunction(() => document.activeElement?.type === 'email'); await back(p); await title('Welcome back'); assert.equal(await where(p), '/signin', 'Back from a step is signing in');
  await p.getByRole('button', { name: 'I have an invitation' }).tap(); await p.getByPlaceholder('ABCD-EF23').fill('ABCD-EF23'); await p.getByRole('button', { name: 'Continue', exact: true }).tap();
  await p.getByRole('heading', { name: 'Make your teacher account' }).waitFor(); assert.equal(await p.evaluate(() => Math.round(scrollY)), 0, 'the next page starts at its top');
  await back(p); await title('I have an invitation'); await back(p); await title('Welcome back'); await back(p); assert.equal(await where(p), '/');
  for (const [w, h] of [[320, 640], [360, 740], [844, 390]]) { await p.setViewportSize({ width: w, height: h }); await p.goto(BASE + '/signin'); await title('Welcome back'); await fits(p, `sign-in ${w}`); }
  await p.context().close();
}

async function visitorHub(s, BASE, axe) {
  await s.p.goto(BASE + '/dev.html'); await s.p.evaluate(async () => { const m = await import('/test/public-hub-seed.ts'); await m.seedPublicHub(); });
  const p = await visitor(s), sheet = p.locator('.pho-sheet');
  await p.goto(BASE + '/resources'); const cards = p.locator('.pubhub-card'); await cards.first().waitFor(); const all = await cards.count();
  await p.getByRole('button', { name: 'Filters' }).tap(); await sheet.waitFor(); await pic(p, 'admin-hub-filters'); await room(p, '.pho-sheet', 'the filters'); await axe(p, 'Hub filters on a phone');
  await sheet.getByRole('switch', { name: 'Works online' }).tap(); const left = await cards.count(); assert.ok(left <= all); await sheet.getByRole('button', { name: /^Show \d+ activit/ }).tap(); await sheet.waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Remove Works online' }).waitFor(); await room(p, '.pubhub-find', 'the search and filters'); await fits(p, 'the Resource Hub');
  await p.goto(BASE + '/resources/pub-opinions'); await p.getByRole('button', { name: 'Print, teach or adapt' }).tap(); await sheet.waitFor(); await back(p); assert.equal(await sheet.count(), 0); assert.equal(await where(p), '/resources/pub-opinions');
  await room(p, '.pa-actions', 'an activity’s buttons'); await fits(p, 'an activity');
  await p.getByRole('button', { name: 'Try it as a learner' }).tap(); const look = p.locator('.pa-preview'); await look.locator('.rhe-preview-task').first().waitFor(); await fits(p, 'the preview'); await pic(p, 'admin-hub-try');
  await back(p); assert.equal(await look.count(), 0, 'Back closes the preview'); assert.equal(await where(p), '/resources/pub-opinions', 'and stays on the activity');
  await p.getByRole('button', { name: 'Try it as a learner' }).tap(); await look.getByRole('button', { name: 'Back to the activity' }).tap(); await look.waitFor({ state: 'detached' });
  await p.context().close();
}

async function links(s, BASE, axe) {
  const now = Date.now(), doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Ask and answer.' }] }] };
  await put(s.p, {
    'shares/phone-share': { kind: 'lesson', title: 'Talking about holidays and trains', owner: 'someone', ownerName: 'Lena Park', at: now, updated: now, src: {}, access: 'link' },
    'shares/phone-share/tasks/t1': { order: 0, data: { kind: 'task', title: 'Ask a partner', instructions: 'Work in pairs.', content: doc }, key: {}, notes: null },
    'orgInvites/phone-inv': { org: 'o9', orgName: 'Harbour School', email: 'alexandrina.montgomery@harbour-school.example', name: 'Alexandrina', title: 'Teacher', by: 'x', byName: 'Lena Park', at: now, status: 'pending', mailed: true },
  });
  const p = await device(s, 390, 844);
  await p.goto(BASE + '/s/phone-share'); const foot = p.locator('.phone-foot').getByRole('button', { name: 'Make a copy', exact: true }); await foot.waitFor(); await p.locator('.task-frame .task-title').waitFor();
  assert.equal(await p.getByRole('button', { name: 'Make a copy', exact: true }).count(), 1, 'one Make a copy'); assert.ok(await p.locator('.suite-title').evaluate((e) => e.scrollWidth > 180), 'the name has the bar'); await fits(p, 'a shared lesson'); await pic(p, 'admin-shared');
  assert.ok(await foot.evaluate((e) => innerHeight - e.getBoundingClientRect().bottom < 40), 'at the foot'); await axe(p, 'A shared lesson on a phone');
  await foot.tap(); const win = p.getByRole('dialog', { name: 'Make a copy' }); await win.waitFor(); await back(p); assert.equal(await win.count(), 0); assert.equal(await where(p), '/s/phone-share');
  await p.goto(BASE + '/invite/phone-inv'); await p.getByRole('heading', { name: /This invitation is for/ }).waitFor(); await fits(p, 'an invitation for somebody else'); await pic(p, 'admin-invite');
  await p.goto(BASE + '/no-such-page'); await p.getByText('We couldn’t find that page').first().waitFor(); assert.equal(await p.locator('.pho-bar .pho-place').count(), 5); assert.equal(await p.locator('.pho-bar .pho-place.on').count(), 0, 'a wrong address lights no place');
  await p.context().close();
}

export const phoneAdminJourneys = {
  'Admin on a phone: signing in is a step at a time, and Back goes up one': signIn,
  'Admin on a phone: a visitor’s Resource Hub has one Filters button, and Back closes the preview': visitorHub,
  'Admin on a phone: a shared lesson, somebody else’s invitation and a wrong address': links,
};
