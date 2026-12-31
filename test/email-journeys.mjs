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
  assert.equal(await p.locator('.em-list li').count(), 18, 'every email is there'); await row.click();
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
export const emailJourneys = { 'a super admin changes an email': writing, 'a super admin changes an email on a phone': onAPhone };
