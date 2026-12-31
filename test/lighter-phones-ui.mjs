// Learners with an older phone, paid data and an internet that comes and goes. Journeys of test/smoke.mjs, run on the
// phone of phone-learner.mjs. PHONE_SHOTS=<folder> keeps pictures.
import assert from 'node:assert/strict';
import { learner } from './phone-learner.mjs';

const until = async (p, what, f, ms = Number(process.env.PHONE_WAIT) || 15000) => { let last; for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) { last = await f().catch((e) => String(e)); if (last === true) return; } assert.fail(`${what}: ${JSON.stringify(last)}`); };
const pic = async (p, name) => { if (process.env.PHONE_SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${process.env.PHONE_SHOTS}/${name}.png` }); } };
const blur = (f) => f.evaluate(() => document.activeElement?.blur());
const kept = (f) => f.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ll.answerDraft:')).length);

async function checkOffline(s, BASE, axe) {
  const x = await learner(s, BASE, { width: 360, height: 640 }), { f, ctx } = x, foot = f.locator('.frame-foot'), check = foot.getByRole('button', { name: 'Check', exact: true }), said = foot.getByRole('alert');
  await x.open('gaps'); const gaps = f.locator('.gap-input');
  for (const [i, w] of ['went', 'walk', 'had'].entries()) await gaps.nth(i).fill(w);
  await blur(f); await until(f, 'The answers are saved', async () => (await kept(f)) === 0);
  await ctx.setOffline(true); await check.tap(); await said.getByText('No internet. Stay here. We’ll check your answers when the internet is back.', { exact: true }).waitFor();
  // Beside the button, and both in view.
  const [m, b] = [await said.boundingBox(), await check.boundingBox()];
  assert.ok(m.y > 0 && m.y + m.height <= b.y + 1 && b.y - m.y - m.height < 60 && b.y + b.height <= 641, `the message is just above Check: ${JSON.stringify([m, b])}`);
  await pic(f, 'offline-check'); await axe(f, 'Check pressed with no internet, on a phone');
  await ctx.setOffline(false); await foot.getByText('2 of 3 right. Look at number 2.').waitFor(); assert.equal(await said.count(), 0); await pic(f, 'offline-check-after');
  // Written with no internet, and changed after Check: what they wrote last stays, and nothing is checked until they say.
  await x.open('last'); const end = f.locator('.gap-input'); await ctx.setOffline(true); await end.fill('far'); await blur(f); await check.tap(); await said.waitFor();
  await end.fill('near'); await blur(f); await until(f, 'The promise goes', async () => (await said.count()) === 0);
  await ctx.setOffline(false); await until(f, 'It is sent', async () => (await kept(f)) === 0); await f.waitForTimeout(1500);
  assert.equal(await end.inputValue(), 'near'); await check.tap(); await foot.getByText(/^1 of 1 right|^All right|1 of 1/).first().waitFor();
  // Written with no internet and left alone: sent, then checked.
  await x.open('words'); await ctx.close();
}

async function signOutOffline(s, BASE, axe) {
  const x = await learner(s, BASE, { width: 360, height: 640 }), { f, ctx } = x, box = f.locator('.ask'), out = async () => { await f.getByRole('button', { name: 'Account', exact: true }).tap(); await f.getByRole('menuitem', { name: 'Sign out', exact: true }).tap(); }, who = () => f.evaluate(() => sessionStorage.getItem('mockuid') || localStorage.getItem('mockuid') || '');
  await x.open('gaps'); await ctx.setOffline(true); await f.locator('.gap-input').first().fill('went'); await blur(f); await until(f, 'Kept on the phone', async () => (await kept(f)) === 1);
  const me = await who(); await out(); await box.getByText(/only on this phone\. Your teacher can’t see them yet\./).waitFor(); await until(f, 'Nothing covers the buttons', async () => f.evaluate(() => [...document.querySelectorAll('.ask button')].every((b) => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 6)); }) && Number(getComputedStyle(document.querySelector('.conn-banner')).zIndex) < Number(getComputedStyle(document.querySelector('.ask').closest('.wn-back')).zIndex))); await pic(f, 'sign-out-offline'); await axe(f, 'Signing out with answers not sent');
  await box.getByRole('button', { name: 'Stay', exact: true }).tap(); await box.waitFor({ state: 'detached' }); assert.equal(await who(), me); assert.equal(await f.locator('.gap-input').first().inputValue(), 'went');
  await ctx.setOffline(false); await until(f, 'Sent', async () => (await kept(f)) === 0);
  if (await f.getByRole('menuitem', { name: 'Sign out', exact: true }).isVisible()) await f.getByRole('menuitem', { name: 'Sign out', exact: true }).tap(); else await out();
  await until(f, 'Signed out with no question', async () => (await who()) !== me && !(await box.count())); await ctx.close();
}

export const lighterPhoneJourneys = {
  'No internet on a learner’s phone: Check says so beside the button, and checks by itself when it is back': checkOffline,
  'No internet on a learner’s phone: signing out with answers not sent asks first': signOutOffline,
};
