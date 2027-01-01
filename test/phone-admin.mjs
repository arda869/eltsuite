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
  const off = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > innerWidth + 1.5 && e.checkVisibility() && !inBox(e) && !e.matches("iframe[aria-hidden=true]"); }).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`);
  return [document.documentElement.scrollWidth > innerWidth, off.slice(0, 5)];
}), [false, []], `${what}: something is wider than the screen`);
/** Buttons and links with less than 44 px of room (a link inside a sentence doesn't count). */
const room = async (p, box, what) => assert.deepEqual(await p.locator(box).first().evaluate((root) => [...root.querySelectorAll('button, a[href], input, select, textarea, [role=switch], [role=tab]')].flatMap((e) => {
  const lab = /checkbox|radio/.test(e.type ?? '') ? e.closest('label') : null, r = (lab ?? e).getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || e.disabled || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || (e.tagName === 'A' && e.closest('p'))) return [];
  return Math.max(r.height, parseFloat(getComputedStyle(e, '::before').height) || 0) >= 43.5 && r.width >= 43.5 ? [] : [`${(e.getAttribute('aria-label') || e.innerText || e.className).trim().slice(0, 40)} ${Math.round(r.width)}×${Math.round(r.height)}`];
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

const GB = 1024 ** 3;
const adminDocs = (now) => ({
  'superAdmins/teacher@example.com': { name: 'Arda', by: 'x', byName: 'The owner', at: now },
  'users/teacher2': { role: 'teacher', displayName: 'Sofia Rossi', email: 'sofia@school.example', createdAt: { __ts: now - 9e8 } }, 'users/teacher3': { role: 'teacher', displayName: 'Tom Becker', email: 'tom@school.example', createdAt: { __ts: now - 9e8 } }, 'users/teacher4': { role: 'teacher', displayName: 'Mei Lin', email: 'mei@own.example', createdAt: { __ts: now - 9e8 } },
  'accounts/teacher2': { org: 'o1', usedBytes: 4.8 * GB }, 'accounts/teacher3': { org: 'o1' },
  'orgs/o1': { name: 'Harbour School', plan: 'school', limitGb: 50, perTeacherGb: 5, adminEmails: ['teacher@example.com'], teachers: { teacher1: { name: 'Arda', email: 'teacher@example.com' }, teacher2: { name: 'Sofia Rossi', email: 'sofia@school.example', title: 'Senior teacher' }, teacher3: { name: 'Tom Becker', email: 'tom@school.example' } }, tags: { t1: { name: 'Exams team' } }, policy: {}, drives: {} },
  'usage/teacher2': { last: now, visits: 1, role: 'teacher' }, 'usage/teacher2/visits/v1': { start: now - 6e5, last: now, device: 'A phone', events: [{ t: now - 6e5, k: 'in', p: '/' }, { t: now - 5e5, k: 'click', l: 'Make a class', p: '/classes' }] },
  'appErrors/e1': { kind: 'page', state: 'open', name: 'TypeError', words: 'Cannot read “title”', count: 3, people: 2, first: now - 9e7, last: now - 9e5, places: ['admin'], who: ['teacher'], browsers: ['Safari on a phone'], lines: ['LessonEditor.js:12:3456'], build: 0 },
});

async function superAdmin(s, BASE, axe) {
  await s.p.goto(BASE + '/admin'); await put(s.p, adminDocs(Date.now()));
  const p = await device(s, 390, 844), sheet = p.locator('.pho-sheet, .ctx-menu'), named = (t) => p.waitForFunction((t) => [...document.querySelectorAll('header *')].some((e) => !e.children.length && e.textContent === t), t), at = () => p.evaluate(() => location.pathname + location.search);
  await p.goto(BASE + '/admin'); const rows = p.locator('.hq-side.is-start .hq-nav-i'); await rows.first().waitFor(); assert.equal(await p.getByText('needs a bigger screen').count(), 0, 'Super Admin opens on a phone');
  assert.equal(await p.locator('.hq-main').count(), 0, 'the list is the whole page'); assert.match(await rows.filter({ hasText: 'Teachers' }).innerText(), /\d/, 'with its counts'); await fits(p, 'the list of pages'); await room(p, '.hq-side', 'the list of pages'); await pic(p, 'admin-list'); await axe(p, 'Super Admin on a phone: the list');
  await p.getByLabel('Jump to a page in Super Admin').fill('teach'); await rows.filter({ hasText: 'Teachers' }).tap(); await named('Teachers'); assert.equal(await at(), '/admin?tab=teachers');
  const row = (n) => p.locator('.hq-rows > li', { hasText: n }); await row('Sofia Rossi').waitFor(); await fits(p, 'teachers'); await room(p, '.hq-rows', 'the teachers’ rows'); await pic(p, 'admin-teachers'); await axe(p, 'Super Admin on a phone: teachers');
  // Several at once.
  await row('Sofia Rossi').getByRole('button', { name: 'More for Sofia Rossi' }).tap(); await p.getByRole('menuitem', { name: 'Choose several' }).tap(); await row('Tom Becker').locator('.hq-rows-b').tap(); const picks = p.locator('.hq-picks'); await picks.getByText('2 selected').waitFor(); await room(p, '.hq-picks', 'what is selected'); await pic(p, 'admin-several');
  await picks.getByRole('button', { name: 'Actions' }).tap(); assert.ok(await p.getByRole('menuitem', { name: /Change their plan/ }).getByText('These teachers take their organisation’s plan').count(), 'it says why'); await axe(p, 'Super Admin on a phone: several'); await back(p); assert.equal(await sheet.count(), 0); assert.equal(await picks.count(), 1, 'Back closes the menu first'); await back(p); assert.equal(await picks.count(), 0, 'then what was selected'); assert.equal(await at(), '/admin?tab=teachers');
  // One teacher.
  await row('Sofia Rossi').locator('.hq-rows-b').tap(); const one = p.getByRole('dialog', { name: 'Sofia Rossi' }); await one.waitFor(); await one.getByRole('button', { name: 'Sign in as Sofia' }).waitFor(); await fits(p, 'one teacher'); await axe(p, 'Super Admin on a phone: one teacher'); await back(p); assert.equal(await one.count(), 0); assert.equal(await at(), '/admin?tab=teachers', 'one Back is the list'); await back(p); assert.equal(await at(), '/admin', 'and one more is the pages'); await rows.first().waitFor();
  // Activity, errors, a whole row that is a switch, and a job's model.
  await p.goto(BASE + '/admin?tab=activity'); await p.locator('.us-person', { hasText: 'Sofia Rossi' }).tap(); await sheet.getByText('Pressed').waitFor(); await fits(p, 'visits'); await axe(p, 'Super Admin on a phone: visits'); await back(p); assert.equal(await sheet.count(), 0); assert.equal(await at(), '/admin?tab=activity');
  await p.goto(BASE + '/admin?tab=errors'); const fix = p.getByRole('button', { name: 'Mark as fixed' }); await fix.waitFor(); assert.ok(await p.locator('.er-page .hq-set-t').evaluate((e) => e.getBoundingClientRect().width > 250), 'an error is as wide as the screen'); await room(p, '.er-page .hq-set', 'an error'); await fits(p, 'errors');
  await p.goto(BASE + '/admin?tab=apps'); const line = p.locator('.hq-set', { hasText: 'Documents teachers write together' }); await line.waitFor(); await line.locator('.hq-set-t').tap(); const sure = p.getByRole('dialog', { name: /^Turn Collab off for/ }); await sure.waitFor(); await back(p); assert.equal(await sure.count(), 0, 'a press on the words is the switch, and Back leaves it on'); assert.equal(await line.getByRole('switch').getAttribute('aria-checked'), 'true');
  for (const [w, h] of [[320, 640], [844, 390]]) { await p.setViewportSize({ width: w, height: h }); for (const t of ['', '?tab=overview', '?tab=teachers', '?tab=errors', '?tab=orgs', '?tab=codes']) { await p.goto(BASE + '/admin' + t); await p.locator(t ? '.hq-main .hq-head' : '.hq-side.is-start').waitFor(); await fits(p, `Super Admin${t} ${w}`); } }
  await p.context().close();
}

async function orgAdmin(s, BASE, axe) {
  await s.p.goto(BASE + '/org-admin'); await put(s.p, adminDocs(Date.now()));
  const p = await device(s, 390, 844), at = () => p.evaluate(() => location.pathname + location.search);
  await p.goto(BASE + '/org-admin'); const rows = p.locator('.hq-side.is-start .hq-nav-i'); await rows.first().waitFor(); await axe(p, 'Organisation admin on a phone: the list');
  await rows.filter({ hasText: 'Teachers' }).tap(); const row = p.locator('.hq-rows > li', { hasText: 'Sofia Rossi' }); await row.getByText(/Senior teacher/).waitFor(); await fits(p, 'an organisation’s teachers');
  await row.getByRole('button', { name: 'More for Sofia Rossi' }).tap(); await p.getByRole('menuitem', { name: 'Choose several' }).tap(); await p.locator('.hq-picks').getByRole('button', { name: 'Actions' }).tap(); await p.getByRole('menuitem', { name: 'Add a tag' }).tap(); await p.getByRole('menuitem', { name: 'Exams team' }).tap();
  await p.waitForFunction(() => JSON.parse(localStorage.mockfs)['orgs/o1'].teachers.teacher2.tags?.includes('t1')); if (await p.locator('.hq-picks').count()) await back(p);
  await p.getByRole('button', { name: 'Invite teachers' }).tap(); await p.getByRole('dialog').first().waitFor(); await fits(p, 'inviting');
  await p.goto(BASE + '/org-admin?tab=classes'); await p.locator('.pho-main').waitFor(); await p.getByRole('button', { name: 'Make a class' }).last().tap(); await p.getByRole('dialog').waitFor(); await back(p); assert.equal(await p.getByRole('dialog').count(), 0); assert.equal(await at(), '/org-admin?tab=classes');
  for (const [w, h] of [[320, 640], [844, 390]]) { await p.setViewportSize({ width: w, height: h }); for (const t of ['', '?tab=overview', '?tab=teachers', '?tab=invites', '?tab=classes', '?tab=rules', '?tab=brand', '?tab=space']) { await p.goto(BASE + '/org-admin' + t); await p.locator(t ? '.hq-main .hq-head' : '.hq-side.is-start').waitFor(); await fits(p, `Organisation admin${t} ${w}`); } }
  await p.context().close();
}

async function publishing(s, BASE, axe) {
  await s.p.goto(BASE + '/dev.html'); await s.p.evaluate(async () => { const m = await import('/test/public-hub-seed.ts'); await m.seedPublicHub(); });
  await put(s.p, { 'superAdmins/teacher@example.com': { name: 'Arda', by: 'x', byName: 'The owner', at: 1 }, 'resourceHubDrafts/phone-d': { id: 'phone-d', title: 'Weekend stories', resourceType: 'activity', collectionId: 'otg', number: '070', summary: 'Find classmates who did each thing.', focus: 'Past simple questions', level: 'A2–B1', minutes: 20, interaction: 'Whole class', prep: 'No prep', mode: 'Face-to-face and online', energy: 2, state: 'draft', revision: 1, publishedRevision: null, publishedAt: null, sections: [], authorUid: 'teacher1', updatedAt: Date.now(), sourceFile: 'none' } });
  const p = await device(s, 390, 844), sheet = p.locator('.pho-sheet'), rows = p.locator('.rad-rows > li');
  await p.goto(BASE + '/resource-hub/admin'); await rows.filter({ hasText: 'Weekend stories' }).waitFor(); await fits(p, 'Publishing'); await room(p, '.rad-directory', 'the resources'); await axe(p, 'Publishing on a phone');
  await p.getByRole('button', { name: /^Filter and sort/ }).tap(); await sheet.getByLabel('Level').fill('C1'); await axe(p, 'Publishing on a phone: filters'); await sheet.getByRole('button', { name: 'Show 1 resource' }).tap(); await sheet.waitFor({ state: 'detached' }); assert.equal(await rows.count(), 1); await p.getByRole('button', { name: 'Filter and sort (1)' }).tap(); await sheet.getByRole('button', { name: 'Clear all' }).tap(); await back(p); assert.equal(await sheet.count(), 0);
  await rows.filter({ hasText: 'Weekend stories' }).getByRole('link').tap(); await p.locator('.phone-foot').getByRole('button', { name: 'Publish' }).waitFor(); await p.locator('.suite-title', { hasText: 'Weekend stories' }).waitFor(); await fits(p, 'one activity'); await pic(p, 'admin-publish');
  await p.locator('.pho-back').first().tap(); await rows.first().waitFor(); assert.equal(await where(p), '/resource-hub/admin');
  await p.context().close();
}

export const phoneAdminJourneys = {
  'Admin on a phone: Super Admin is a list of pages, and each works': superAdmin,
  'Admin on a phone: Organisation admin, a tag for several and a new class': orgAdmin,
  'Admin on a phone: Publishing has rows, one filter sheet and Publish at the foot': publishing,
  'Admin on a phone: signing in is a step at a time, and Back goes up one': signIn,
  'Admin on a phone: a visitor’s Resource Hub has one Filters button, and Back closes the preview': visitorHub,
  'Admin on a phone: a shared lesson, somebody else’s invitation and a wrong address': links,
};
