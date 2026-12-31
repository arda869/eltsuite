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
  assert.equal(await p.locator('.em-list .hq-panel:not(.em-own) li').count(), 18, 'every email is there'); await row.click();
  // A chip with @, and its words for when it is empty.
  const text = p.getByRole('textbox', { name: 'Text', exact: true }), pane = p.getByRole('complementary', { name: 'Email settings' }); await text.click({ timeout: 60000 }); await p.keyboard.press('End'); await p.keyboard.type(' Hello @fir');
  await p.getByRole('option', { name: 'First name' }).waitFor(); await p.keyboard.press('Enter'); await p.keyboard.type('.');
  await text.locator('.em-chip').click(); await pane.getByLabel('Words when this chip is empty').fill('there');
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
export const emailJourneys = { 'a super admin changes an email': writing, 'a super admin changes an email on a phone': onAPhone, 'a super admin makes an email of their own': own, 'a super admin sees an email series on a phone': ownOnAPhone, 'a teacher chooses news and tips, and stops them': newsChoice };
