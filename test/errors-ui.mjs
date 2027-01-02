// Something breaks for a teacher, and a super admin sees it, stops its emails and marks it as fixed. Run through smoke.mjs.
const snap = async (p, n, more = {}) => { if (process.env.SMOKE_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${n}.png`, ...more }); } };
const need = (ok, words) => { if (!ok) throw Error(words); };
const kept = (p) => p.evaluate(() => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith('appErrors/')).map(([, v]) => v));
const until = async (p, test, words) => { for (let i = 0; i < 80; i++) { if (test(await kept(p))) return; await p.waitForTimeout(100); } throw Error(`${words}: ${JSON.stringify(await kept(p))}`); };

export async function errorsPage(s, BASE, axe, found) {
  const { p } = s;
  await p.evaluate(() => localStorage.setItem('mockfs', JSON.stringify({ ...JSON.parse(localStorage.mockfs), 'superAdmins/teacher@example.com': { name: 'Super', by: 'x', byName: 'The owner', at: 1 } })));
  await p.addInitScript(() => { window.__tellFaults = true; });
  await p.goto(`${BASE}/admin?tab=errors`);
  await p.getByText('Nothing to fix').waitFor();
  // A mistake in our code, with a learner's words in it; one from an add-on in the browser; no connection; and our server failing.
  await p.evaluate(() => {
    const ours = '\n at x (https://eltsuite.com/assets/LessonEditor-Ab12Cd34.js:12:3456)';
    const broken = Object.assign(new TypeError('Unexpected “Maria went home” in (reading \'title\')'), { stack: `TypeError: x${ours}` });
    window.dispatchEvent(new ErrorEvent('error', { error: broken }));
    window.dispatchEvent(new ErrorEvent('error', { error: Object.assign(new Error('from an add-on'), { stack: 'Error\n at y (chrome-extension://abc/content.js:1:2)' }) }));
    window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { promise: Promise.resolve(), reason: Object.assign(new TypeError('Failed to fetch'), { stack: ours }) }));
  });
  await p.route('https://us-central1-demo.cloudfunctions.net/makeSomething', (r) => r.fulfill({ status: 500, body: '{}', headers: { 'access-control-allow-origin': '*' } }));
  await p.evaluate(() => fetch('https://us-central1-demo.cloudfunctions.net/makeSomething').then((r) => r.json()));
  await until(p, (l) => l.length === 2, 'The two errors weren’t kept');
  const all = JSON.stringify(await kept(p));
  need(!/Maria|add-on|Failed to fetch/.test(all), `Something was kept that shouldn’t be: ${all}`); need(/LessonEditor\.js:12:3456/.test(all) && /makeSomething/.test(all), `What helps us wasn’t kept: ${all}`);
  const row = p.locator('.hq-set', { hasText: 'Something stopped working: Super Admin' }), other = p.locator('.hq-set', { hasText: 'Our server couldn’t do something' });
  await row.waitFor(); await other.waitFor();
  // The same mistake again is the same record, counted; another place in the code is another one.
  await p.reload(); await row.waitFor(); await p.evaluate(() => { const at = (line) => Object.assign(new TypeError('Unexpected “Maria went home” in (reading \'title\')'), { stack: `TypeError: x\n at x (https://eltsuite.com/assets/LessonEditor-Ab12Cd34.js:${line}:3456)` }); window.dispatchEvent(new ErrorEvent('error', { error: at(12) })); });
  await until(p, (l) => l.length === 2 && l.some((e) => e.count === 2), 'The same error wasn’t counted with the first'); await row.getByText(/^2 times/).waitFor();
  await snap(p, 'errors');
  await row.locator('summary').click(); await row.getByText('LessonEditor.js:12:3456').waitFor(); await snap(p, 'errors-open');
  await axe(p, 'Super Admin: Errors', found);
  // Copied as text, to send to whoever fixes them: what the records say, and nothing more.
  await p.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.__copied = t; }; });
  await p.getByRole('button', { name: 'Copy these 2 errors' }).click(); await p.getByRole('button', { name: 'Copied' }).waitFor();
  const text = await p.evaluate(() => window.__copied); need(/LessonEditor\.js:12:3456/.test(text) && /makeSomething/.test(text) && !/Maria/.test(text), `The copied errors aren’t right: ${text}`);
  await row.getByRole('button', { name: 'Mark as fixed' }).click(); await row.waitFor({ state: 'detached' });
  await other.getByRole('button', { name: 'Stop emails' }).click(); await p.getByText('Nothing to fix').waitFor();
  await p.getByRole('button', { name: /^No emails/ }).or(p.getByRole('tab', { name: /^No emails/ })).or(p.getByRole('radio', { name: /^No emails/ })).first().click();
  await other.getByRole('button', { name: 'Move to “To fix”' }).click();
  await until(p, (l) => l.some((e) => e.state === 'open'), 'The error wasn’t moved back to “To fix”');
  // The overview says one is waiting, and leads here.
  await p.goto(`${BASE}/admin`); await p.getByText('error to fix').waitFor();
  return s;
}

// What a super admin decides about people and schools: nothing happens that wasn't asked, and what goes wrong later is said before.
const put = (p, more) => p.evaluate((more) => localStorage.setItem('mockfs', JSON.stringify({ ...JSON.parse(localStorage.mockfs), ...more })), more);
const all = (p, start) => p.evaluate((s) => Object.entries(JSON.parse(localStorage.mockfs)).filter(([k]) => k.startsWith(s)).map(([k, v]) => ({ ...v, $: k })), start);
const person = (name, email) => ({ role: 'teacher', displayName: name, email });
const school = (name, teachers, more = {}) => ({ name, plan: 'school', limitGb: 50, perTeacherGb: 5, adminEmails: Object.values(teachers).slice(0, 1).map((t) => t.email), teachers, ...more });
const box = (p, text) => p.getByRole('dialog').filter({ hasText: text }).last();
async function people(p) {
  await p.setViewportSize({ width: 1366, height: 900 });
  const at = Date.now() - 2 * 864e5;
  await put(p, {
    'superAdmins/teacher@example.com': { name: 'Amira Haddad', by: 'x', byName: 'The owner', at: 1 },
    'users/tomas': person('Tomás Rivera', 'tomas@harbour.example'), 'accounts/tomas': { org: 'harbour' }, 'users/lena': person('Lena Park', 'lena@harbour.example'), 'accounts/lena': { org: 'harbour' }, 'users/elif': { ...person('Elif Kaya', 'elif@example.com'), createdAt: at }, 'accounts/elif': { suspended: true },
    'orgs/harbour': school('Harbour School', { lena: { name: 'Lena Park', email: 'lena@harbour.example' }, tomas: { name: 'Tomás Rivera', email: 'tomas@harbour.example' } }, { limits: { teachers: 2 } }),
    'classes/hs1': { name: 'B1 Evening', level: 'B1', teacherId: 'tomas', org: 'harbour', learnerCount: 9, status: 'active', createdAt: at }, 'classes/hs2': { name: 'A2 Morning', level: 'A2', teacherId: 'lena', org: 'harbour', learnerCount: 1, status: 'active', createdAt: at },
  });
}
async function supers({ p }, BASE, axe) {
  await people(p); await p.goto(`${BASE}/admin?tab=supers`); const email = p.getByRole('textbox', { name: 'Their email' }); await email.waitFor();
  // Enter asks, naming the person, and the same press doesn't answer.
  await email.fill('tomas@harbour.example'); await p.getByText('Tomás Rivera, Harbour School').waitFor(); await p.keyboard.press('Enter');
  const ask = box(p, 'Make Tomás Rivera a super admin?'); await ask.getByText(/tomas@harbour\.example.*Harbour School/).waitFor(); await ask.getByText(/They’ll see and change everything in ELT Suite/).waitFor(); await snap(p, 'super-admin-asks'); await axe(p, 'Super admins: the question');
  need((await all(p, 'superAdmins/')).length === 1, 'Enter made a super admin without an answer.');
  await ask.getByRole('button', { name: 'Cancel' }).click(); await ask.waitFor({ state: 'detached' }); need((await all(p, 'superAdmins/')).length === 1, 'Cancel made a super admin.');
  await p.getByRole('button', { name: 'Add', exact: true }).click(); await ask.getByRole('button', { name: 'Make them a super admin' }).click(); await p.locator('.hq-supers').getByText('Tomás Rivera').waitFor(); await p.locator('.hq-supers').getByText(/tomas@harbour\.example/).waitFor();
  // Nobody has the address: said before, and nothing is made.
  await email.fill('tomas@harbor.example'); await p.getByText('Nobody on ELT Suite has this email.').waitFor(); await snap(p, 'super-admin-nobody'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); need((await all(p, 'superAdmins/')).length === 2 && await p.getByRole('button', { name: 'Add', exact: true }).isDisabled(), 'An address nobody has was made a super admin.');
}
async function schools({ p }, BASE, axe) {
  await people(p); await p.goto(`${BASE}/admin?tab=orgs`); await p.getByRole('button', { name: 'New organisation' }).first().click();
  // The same name: a warning, and the way on.
  const win = box(p, 'New organisation'); await win.getByRole('textbox').fill('harbour  school'); await win.getByText('There is already a Harbour School, with 2 teachers.').waitFor(); await snap(p, 'org-same-name'); await axe(p, 'New organisation: a name that is there');
  await win.getByRole('button', { name: 'Make another' }).click(); await p.waitForURL(/tab=admins/); need((await all(p, 'orgs/')).filter((o) => /^harbour/i.test(o.name)).length === 2, 'The second school wasn’t made.');
  // The limit of teachers is said before an admin is added, with the way to change it; a teacher who is here takes no place.
  await p.goto(`${BASE}/admin?org=harbour&tab=admins`); const email = p.getByRole('textbox', { name: 'Email of the new admin' }); await email.fill('greta@harbour.example');
  await p.getByText('Harbour School has 2 teachers, and its limit is 2. As a super admin you can still invite them, but they can’t join until you raise the limit.').waitFor(); await p.getByRole('link', { name: 'Open Plan and limits' }).waitFor(); await snap(p, 'org-admin-limit'); await axe(p, 'Admins: the limit of teachers');
  await email.fill('tomas@harbour.example'); await p.getByText(/they can’t join until you raise the limit/).waitFor({ state: 'detached' });
  // Deleting says what the school has.
  await p.goto(`${BASE}/admin?org=harbour&tab=space`); await p.getByText('Its plan, how much space it uses and how it’s shared out.').waitFor(); await p.locator('.hq-danger').getByRole('button', { name: 'Delete' }).click();
  const ask = box(p, 'Delete Harbour School?'); await ask.getByText(/It has 2 teachers, 2 classes and 10 learners\./).waitFor(); await snap(p, 'org-delete'); await ask.getByRole('button', { name: 'Cancel' }).click(); need((await all(p, 'orgs/harbour')).length === 1, 'The school went.');
  // A code for more teachers than there is room for, and a number that can't be: both said where they can be seen.
  await p.goto(`${BASE}/admin?tab=codes`); await p.getByRole('button', { name: 'Make a code' }).first().click(); const code = box(p, 'Make a code'), n = code.getByLabel('For how many teachers'); await n.fill('0'); const why = code.getByText('Choose from 1 to 500 teachers.'); await why.waitFor();
  const seen = async (x) => { const r = await x.boundingBox(), w = await code.locator('.ic-win').evaluate((el) => { let b = el; while (b && !/auto|scroll/.test(getComputedStyle(b).overflowY)) b = b.parentElement; const s = (b ?? el).getBoundingClientRect(); return [s.top, s.bottom]; }); return r.y >= w[0] - 1 && r.y + r.height <= w[1] + 1; };
  need(await seen(why), 'The reason is out of sight.'); await snap(p, 'code-reason');
  await put(p, { 'orgs/harbour': { ...(await all(p, 'orgs/harbour'))[0], limits: { teachers: 8 } } }); await p.reload(); await p.getByRole('button', { name: 'Make a code' }).first().click(); await code.getByLabel('Organisation').click(); await p.getByRole('option', { name: 'Harbour School', exact: true }).click(); await n.fill('12');
  const room = code.getByText('Harbour School has room for 6 more teachers.'); await room.waitFor(); need(await seen(room), 'The warning is out of sight.'); await snap(p, 'code-room'); need(await code.getByRole('button', { name: 'Make the code' }).isEnabled(), 'The code can’t be made.');
}
async function waiting({ p }, BASE, axe) {
  await people(p); const report = { kind: 'message', reason: 'unkind', note: 'This was not kind', at: Date.now() - 3600e3, status: 'open', result: null, closedAt: null, late: false, by: { key: 'teacher2', name: 'Arda Kaya', role: 'teacher' }, about: { key: 'lena', name: 'Lena Park', role: 'teacher' }, className: '', copy: [{ by: 'lena', name: 'Lena Park', at: Date.now() - 2 * 3600e3, text: 'That was a silly lesson.', target: true }], gone: false, org: 'harbour', orgName: 'Harbour School', suite: true, teachers: [], where: {} };
  await put(p, { 'reports/r1': report }); await p.goto(`${BASE}/admin`);
  const look = p.locator('.hq-ledger'); await look.getByText('Worth a look').waitFor(); const first = look.locator('li').first(); await first.getByText('report to answer').waitFor(); need(!await p.getByText('All in order').count(), '“All in order” with a report waiting.');
  // Whole dates under the bars, also this week's.
  const dates = await p.locator('.ov-bar-l').evaluateAll((l) => l.map((x) => [x.textContent, x.scrollHeight - x.clientHeight, Math.round(x.getBoundingClientRect().height)])); need(dates.length >= 8 && dates.every((d) => d[1] <= 0 && d[2] === dates[0][2]), `A date is cut: ${JSON.stringify(dates)}`);
  await snap(p, 'overview-report', { fullPage: true }); await axe(p, 'Super Admin: Overview with a report');
  await first.getByRole('button').first().click(); await p.getByText('That was a silly lesson.').waitFor();
  // Whose report it is, and what its sender will be told when it is closed.
  await p.getByText(/Admin of Harbour School/).waitFor(); await p.getByRole('button', { name: 'Close the report…' }).click(); const close = box(p, 'Close this report'); await close.getByText('We’ll tell Arda Kaya: “We read your report. We didn’t take the message down.”').waitFor(); await snap(p, 'report-close');
  // The school's own admins see theirs on their own Overview.
  await p.goto(`${BASE}/admin?org=harbour`); await p.locator('.hq-ledger').getByText('report to answer').waitFor();
}
async function gettingIn({ p }, BASE, axe) {
  await people(p); const panel = p.locator('.hq-drawer'); await p.goto(`${BASE}/admin?tab=teachers&t=elif`); await panel.getByRole('heading', { name: 'Elif Kaya' }).waitFor();
  // Nothing is lost by turning an account on again, so nothing is asked.
  await panel.getByRole('button', { name: 'Turn the account back on' }).click(); await panel.getByRole('button', { name: 'Pause the account' }).waitFor(); need(!(await all(p, 'accounts/elif'))[0].suspended, 'The account is still paused.');
  // The ordinary email with a link for a new password, to the address of the account and to nobody else; nothing of it is shown.
  await panel.getByRole('button', { name: 'More for Elif Kaya' }).click(); await snap(p, 'teacher-menu'); await p.getByRole('menuitem', { name: 'Send a new password email…' }).click(); const ask = box(p, 'Send Elif Kaya an email to choose a new password?'); await ask.getByText(/elif@example\.com/).waitFor(); await snap(p, 'teacher-password'); await axe(p, 'A teacher: a new password email'); await ask.getByRole('button', { name: 'Send the email' }).click();
  await p.getByText('We’re sending the email to elif@example.com.').waitFor(); const sent = await p.evaluate(() => JSON.parse(localStorage.mockAccountEmails ?? '[]')); need(JSON.stringify(sent) === '[{"email":"elif@example.com","purpose":"reset"}]', `Something else was asked for: ${JSON.stringify(sent)}`);
}
async function firstAdmin({ p }, BASE) {
  await people(p); const me = { name: 'Jonas', email: 'teacher@example.com' }, org = school('Riverside Centre', { teacher1: me });
  await put(p, { 'orgs/river': org, 'accounts/teacher1': { org: 'river' }, 'orgInvites/own': { org: 'river', orgName: 'Riverside Centre', email: 'teacher@example.com', name: 'Jonas', admin: true, byName: 'Amira', status: 'accepted', at: Date.now() } });
  await p.goto(`${BASE}/org-admin`); const step = p.locator('.hq-setup').getByRole('button', { name: 'Invite your teachers' }); await step.waitFor(); await p.waitForTimeout(1500); need(await step.count() === 1, 'The step is done before anybody is invited.'); await snap(p, 'org-first-steps'); // the invitations have loaded by then
  await put(p, { 'orgInvites/greta': { org: 'river', orgName: 'Riverside Centre', email: 'greta@river.example', name: 'Greta', byName: 'Jonas', status: 'pending', at: Date.now() } }); await p.reload(); await p.locator('.hq-setup li.done', { hasText: 'Invite your teachers' }).waitFor();
}
async function joinsOnce({ p }, BASE) {
  // A new teacher makes the account on the invitation, and is in the school: nothing is asked a second time.
  await people(p); await p.evaluate(() => { const f = JSON.parse(localStorage.mockfs); f['orgs/harbour'].limits = { teachers: 3 }; f['orgInvites/greta'] = { org: 'harbour', orgName: 'Harbour School', email: 'greta@harbour.example', name: 'Greta Holm', byName: 'Lena Park', status: 'pending', existing: false, at: Date.now() }; localStorage.mockfs = JSON.stringify(f); localStorage.removeItem('mockuid'); sessionStorage.setItem('mockuid', ''); });
  await p.goto(`${BASE}/invite/greta`); await p.getByText('What Harbour School can see and set').first().waitFor(); await snap(p, 'invite-new'); await p.getByLabel('Password', { exact: true }).fill('test-password-123'); await p.getByRole('button', { name: 'Create my account' }).click();
  await p.waitForURL((u) => new URL(u).pathname === '/'); need(!await p.getByRole('heading', { name: 'Join your colleagues at Harbour School?' }).count(), 'They were asked again.'); await snap(p, 'invite-joined');
  const org = (await all(p, 'orgs/harbour'))[0], inv = (await all(p, 'orgInvites/greta'))[0]; need(Object.values(org.teachers).some((t) => t.email === 'greta@harbour.example') && inv.status === 'accepted', 'They didn’t join.');
}
async function hub({ p }, BASE) {
  await people(p); await p.evaluate(async () => (await import('/test/public-hub-seed.ts')).seedPublicHub());
  await p.goto(`${BASE}/resource-hub`); const levels = p.getByRole('navigation', { name: 'Resource Hub' }).getByRole('group', { name: 'Levels' }); await levels.getByRole('button', { name: 'C1' }).waitFor(); await snap(p, 'hub-levels');
  // Each level at the side finds something.
  const names = await levels.getByRole('button').allInnerTexts(); need(names.join() === 'A2,A2–B1,B1,C1', `The levels aren’t those of what is there: ${names}`);
  await levels.getByRole('button', { name: 'C1' }).click(); await p.getByText('Balloon debate').first().waitFor();
  // Every edition counted from the first, however often the draft was saved between them.
  const d = (await all(p, 'resourceHubPublished/pub-debate'))[0], { $: _, edition: __, publishedBy: ___, ...draft } = d;
  await put(p, { 'resourceHubDrafts/pub-debate': { ...draft, state: 'draft', revision: 8, publishedRevision: 7, authorUid: 'teacher1', updatedAt: Date.now() }, 'resourceHubPublished/pub-debate/editions/5': { ...draft, edition: 5, publishedBy: 'teacher1', publishedAt: d.publishedAt - 864e5 }, 'resourceHubPublished/pub-debate/editions/7': { ...draft, edition: 7, publishedBy: 'teacher1' } });
  await p.goto(`${BASE}/resource-hub/admin/pub-debate`); const list = p.locator('.rhe-history'); await list.getByText('Edition 2').waitFor(); await list.scrollIntoViewIfNeeded(); await snap(p, 'hub-editions'); need((await list.locator('strong').allInnerTexts()).join() === 'Edition 2,Edition 1', 'The editions aren’t counted from the first.');
}
export const superAdminJourneys = {
  'Resource Hub, the levels at the side are those that find something, and editions are counted from the first': hub,
  'A new teacher’s account made on a school’s invitation joins the school without a second question': joinsOnce,
  'Super Admin, a new super admin: the question names them, and an address nobody has is refused': supers,
  'Super Admin, a school’s name, limit of teachers and deletion, and codes for more teachers than there is room for': schools,
  'Super Admin, a report waits: it is on the Overview, and closing it says what its sender is told': waiting,
  'Super Admin, a teacher can’t get in: turned back on, and an email for a new password': gettingIn,
  'Organisation admin, the first steps: inviting teachers is done when somebody is invited': firstAdmin,
};
