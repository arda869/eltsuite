// Super Admin → Emails: the list, writing an email with its chips and conditions, the preview, a test, publishing, and going back.
// Journeys of test/smoke.mjs; the server's side is test/email-studio.mjs, the words test/email-templates.test.mjs.
import assert from 'node:assert/strict';

const pic = async (p, name) => { if (process.env.PICS) { await p.waitForTimeout(700); await p.screenshot({ path: `${process.env.PICS}/${name}.png` }); } };
const kept = (p, key = 'unread') => p.evaluate((k) => JSON.parse(localStorage.mockfs)['emailTemplates/' + k] ?? null, key);
const until = async (p, f, what) => { for (let i = 0; i < 80; i++) { const x = await f(); if (x) return x; await p.waitForTimeout(100); } throw new Error('Never: ' + what); };
const asSuper = (p) => p.evaluate(() => { const f = JSON.parse(localStorage.mockfs); f['superAdmins/teacher@example.com'] = { email: 'teacher@example.com' }; localStorage.mockfs = JSON.stringify(f); });
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

async function writing({ p }, BASE) {
  await p.setViewportSize({ width: 1440, height: 900 });
  // Not a super admin: nothing of it.
  await p.goto(`${BASE}/admin/email/unread`); await p.getByText('Super Admin is only for the super admins of ELT Suite').waitFor({ timeout: 60000 });
  await asSuper(p); await p.goto(`${BASE}/admin?tab=emails`); const row = p.getByRole('link', { name: /Unread messages/ }); await row.waitFor({ timeout: 60000 });
  assert.equal(await p.locator('.em-mails .hq-panel:not(.em-own) li').count(), 18, 'every email is there'); await row.click();
  // A chip with @, and its words for when it is empty.
  const text = p.getByRole('textbox', { name: 'Text', exact: true }), pane = p.getByRole('complementary', { name: 'Email settings' }); await text.click({ timeout: 60000 }); await p.keyboard.press('End'); await p.keyboard.type(' Hello @fir');
  await p.getByRole('option', { name: 'First name' }).waitFor(); await p.keyboard.press('Enter'); await p.keyboard.type('.');
  await text.locator('.em-chip').click(); await pane.getByLabel('Words when this is empty').fill('there');
  await until(p, async () => (await kept(p))?.draft?.blocks[1].runs.some((r) => r.c === 'firstName' && r.e === 'there'), 'the draft is kept by itself'); assert.equal((await kept(p)).published, null);
  // Shown only if…
  await pane.getByRole('button', { name: 'Show this only if…' }).click(); await p.getByRole('button', { name: 'Only if it goes to a learner' }).waitFor(); await pic(p, 'j-condition');
  await p.getByRole('button', { name: 'Preview', exact: true }).click(); const mail = p.frameLocator('iframe[title="The email"]'); await mail.getByText('Messages waiting for you').waitFor(); assert.equal(await mail.getByText('You have unread messages').count(), 0, 'a teacher doesn’t see it');
  await p.getByLabel('Example').first().click(); await p.getByRole('option', { name: 'A learner' }).click(); await mail.getByText('You have unread messages. Hello Leo.').waitFor();
  await p.getByRole('group', { name: 'Light or dark' }).getByRole('button', { name: 'Dark' }).click(); const dark = await p.getByRole('group', { name: 'Light or dark' }).boundingBox(), side = await pane.boundingBox(); assert.ok(dark.x + dark.width <= side.x, 'the row over the preview fits'); await pic(p, 'j-dark');
  // The part the email is for can't go; another block can, and comes back with Undo.
  await p.getByRole('button', { name: 'Write', exact: true }).click(); await p.getByRole('button', { name: 'The chats: move, copy or delete' }).click(); await p.getByRole('menuitem', { name: 'Delete' }).click(); await p.getByText('This email can’t work without “The chats”.').waitFor(); assert.equal(await p.locator('.em-part').count(), 1);
  await p.getByRole('button', { name: 'Heading: move, copy or delete' }).click(); await p.getByRole('menuitem', { name: 'Delete' }).click(); await until(p, async () => !(await p.locator('.em-k-heading').count()), 'the heading goes'); await p.getByRole('button', { name: 'Undo' }).click(); await p.locator('.em-k-heading').waitFor();
  // A test, to me. Then everyone.
  await p.getByRole('button', { name: 'Send me a test' }).click(); await p.getByText(/^Sent to teacher@example\.com/).waitFor(); assert.match((await p.evaluate(() => JSON.parse(localStorage.mockTestEmails)))[0].subject, /^Test: /);
  await p.getByRole('button', { name: 'Publish' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Publish' }).click(); await p.getByText('Published. This is the email').waitFor(); const now = await kept(p); assert.ok(now.published && !now.draft);
  // Opened again it is the same, and the original words come back.
  await p.reload(); await p.locator('.em-chip', { hasText: 'First name' }).waitFor({ timeout: 60000 }); assert.ok(await p.getByRole('button', { name: 'Publish' }).isDisabled());
  await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: 'Go back to the original words…' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Go back to the original' }).click(); await p.getByText('The original words are sent again.').waitFor(); assert.equal((await kept(p)).published, null); assert.equal(await text.innerText(), 'You have unread messages.');
  await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: 'Earlier versions…' }).click(); await pic(p, 'j-versions'); await p.getByRole('dialog').getByRole('button', { name: 'Bring back' }).nth(0).click(); await p.locator('.em-chip', { hasText: 'First name' }).waitFor();
  // Every email opens, and its preview says something.
  const keys = await p.evaluate(async () => (await import('/functions/emails/catalogue.js')).EMAILS.map((e) => e.key)).catch(() => []);
  for (const k of keys) { await p.goto(`${BASE}/admin/email/${k}`); await p.locator('.em-paper').waitFor({ timeout: 60000 }); assert.equal(await p.getByText('Original words', { exact: true }).count() + await p.getByText('Changes not published', { exact: true }).count(), 1, k); }
}
async function onAPhone({ p }, BASE) {
  await asSuper(p); await p.setViewportSize({ width: 360, height: 780 }); await p.goto(`${BASE}/admin?tab=emails`); await p.getByRole('link', { name: /Invitation with a code/ }).click({ timeout: 60000 }); await p.locator('.em-paper').waitFor({ timeout: 60000 }); assert.ok(await fits(p), 'nothing is wider than the phone');
  for (const name of ['Settings', 'Preview', 'Publish', 'More']) { const b = await p.getByRole('button', { name, exact: true }).boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= 360 && b.height >= 36, name); }
  await p.getByRole('button', { name: 'Button: move, copy or delete' }).click(); await p.getByRole('menuitem', { name: 'Settings' }).click(); await p.getByText('Goes to').waitFor(); await pic(p, 'j-phone-settings'); await p.keyboard.press('Escape');
  await p.getByRole('button', { name: 'Preview', exact: true }).click(); await p.frameLocator('iframe[title="The email"]').getByText('K7Q-4M2').first().waitFor(); assert.ok(await fits(p)); await p.getByRole('button', { name: 'Write', exact: true }).click(); await p.locator('.em-paper').waitFor();
}
// ---- Your emails: made, filtered, counted, started, paused and stopped. test/own-emails.mjs is the server's side. Nothing is sent.
const people = (p) => p.evaluate(() => { const f = JSON.parse(localStorage.mockfs), T = Date.now(); [['mia', 'Mia Lee', 1], ['noa', 'Noa Cohen', 1], ['oli', 'Oli Park', 0]].forEach(([u, displayName, on], i) => { f['users/' + u] = { role: 'teacher', displayName, email: u + '@example.com', createdAt: { __ts: T - (i * 20 + 3) * 864e5 }, tz: 'Europe/London', news: { on: !!on } }; }); f['classes/miaclass'] = { teacherId: 'mia', name: 'B1', status: 'active', learnerCount: 2, createdAt: { __ts: T } }; localStorage.mockfs = JSON.stringify(f); });
const at = (p, path) => p.evaluate((k) => JSON.parse(localStorage.mockfs)[k] ?? null, path);
async function own({ p }, BASE) {
  await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(`${BASE}/admin/own-email/example1`); await p.getByText('Super Admin is only for the super admins of ELT Suite').waitFor({ timeout: 60000 });
  await asSuper(p); await people(p); await p.goto(`${BASE}/admin?tab=emails`); await p.getByRole('link', { name: /News for everyone/ }).waitFor({ timeout: 60000 }); assert.equal(await p.locator('.em-own').getByText('Not started').count(), 3, 'the examples are switched off');
  await p.getByRole('button', { name: 'Make an email' }).click(); await p.getByRole('dialog').getByRole('textbox').fill('Hello again'); await p.getByRole('button', { name: 'Make the email' }).click(); await p.getByText('No filters: every teacher.').waitFor({ timeout: 60000 }); const id = new URL(p.url()).pathname.split('/').pop();
  // Filters, a group inside them, read back as a sentence and kept.
  await p.getByRole('button', { name: 'Add a filter', exact: true }).click(); await p.getByRole('button', { name: 'Filter 1: what' }).click(); await p.getByRole('option', { name: 'Joined ELT Suite', exact: true }).click(); await p.getByLabel('Filter 1: number').fill('2'); await p.getByRole('button', { name: 'Filter 1: days, weeks or months' }).click(); await p.getByRole('option', { name: 'months' }).click();
  await p.getByRole('button', { name: 'Add a group' }).click(); await p.locator('.oe-says li', { hasText: /^Once, when you start it, to teachers who joined .* 2 months.*Free plan/ }).waitFor(); await until(p, async () => (await at(p, `ownEmails/${id}`))?.plan.who.of.length === 2, 'the filters are kept by themselves');
  await p.getByRole('button', { name: 'See who matches now' }).click(); const match = p.locator('.oe-page .oe-match'); await match.getByText('Mia Lee').waitFor(); assert.match(await match.innerText(), /of them can get the email/); assert.match(await match.innerText(), /news and tips off/); assert.equal(await match.getByText('Oli Park').count(), 0); await pic(p, 'j-own-filters');
  // Not before its words are published.
  await p.getByRole('button', { name: 'Start…' }).click(); await p.getByText('Write and publish the words of the email first.').waitFor(); await p.getByRole('link', { name: 'Write the words' }).click(); await p.getByRole('textbox', { name: 'Subject', exact: true }).click({ timeout: 60000 }); await p.keyboard.type('New this month'); await p.getByRole('textbox', { name: 'Heading', exact: true }).click(); await p.keyboard.type('New this month'); await p.getByRole('textbox', { name: 'Text', exact: true }).last().click(); await p.keyboard.type('Try it.');
  await p.getByText('Not published', { exact: true }).waitFor(); await p.getByRole('button', { name: 'Publish' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Publish' }).click(); await p.getByText('Published. Start the email on its own page.').waitFor(); await p.getByRole('link', { name: 'Hello again', exact: true }).click();
  // The number is in the question and on the button. It starts, pauses, goes on and stops.
  await p.getByText('Words published').waitFor({ timeout: 60000 }); await p.getByRole('button', { name: 'Start…' }).click(); const ask = p.getByRole('dialog'); await ask.getByText('You can’t undo this').waitFor(); await pic(p, 'j-own-start'); const go = ask.getByRole('button', { name: /^Send to \d+ teachers?$/ }); await go.click(); await p.getByText('What has gone out').waitFor(); assert.equal((await at(p, `ownEmails/${id}`)).state, 'on'); assert.equal(await p.getByRole('button', { name: 'Add a filter' }).count(), 0, 'who gets it can’t change while it is on');
  await p.getByRole('button', { name: 'Pause' }).click(); await p.getByRole('button', { name: 'Continue' }).click(); await p.getByRole('button', { name: 'Pause' }).waitFor(); await p.getByRole('button', { name: 'Stop…' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Stop it' }).click(); await p.getByRole('button', { name: 'Start again…' }).waitFor(); assert.equal((await at(p, `ownEmails/${id}`)).state, 'stopped');
  await p.getByRole('button', { name: 'More', exact: true }).click(); await p.getByRole('menuitem', { name: 'Delete' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Delete' }).click(); await p.getByRole('link', { name: /News for everyone/ }).waitFor(); assert.equal(await at(p, `ownEmails/${id}`), null);
}
async function ownOnAPhone({ p }, BASE) {
  await asSuper(p); await people(p); await p.setViewportSize({ width: 360, height: 780 }); await p.goto(`${BASE}/admin?tab=emails`); await p.getByRole('link', { name: /Your first class/ }).click({ timeout: 60000 }); await p.getByText('Wait 3 days, then send “Make your first class”').waitFor({ timeout: 60000 }); await p.getByRole('button', { name: 'Add a group' }).first().click(); await p.getByRole('button', { name: 'Add a filter for this email only' }).first().click();
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.oe-page *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.right > innerWidth - 16 || r.left < 0); }).map((x) => x.className)), [], 'nothing leaves its card');
  await p.getByRole('button', { name: 'Add another email to the series' }).click(); await p.getByText('send “an email with no subject yet”').waitFor(); await p.getByText('No subject yet', { exact: true }).waitFor(); await pic(p, 'j-own-phone');
}
async function newsChoice({ p }, BASE) {
  // Off until the teacher says yes.
  await p.goto(`${BASE}/settings#set-emails-from-elt-suite`); const it = p.getByRole('switch', { name: 'ELT Suite news and tips' }); await it.waitFor({ timeout: 60000 }); assert.equal(await it.getAttribute('aria-checked'), 'false'); await it.click(); await until(p, async () => (await at(p, 'users/teacher1'))?.news?.on === true, 'the choice is kept');
  // The link in an email: nothing until the button, and what it says when it can't.
  const seen = []; let code = 500; await p.route('**/emailNewsStop?**', (r) => { seen.push([r.request().method(), new URL(r.request().url()).search]); return r.fulfill({ status: code, headers: { 'access-control-allow-origin': '*' }, body: '{}' }); });
  await p.goto(`${BASE}/news/stop?u=mia&k=secret&e=x`); const stop = p.getByRole('button', { name: 'Stop these emails' }); await stop.waitFor({ timeout: 60000 }); assert.deepEqual(seen, []); await stop.click(); await p.getByText('We couldn’t stop them just now.').waitFor(); code = 200; await stop.click(); await p.getByText('You won’t get these emails any more').waitFor(); assert.deepEqual(seen[1], ['POST', '?u=mia&k=secret&e=x']);
  await p.goto(`${BASE}/news/stop`); await p.getByText('This link isn’t complete').waitFor({ timeout: 60000 });
}
// The box on the form for a new account (src/lib/newsAtSignUp.ts). Each way in: a code, its link, an organisation's invitation, open sign-up, Google.
const profileOf = (p, email) => until(p, () => p.evaluate((e) => Object.entries(JSON.parse(localStorage.mockfs)).find(([k, v]) => /^users\/[^/]+$/.test(k) && v.email === e)?.[1] ?? null, email), `the account of ${email}`);
async function signedOut(p, BASE, path, open = false) {
  await p.evaluate((o) => { const f = JSON.parse(localStorage.mockfs); f['inviteCodes/NEWS-AB23'] = { uses: 0, maxUses: 9, usedBy: {}, by: 'teacher1', byName: 'Arda', at: Date.now(), expires: 0 }; f['orgInvites/news1'] = { org: 'o', orgName: 'Harbour English', email: 'invited@example.com', name: 'Ida', byName: 'Arda', status: 'pending', existing: false }; f['publicSettings/signup'] = { open: o }; localStorage.mockfs = JSON.stringify(f); localStorage.removeItem('mockuid'); sessionStorage.setItem('mockuid', ''); }, open);
  await p.goto(BASE + path);
}
const box = (p) => p.getByRole('checkbox', { name: 'Send me ELT Suite news and tips', exact: true });
const make = async (p, email) => { await p.getByRole('textbox', { name: 'Your name' }).fill('New Teacher'); const e = p.getByRole('textbox', { name: 'Email', exact: true }); if (await e.isEditable()) await e.fill(email); await p.getByLabel('Password', { exact: true }).fill('test-password-123'); await p.getByRole('button', { name: 'Create my account' }).click(); };
async function newsYes({ p }, BASE) {
  await signedOut(p, BASE, '/?code=NEWS-AB23'); await box(p).waitFor({ timeout: 60000 }); assert.equal(await box(p).isChecked(), false, 'never ticked for them');
  // By keyboard: the box comes before both ways to make the account.
  await box(p).focus(); await p.keyboard.press('Space'); assert.equal(await box(p).isChecked(), true); await p.keyboard.press('Tab'); assert.match(await p.evaluate(() => document.activeElement.textContent), /Continue with Google/);
  assert.equal(await box(p).evaluate((x) => document.getElementById(x.getAttribute('aria-describedby')).textContent), 'By email. You can change this in Settings.');
  await make(p, 'yes@example.com'); const me = await profileOf(p, 'yes@example.com'); assert.deepEqual([me.role, me.news.on, me.news.from], ['teacher', true, 'signup']); assert.ok(Math.abs(Date.now() - me.news.at) < 120000);
  await p.goto(`${BASE}/settings#set-emails-from-elt-suite`); const it = p.getByRole('switch', { name: 'ELT Suite news and tips' }); await it.waitFor({ timeout: 60000 }); assert.equal(await it.getAttribute('aria-checked'), 'true');
  // With Google, from an organisation's invitation, when the profile fails the first time and the page is opened again.
  await signedOut(p, BASE, '/invite/news1'); await box(p).check({ timeout: 60000 }); await p.evaluate(() => { sessionStorage.setItem('mockGoogle', 'invited@example.com'); sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'set', path: 'users/', count: 1, code: 'unavailable' }])); });
  await p.getByRole('button', { name: 'Continue with Google' }).click(); await p.getByText('We couldn’t open your account').waitFor(); await p.reload(); assert.deepEqual((({ on, from }) => ({ on, from }))((await profileOf(p, 'invited@example.com')).news), { on: true, from: 'signup' });
}
async function newsLeft({ p }, BASE) {
  // Left alone: the same account, and the switch is off.
  await signedOut(p, BASE, '/signin?new', true); await box(p).waitFor({ timeout: 60000 }); await make(p, 'left@example.com'); const me = await profileOf(p, 'left@example.com'); assert.deepEqual([me.role, me.news.on], ['teacher', false]);
  await p.goto(`${BASE}/settings#set-emails-from-elt-suite`); const it = p.getByRole('switch', { name: 'ELT Suite news and tips' }); await it.waitFor({ timeout: 60000 }); assert.equal(await it.getAttribute('aria-checked'), 'false');
  // Ticked, Google's window closed, and somebody else signs in here: it isn't theirs. Back on the form, it isn't ticked.
  await signedOut(p, BASE, '/signin?invite'); await p.getByLabel('Invitation code').fill('NEWS-AB23'); await p.getByRole('button', { name: 'Continue', exact: true }).click(); await box(p).check(); await p.evaluate(() => sessionStorage.setItem('mockGoogle', 'closed')); const google = p.getByRole('button', { name: 'Continue with Google' }); await google.click(); await google.and(p.locator(':enabled')).waitFor(); assert.equal(await box(p).isChecked(), true, 'the same person, the same form');
  await p.getByRole('button', { name: 'Back to sign in' }).click(); assert.equal(await box(p).count(), 0, 'signing in doesn’t ask'); await p.evaluate(() => sessionStorage.setItem('mockGoogle', 'next@example.com')); await google.click(); assert.equal((await profileOf(p, 'next@example.com')).news, undefined);
  // Learners are never asked.
  await signedOut(p, BASE, '/join'); await p.getByRole('textbox').first().waitFor({ timeout: 60000 }); assert.equal(await p.getByText('news and tips').count(), 0);
}
async function newsLooks({ p }, BASE) {
  for (const [width, theme] of [[320, 'light'], [390, 'light'], [390, 'dark'], [1280, 'light'], [1280, 'dark']]) for (const [name, path] of [['open', '/signin?new'], ['code', '/?code=NEWS-AB23']]) {
    await p.setViewportSize({ width, height: width > 700 ? 900 : 780 }); await p.emulateMedia({ colorScheme: theme }); await p.evaluate((t) => { localStorage.setItem('ll.theme', t); }, theme); await signedOut(p, BASE, path, name === 'open'); await box(p).waitFor({ timeout: 60000 });
    assert.ok(await fits(p), `${width} ${name}`); const r = await p.locator('.news-ask').boundingBox(); assert.ok(r.height >= 44 && r.x >= 0 && r.x + r.width <= width, `${width} ${name}: the row to press`); await box(p).scrollIntoViewIfNeeded(); await pic(p, `news-box-${name}-${width}${theme === 'dark' ? '-dark' : ''}`);
  }
}
async function wholeList({ p }, BASE) {
  const shot = async (n) => { if (process.env.SMOKE_SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.SMOKE_SHOTS}/${n}.png` }); } };
  await p.setViewportSize({ width: 1366, height: 768 }); await asSuper(p); await p.goto(`${BASE}/admin?tab=errors`); await p.getByRole('heading', { name: 'Errors', level: 1 }).waitFor({ timeout: 60000 });
  // The emoji picker of a chat has been open here before: its look stays on the page (that was what cut the list off).
  await p.evaluate(() => import('/src/emoji/EmojiPicker.tsx'));
  const list = p.locator('.hq-page').filter({ has: p.getByRole('heading', { name: 'Emails', level: 1 }) }), side = p.locator('.hq-side').first(), look = () => side.evaluate((x) => { const c = getComputedStyle(x), i = x.querySelector('button svg, a svg'), t = getComputedStyle(i.parentElement); return [c.backgroundColor, c.borderRadius, c.boxShadow, c.width, t.backgroundColor, t.width].join(' '); });
  const menu = () => p.getByRole('navigation').getByRole('button', { name: 'Emails', exact: true }).or(p.getByRole('navigation').getByRole('link', { name: 'Emails', exact: true })).first();
  const whole = async (when) => { await list.getByRole('link', { name: /Unread messages/ }).waitFor({ timeout: 60000 }); const cut = await list.evaluate((x) => { const end = [...x.querySelectorAll('li')].at(-1).getBoundingClientRect().bottom; return [x.scrollHeight - x.clientHeight, end - x.getBoundingClientRect().bottom]; }); assert.ok(cut[0] <= 1 && cut[1] <= 1, `${when}: the list is cut off (${cut})`); };
  await menu().click(); await shot('emails-list'); await whole('From the menu'); const first = await look();
  // An email opened and left again: the same list, and the same menu at the side.
  await list.getByRole('link', { name: /Your first class/ }).click(); await p.getByRole('heading', { name: 'Who gets it' }).or(p.getByText('Who gets it')).first().waitFor({ timeout: 60000 }); await p.goBack(); await whole('Back from an email'); await shot('emails-list-again'); assert.equal(await look(), first, 'the side menu looks different after an email');
  // And when the page of an email was the first to open.
  await list.getByRole('link', { name: /Your first class/ }).click(); await p.waitForURL(/own-email/); await p.reload(); await p.getByText('Who gets it').first().waitFor({ timeout: 60000 }); await p.getByRole('link', { name: 'Emails', exact: true }).first().click(); await whole('From an email opened by itself'); assert.equal(await look(), first, 'the side menu looks different when an email was opened first');
  // An email needs a name: the window stays and says so.
  await p.getByRole('button', { name: 'Make an email' }).click(); const ask = p.getByRole('dialog'); await ask.getByRole('button', { name: 'Make the email' }).click(); await ask.getByText('Give the email a name.').waitFor(); await shot('emails-no-name'); await ask.getByRole('textbox').fill('A note'); await p.keyboard.press('Enter');
  await p.waitForURL(/own-email/); await p.getByRole('link', { name: 'Write the words' }).click();
  // A block added with nothing chosen goes above the small print at the end.
  await p.locator('.em-k-footer').waitFor({ timeout: 60000 }); await p.getByRole('textbox', { name: /^Subject/ }).first().click(); await p.getByRole('button', { name: 'Add a block' }).click(); await p.getByRole('menuitem', { name: 'Button' }).click(); await p.locator('.em-k-button').waitFor(); await shot('emails-new-block');
  const at = await p.evaluate(() => ['.em-k-button', '.em-k-footer'].map((s) => [...document.querySelectorAll(s)].at(-1).getBoundingClientRect().top)); assert.ok(at[0] < at[1], 'the new button is under the footer');
}
export const emailJourneys = { 'the list of emails is whole from the menu and after an email, which needs a name': wholeList, 'a new teacher ticks news and tips, and the switch is on': newsYes, 'a new teacher leaves news and tips, and the switch is off': newsLeft, 'the box for news and tips fits every size, light and dark': newsLooks, 'a super admin changes an email': writing, 'a super admin changes an email on a phone': onAPhone, 'a super admin makes an email of their own': own, 'a super admin sees an email series on a phone': ownOnAPhone, 'a teacher chooses news and tips, and stops them': newsChoice };
